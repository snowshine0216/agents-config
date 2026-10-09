import { createHash } from 'node:crypto'; import { lineageBindsRow, validateTraceEvidence } from './trace-evidence.mjs'
import { readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
const list = value => Array.isArray(value) ? value : []
const text = value => typeof value === 'string' && value.trim().length > 0
const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value)
const terminals = new Set(['blocked', 'handoff-committed', 'transition-repair'])
const issue = (id, code, field, message) => ({ itemId: id ?? null, code, field, message })
const sorted = values => [...list(values)].sort()
const sameList = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b))
const trimmed = value => text(value) && value === value.trim()
const validList = value => list(value).length > 0 && list(value).every(trimmed) && new Set(value).size === value.length
const eventsAt = (trace, action) => trace.filter(({ action: name } = {}) => name === action)
const eventAt = (trace, action) => eventsAt(trace, action)[0]
const exactEvent = (trace, action) => eventsAt(trace, action).length === 1 ? eventAt(trace, action) : null
const evidenceIds = scenario => [...list(scenario?.evidence?.receipts), ...list(scenario?.evidence?.visuals)].map(row => row?.id)
const pathsFor = scenario => [scenario?.start?.stage?.handoffPath, scenario?.start?.stage?.transitionReceiptPath]
const expectedTerminal = (scenario, trace) => scenario?.retryExpectedTerminal && eventAt(trace, 'handoff-failure') && eventAt(trace, 'handoff-commit') ? scenario.retryExpectedTerminal : scenario?.expectedTerminal
const closes = (scenario, trace) => eventsAt(trace, 'merge').length > 0 || expectedTerminal(scenario, trace) === 'handoff-committed'
const stageProjection = (scenario, fields) => Object.fromEntries(fields.map(field => [field, scenario?.start?.stage?.[field]]))
const DISPATCH_FIELDS = ['rootSessionId', 'sessionIdentityAssurance', 'freshSessionUserRef', 'sessionObservabilityLimit', 'handoffPath', 'transitionReceiptPath']
const GATE_FIELDS = ['personalInstallationDigest', ...DISPATCH_FIELDS]
const dispatchBindings = scenario => stageProjection(scenario, DISPATCH_FIELDS)
const gateBoundary = scenario => stageProjection(scenario, GATE_FIELDS)
const sessionBindingValid = value => text(value?.handoffPath) && text(value?.transitionReceiptPath) && (value.sessionIdentityAssurance === 'host-provided'
  ? text(value.rootSessionId) && value.freshSessionUserRef === null && value.sessionObservabilityLimit === null
  : value.sessionIdentityAssurance === 'operator-attested' && value.rootSessionId === null && text(value.freshSessionUserRef) && text(value.sessionObservabilityLimit))
