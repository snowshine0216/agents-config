import { validateEvidenceLineage } from './evidence-lineage.mjs'
import { validateTerminalMetadata } from './terminal-metadata.mjs'

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right)
const artifact = row => ({ path: row?.path, sha256: row?.sha256 })
export const lineageBindsRow = (lineage, row, type) => {
  if (!lineage?.valid) return false
  const selected = lineage.effectiveEvidence.find(entry => entry.evidenceId === row?.id)
  const allowed = type === 'visual' ? selected?.acceptanceRefs : [selected?.receipt]
  return Array.isArray(allowed) && allowed.some(reference => same(reference, artifact(row)))
}
export const validateTraceEvidence = (scenario, trace, options) => {
  const source = scenario?.evidence?.lineage
  if (!source) return { lineage: null, issues: [] }
  const lineage = validateEvidenceLineage({ ...source, artifactsByHash: options?.artifactsByHash,
    authoritativeTransitions: options?.authoritativeTransitions, currentManifests: options?.currentManifests })
  const terminalSource = scenario?.evidence?.terminalMetadata; const stage = scenario?.start?.stage
  const expectedPaths = [stage?.handoffPath, stage?.transitionReceiptPath]
  const merge = trace?.find(event => event?.action === 'merge')
  const pathIssue = same([...(terminalSource?.frozenExecution?.metadataPaths ?? [])].sort(), [...expectedPaths].sort()) ? []
    : [{ code: 'TERMINAL_METADATA_PATH_MISMATCH', field: 'terminalMetadata.frozenExecution.metadataPaths' }]
  const identityIssue = terminalSource?.frozenExecution?.packetDigest === stage?.packetDigest
    && terminalSource?.metadataDelta?.acceptedHead === stage?.candidateSha && terminalSource?.metadataDelta?.mergeCommit === merge?.sha ? []
    : [{ code: 'TERMINAL_STAGE_BINDING_MISMATCH', field: 'terminalMetadata' }]
  const terminal = terminalSource ? validateTerminalMetadata({ ...terminalSource,
    authoritativeGit: options?.authoritativeTerminalGit, artifactBytes: options?.artifactsByHash })
    : { valid: false, issues: [{ code: 'TERMINAL_METADATA_MISSING', field: 'terminalMetadata' }] }
  return { lineage, terminal, issues: [...lineage.issues, ...pathIssue, ...identityIssue, ...terminal.issues] }
}