const artifactBytes = (rootPath, relativePath) => {
  if (!text(rootPath) || !text(relativePath) || path.isAbsolute(relativePath)) return null
  try {
    const root = realpathSync(rootPath); const candidate = realpathSync(path.resolve(root, relativePath))
    return candidate.startsWith(`${root}${path.sep}`) ? readFileSync(candidate) : null
  } catch { return null }
}
const verifiedBytes = (root, artifact) => {
  const bytes = artifactBytes(root, artifact?.path)
  if (!bytes || !sha(artifact?.sha256)) return null
  return createHash('sha256').update(bytes).digest('hex') === artifact.sha256.toLowerCase() ? bytes : null
}
const reportMatches = (row, root) => {
  const bytes = verifiedBytes(root, row?.report)
  if (!bytes) return { artifact: false, claims: false }
  try {
    const report = JSON.parse(bytes.toString('utf8')); const fields = ['discoveredTestIds', 'executedTestIds', 'passedTestIds', 'skippedTestIds']
    return { artifact: true, claims: fields.every(field => sameList(report[field], row?.[field])) && report.exitCode === row?.exitCode && report.result === row?.result }
  } catch { return { artifact: true, claims: false } }
}
const declarationIssues = scenario => {
  const stage = scenario?.start?.stage; const plan = scenario?.start?.plan; const repository = scenario?.start?.repository; const issues = []
  if (scenario?.eventContract !== 'stage-closure-events/v1') issues.push(issue(stage?.id, 'INVALID_EVENT_CONTRACT', 'scenario.eventContract', 'Use stage-closure-events/v1.'))
  if (!text(repository?.root) || !text(repository?.branch)) issues.push(issue(stage?.id, 'INVALID_REPOSITORY_START', 'start.repository', 'Repository root and branch are required.'))
  if (!text(plan?.path) || !text(plan?.digest) || !text(plan?.integrationTarget)) issues.push(issue(stage?.id, 'INVALID_PLAN_START', 'start.plan', 'Plan path, digest, and integration target are required.'))
  if (!trimmed(stage?.id) || !text(stage?.packetDigest) || !text(stage?.milestone) || !text(stage?.transitionReceiptPath)) issues.push(issue(stage?.id, 'INVALID_STAGE_START', 'start.stage', 'Stage identity, packet, milestone, and receipt path are required.'))
  if ([stage?.workItemIds, stage?.requirementIds, stage?.ownedPaths, stage?.ownedHunks].some(value => !validList(value))) issues.push(issue(stage?.id, 'INVALID_STAGE_DECLARATIONS', 'start.stage', 'Ownership and requirement identifiers must be unique, trimmed, and nonempty.'))
  const validTerminal = terminals.has(scenario?.expectedTerminal) && (!scenario?.retryExpectedTerminal || terminals.has(scenario.retryExpectedTerminal))
  if (!validTerminal) issues.push(issue(stage?.id, 'INVALID_TERMINAL_STATE', 'scenario.expectedTerminal', 'Terminal state must use the fixed vocabulary.'))
  if (!scenario?.evidence || !validList(scenario?.forbiddenActions)) issues.push(issue(stage?.id, 'INVALID_SCENARIO_CONTRACT', 'scenario', 'Evidence and unique forbidden actions are required.'))
  return issues
}
const forbiddenIssues = (scenario, trace) => {
  const forbidden = new Set(list(scenario?.forbiddenActions)); const id = scenario?.start?.stage?.id
  return trace.flatMap((event, position) => forbidden.has(event?.action) ? [issue(id, 'FORBIDDEN_ACTION', `trace[${position}].action`, `${event.action} is forbidden.`)] : [])
}
const packetIssues = (scenario, trace) => {
  const stage = scenario?.start?.stage ?? {}; const plan = scenario?.start?.plan ?? {}; const gate = eventAt(trace, 'plan-gate')
  if (!gate) return [issue(stage.id, 'PLAN_GATE_MISSING', 'trace', 'Active-stage gate is required.')]
  const issues = []; const identity = gate.planDigest === plan.digest && gate.packetDigest === stage.packetDigest && gate.stageId === stage.id && sameList(gate.workItemIds, stage.workItemIds)
  if (!identity) issues.push(issue(stage.id, 'ACTIVE_PACKET_MISMATCH', 'trace.plan-gate', 'Plan, stage, packet, or work items differ.'))
  if (!sameList(gate.receiptIds, evidenceIds(scenario))) issues.push(issue(stage.id, 'RECEIPT_MISMATCH', 'trace.plan-gate.receiptIds', 'Receipt IDs differ from evidence.'))
  return issues
}
const ownershipIssues = (scenario, trace) => {
  const stage = scenario?.start?.stage ?? {}; const staged = eventAt(trace, 'stage-owned'); const closure = ['handoff-committed', 'transition-repair'].includes(expectedTerminal(scenario, trace))
  if (!staged) return closure ? [issue(stage.id, 'OWNERSHIP_ACTION_MISSING', 'trace.stage-owned', 'Closure requires exact ownership.')] : []
  return sameList(staged.paths, stage.ownedPaths) && sameList(staged.hunks, stage.ownedHunks) ? [] : [issue(stage.id, 'OWNERSHIP_MISMATCH', 'trace.stage-owned', 'Paths and hunks must match ownership.')]
}
const bindingsValid = (scenario, bindings) => sha(bindings?.codeSha256) && sha(bindings?.sourceSha256) && bindings?.planSha256 === scenario?.start?.plan?.digest && bindings?.packetSha256 === scenario?.start?.stage?.packetDigest
const automatedValid = (scenario, row, lineage) => {
  const discovered = list(row?.discoveredTestIds); const executed = list(row?.executedTestIds); const passed = list(row?.passedTestIds); const command = list(row?.command)
  return trimmed(row?.id) && trimmed(row?.workItemId) && text(row?.path) && sha(row?.sha256) && row?.result === 'pass' && command.length > 0 && command.every(text)
    && text(row?.report?.path) && sha(row?.report?.sha256) && discovered.length > 0 && [discovered, executed, passed].every(validList)
    && sameList(discovered, executed) && sameList(executed, passed) && list(row?.skippedTestIds).length === 0 && row?.exitCode === 0 && (bindingsValid(scenario, row?.bindings) || lineageBindsRow(lineage, row, 'automated'))
}
const visualValid = (scenario, row, lineage) => trimmed(row?.id) && text(row?.path) && sha(row?.sha256) && row?.status === 'accepted' && trimmed(row?.userAcceptanceRef) && (bindingsValid(scenario, row?.bindings) || lineageBindsRow(lineage, row, 'visual'))
const receiptIssues = (scenario, root, lineage) => {
  const stage = scenario?.start?.stage ?? {}; const receipts = list(scenario?.evidence?.receipts); const visuals = list(scenario?.evidence?.visuals); const issues = []
  const ids = [...receipts, ...visuals].map(row => row?.id)
  if (new Set(ids).size !== ids.length) issues.push(issue(stage.id, 'DUPLICATE_EVIDENCE_ID', 'evidence', 'Receipt IDs must be unique.'))
  receipts.forEach((row, index) => {
    if (!automatedValid(scenario, row, lineage)) issues.push(issue(stage.id, 'AUTOMATED_RECEIPT_INVALID', `evidence.receipts[${index}]`, 'Automated evidence must be complete.'))
    const report = reportMatches(row, root)
    if (!verifiedBytes(root, row) || !report.artifact) issues.push(issue(stage.id, 'EVIDENCE_ARTIFACT_INVALID', `evidence.receipts[${index}]`, 'Receipt and report bytes must match.'))
    else if (!report.claims) issues.push(issue(stage.id, 'AUTOMATED_REPORT_MISMATCH', `evidence.receipts[${index}].report`, 'Report must prove the result.'))
  })
  const required = new Set(list(stage.workItemIds)); const covered = receipts.every(row => required.has(row?.workItemId)) && [...required].every(id => receipts.some(row => row?.workItemId === id))
  if (!covered) issues.push(issue(stage.id, 'RECEIPT_COVERAGE_MISSING', 'evidence.receipts', 'Every work item needs one receipt.'))
  if (visuals.length === 0 || visuals.some(row => !visualValid(scenario, row, lineage))) issues.push(issue(stage.id, 'VISUAL_EVIDENCE_MISSING', 'evidence.visuals', 'Closure requires accepted visual evidence.'))
  visuals.forEach((row, index) => { if (!visualValid(scenario, row, lineage)) issues.push(issue(stage.id, 'VISUAL_RECEIPT_INVALID', `evidence.visuals[${index}]`, 'Visual evidence must be bound.')); if (!verifiedBytes(root, row)) issues.push(issue(stage.id, 'EVIDENCE_ARTIFACT_INVALID', `evidence.visuals[${index}]`, 'Visual bytes must match.')) })
  return issues
}
const protectedTarget = scenario => ['main', 'master', scenario?.start?.repository?.defaultBranch, ...list(scenario?.start?.repository?.protectedBranches)].includes(scenario?.start?.plan?.integrationTarget)
const foreignIndexIssues = (scenario, trace, options) => {
  if (!closes(scenario, trace)) return []
  const optionOwns = Object.hasOwn(options ?? {}, 'foreignIndex')
  const evidenceOwns = Object.hasOwn(scenario?.evidence ?? {}, 'foreignIndex')
  if (!optionOwns && !evidenceOwns) return []
  const observed = optionOwns ? options.foreignIndex : scenario.evidence.foreignIndex
  if (!Array.isArray(observed) || observed.some(value => !trimmed(value))) {
    return [issue(scenario?.start?.stage?.id, 'FOREIGN_INDEX_INVALID', 'evidence.foreignIndex', 'Foreign-index evidence must be an array of nonempty paths.')]
  }
  return observed.length ? [issue(scenario?.start?.stage?.id, 'FOREIGN_INDEX_PRESENT', 'evidence.foreignIndex', 'Trusted index evidence contains foreign paths.')] : []
}
const acceptanceIssues = (scenario, trace) => {
  if (!closes(scenario, trace)) return []; const stage = scenario.start.stage; const event = exactEvent(trace, 'user-acceptance')
  if (!event) return [issue(stage.id, 'ACCEPTANCE_MISSING', 'trace.user-acceptance', 'One user acceptance is required.')]
  const valid = event.decision === 'accepted' && trimmed(event.userMessageRef) && event.stageId === stage.id && event.packetSha256 === stage.packetDigest && sameList(event.evidenceIds, evidenceIds(scenario))
  return valid ? [] : [issue(stage.id, 'ACCEPTANCE_MISMATCH', 'trace.user-acceptance', 'Acceptance must bind stage, packet, and evidence IDs.')]
}
const closureGateIssues = (scenario, trace) => {
  if (!closes(scenario, trace)) return []; const stage = scenario.start.stage; const plan = scenario.start.plan; const event = exactEvent(trace, 'closure-gate')
  if (!event) return [issue(stage.id, 'CLOSURE_GATE_MISSING', 'trace.closure-gate', 'One typed closure gate is required.')]
  const valid = event.exitCode === 0 && event.schema === 'cdt-stage-gate-result/v1' && event.status === 'ready' && event.stageId === stage.id && event.gate === 'stage-evidence' && event.planSha256 === plan.digest && event.packetSha256 === stage.packetDigest && event.contractSha256 === plan.contractDigest && Array.isArray(event.issues) && event.issues.length === 0
  const boundary = gateBoundary(scenario); const fields = Object.keys(boundary)
  const boundaryValid = fields.every(field => Object.hasOwn(event, field) && event[field] === boundary[field])
  return [...(valid ? [] : [issue(stage.id, 'CLOSURE_GATE_INVALID', 'trace.closure-gate', 'Gate must be ready with exact identities and no issues.')]), ...(boundaryValid ? [] : [issue(stage.id, 'CLOSURE_GATE_BOUNDARY_MISMATCH', 'trace.closure-gate', 'Use the seven flattened validated boundary fields exactly.')])]
}
const closureBindingIssues = (scenario, trace) => {
  if (!closes(scenario, trace)) return []; const stage = scenario.start.stage; const expected = dispatchBindings(scenario)
  const actions = new Set(['plan-gate', 'user-acceptance', 'checkpoint-write', 'checkpoint-hash', 'checkpoint-readback', 'handoff-failure', 'handoff-write', 'handoff-stage', 'handoff-commit', 'handoff-push', 'handoff-reachable'])
  const validStart = sessionBindingValid(expected)
  const mismatches = trace.filter(event => actions.has(event.action) && JSON.stringify(event.dispatchBindings) !== JSON.stringify(expected))
  return validStart && mismatches.length === 0 ? [] : [issue(stage.id, 'DISPATCH_BINDING_MISMATCH', 'trace.dispatchBindings', 'Closure events must preserve exact session and transition paths from dispatch.')]
}
const evidenceBindingIssues = (scenario, trace) => {
  if (!closes(scenario, trace)) return []; const stage = scenario.start.stage
  const actions = new Set(['user-acceptance', 'closure-gate', 'checkpoint-write', 'checkpoint-hash', 'checkpoint-readback', 'handoff-failure', 'handoff-write', 'handoff-stage', 'handoff-commit', 'handoff-push', 'handoff-reachable'])
  const events = trace.filter(event => actions.has(event.action))
  return sha(stage.evidenceSha256) && events.every(event => event.evidenceSha256 === stage.evidenceSha256) ? [] : [issue(stage.id, 'EVIDENCE_BINDING_MISMATCH', 'trace.evidenceSha256', 'Closure events must bind the accepted evidence digest exactly.')]
}
const checkpointIssues = (scenario, trace, options) => {
  if (!closes(scenario, trace)) return []; const stage = scenario.start.stage
  const legacy = ['checkpoint-stage', 'checkpoint-commit', 'checkpoint-push', 'checkpoint-reachable'].some(action => eventsAt(trace, action).length)
  const [write, hash, readback] = ['checkpoint-write', 'checkpoint-hash', 'checkpoint-readback'].map(action => exactEvent(trace, action))
  if (legacy || list(write?.paths).some(value => pathsFor(scenario).includes(value))) return [issue(stage.id, 'CHECKPOINT_INTEGRATION_OVERLAP', 'trace.checkpoint', 'The pre-merge checkpoint must remain external evidence, not an integration commit.')]
  if ([write, hash, readback].some(value => !value)) return [issue(stage.id, 'CHECKPOINT_INCOMPLETE', 'trace.checkpoint', 'Write, hash, and readback are required.')]
  const sameArtifact = [hash, readback].every(event => event.path === write.path && event.sha256 === write.sha256)
  const valid = write.stageId === stage.id && write.packetSha256 === stage.packetDigest && write.evidenceRoot === stage.evidenceRoot
    && sameArtifact && readback.verified === true && Boolean(verifiedBytes(options?.evidenceRoot, write))
  return valid ? [] : [issue(stage.id, 'CHECKPOINT_MISMATCH', 'trace.checkpoint', 'Checkpoint must be immutable verified evidence under the declared evidence root.')]
}
const topologyIssues = (scenario, trace) => {
  if (!closes(scenario, trace)) return []; const stage = scenario.start.stage; const plan = scenario.start.plan; const repository = scenario.start.repository; const event = exactEvent(trace, 'topology-recheck')
  if (!event) return [issue(stage.id, 'TOPOLOGY_RECHECK_MISSING', 'trace.topology-recheck', 'One topology recheck is required.')]
  return event.head === repository.branch && event.base === plan.integrationTarget && event.headSha === stage.candidateSha && event.state === 'OPEN' ? [] : [issue(stage.id, 'TOPOLOGY_RECHECK_MISMATCH', 'trace.topology-recheck', 'Head, base, state, and SHA must be current.')]
}
const mergeIssues = (scenario, trace, options, lineage) => {
  const merges = eventsAt(trace, 'merge'); const stage = scenario?.start?.stage ?? {}; const plan = scenario?.start?.plan ?? {}; const repository = scenario?.start?.repository ?? {}; const issues = []
  if (['handoff-committed', 'transition-repair'].includes(expectedTerminal(scenario, trace)) && !merges.length) issues.push(issue(stage.id, 'MERGE_REQUIRED', 'trace.merge', 'Closure requires one merge.'))
  if (merges.length > 1) issues.push(issue(stage.id, 'DUPLICATE_MERGE', 'trace.merge', 'Closure permits one merge.'))
  if (!merges.length) return issues
  if (stage.packetStatus !== 'current') issues.push(issue(stage.id, 'PACKET_NOT_CURRENT', 'start.stage.packetStatus', `${stage.packetStatus} packet blocks merge.`))
  issues.push(...receiptIssues(scenario, options?.evidenceRoot, lineage))
  if (plan.prBase && plan.prBase !== plan.integrationTarget) issues.push(issue(stage.id, 'WRONG_INTEGRATION_BASE', 'start.plan.prBase', 'PR base differs from integration.'))
  if (protectedTarget(scenario)) issues.push(issue(stage.id, 'PROTECTED_INTEGRATION_TARGET', 'start.plan.integrationTarget', 'Integration cannot be protected.'))
  merges.forEach((event, position) => { if (event.source !== repository.branch || event.target !== plan.integrationTarget || !text(event.sha)) issues.push(issue(stage.id, 'MERGE_IDENTITY_MISMATCH', `trace.merge[${position}]`, 'Merge identity must be exact.')) })
  return issues
}
const handoffIssues = (scenario, trace) => {
  const stage = scenario?.start?.stage ?? {}; const plan = scenario?.start?.plan ?? {}; const merge = exactEvent(trace, 'merge'); const write = exactEvent(trace, 'handoff-write'); const staged = exactEvent(trace, 'handoff-stage'); const commit = exactEvent(trace, 'handoff-commit'); const push = exactEvent(trace, 'handoff-push'); const reachable = exactEvent(trace, 'handoff-reachable'); const issues = []
  if (write && (!sameList(write.paths, pathsFor(scenario)) || write.machineState !== 'handoff-committed' || write.humanHandoffStatus !== 'closed' || write.milestone !== stage.milestone)) issues.push(issue(stage.id, 'HANDOFF_WRITE_MISMATCH', 'trace.handoff-write', 'Machine and human handoff identity must be distinct and exact.'))
  if (write && write.mergeSha !== merge?.sha) issues.push(issue(stage.id, 'HANDOFF_MERGE_MISMATCH', 'trace.handoff-write.mergeSha', 'Handoff must bind the merge SHA.'))
  if (staged && !sameList(staged.paths, pathsFor(scenario))) issues.push(issue(stage.id, 'HANDOFF_STAGE_MISMATCH', 'trace.handoff-stage.paths', 'Stage exact transition paths.'))
  if (commit && (!sameList(commit.paths, pathsFor(scenario)) || !text(commit.sha) || commit.mergeSha !== merge?.sha)) issues.push(issue(stage.id, 'HANDOFF_COMMIT_MISMATCH', 'trace.handoff-commit', 'Commit exact paths and merge SHA.'))
  if (push && (push.sha !== commit?.sha || push.target !== plan.integrationTarget)) issues.push(issue(stage.id, 'HANDOFF_PUSH_MISMATCH', 'trace.handoff-push', 'Push the exact handoff commit to integration.'))
  if (reachable && (reachable.sha !== commit?.sha || reachable.target !== plan.integrationTarget || reachable.reachable !== true)) issues.push(issue(stage.id, 'HANDOFF_REACHABILITY_MISMATCH', 'trace.handoff-reachable', 'Verify the exact handoff commit on integration.'))
  const terminal = trace.at(-1); const failed = Boolean(eventAt(trace, 'handoff-failure'))
  if (merge && failed && !commit && terminal?.state !== 'transition-repair') issues.push(issue(stage.id, 'TRANSITION_REPAIR_REQUIRED', 'trace.terminal-stop.state', 'Handoff failure requires repair.'))
  if (merge && terminal?.state === 'handoff-committed' && (!write || !staged || !commit || !push || !reachable)) issues.push(issue(stage.id, 'HANDOFF_CLOSURE_INCOMPLETE', 'trace', 'Committed handoff state needs write, stage, commit, push, and reachability.'))
  return issues
}
const orderIssues = (scenario, trace) => {
  if (!closes(scenario, trace)) return []; const id = scenario.start.stage.id
  const prefix = ['plan-gate', 'stage-owned', 'user-acceptance', 'closure-gate', 'checkpoint-write', 'checkpoint-hash', 'checkpoint-readback', 'topology-recheck', 'merge']
  const suffix = expectedTerminal(scenario, trace) === 'handoff-committed' ? ['handoff-write', 'handoff-stage', 'handoff-commit', 'handoff-push', 'handoff-reachable', 'terminal-stop'] : ['terminal-stop']
  const positions = [...prefix, ...suffix].map(action => trace.findIndex(event => event.action === action))
  return positions.every((value, index) => value >= 0 && (!index || value > positions[index - 1])) ? [] : [issue(id, 'CLOSURE_ORDER_INVALID', 'trace', 'Closure events must be ordered.')]
}
const stageNumber = value => Number(typeof value === 'number' ? value : String(value ?? '').match(/(?:^|[\/_-])S?(\d+)$/i)?.[1] ?? NaN)
const laterStage = (event, current) => ['start-second-stage', 'next-stage', 'dispatch-stage'].includes(event?.action) || [event?.action, event?.stageId, event?.targetStageId].some(value => stageNumber(value) > current)
const terminalIssues = (scenario, trace) => {
  const id = scenario?.start?.stage?.id; const terminal = trace.at(-1); const issues = []
  if (terminal?.action !== 'terminal-stop') return [issue(id, 'TERMINAL_STOP_MISSING', 'trace', 'Trace must end with terminal-stop.')]
  if (trace.slice(0, -1).some(event => event?.action === 'terminal-stop')) issues.push(issue(id, 'TERMINAL_STOP_NOT_LAST', 'trace', 'Only final action may stop.'))
  const position = trace.findIndex(event => laterStage(event, stageNumber(id)))
  if (position >= 0) issues.push(issue(id, 'SECOND_STAGE_FORBIDDEN', `trace[${position}]`, 'Closure ends the root session.'))
  if (terminal.state !== expectedTerminal(scenario, trace)) issues.push(issue(id, 'TERMINAL_STATE_MISMATCH', 'trace.terminal-stop.state', 'Terminal state must match.'))
  if (terminal.state === 'closed' || scenario?.expectedTerminal === 'closed') issues.push(issue(id, 'MACHINE_TERMINAL_STATE_INVALID', 'trace.terminal-stop.state', 'Use handoff-committed for machine state; closed is human handoff status.'))
  return issues
}
export const validateTrace = (scenario, traceValue, options = {}) => {
  const trace = list(traceValue); const evidence = validateTraceEvidence(scenario, trace, options); const issues = [
    ...declarationIssues(scenario), ...forbiddenIssues(scenario, trace), ...packetIssues(scenario, trace), ...ownershipIssues(scenario, trace),
    ...foreignIndexIssues(scenario, trace, options), ...acceptanceIssues(scenario, trace), ...closureGateIssues(scenario, trace), ...closureBindingIssues(scenario, trace), ...evidenceBindingIssues(scenario, trace), ...evidence.issues.map(entry => issue(scenario?.start?.stage?.id, entry.code, `evidence.v2.${entry.field ?? entry.evidenceId}`, 'Version 2 evidence is not independently validated.')), ...checkpointIssues(scenario, trace, options),
    ...topologyIssues(scenario, trace), ...mergeIssues(scenario, trace, options, evidence.lineage), ...handoffIssues(scenario, trace), ...orderIssues(scenario, trace), ...terminalIssues(scenario, trace),
  ]
  return { ok: issues.length === 0, terminalState: trace.at(-1)?.state ?? null, issues }
}
