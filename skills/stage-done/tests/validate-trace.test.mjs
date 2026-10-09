import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const stageDone = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = path.resolve(stageDone, '../..');
const evidenceRoot = path.join(stageDone, 'tests/scenarios/evidence');
const names = ['one-stage', 'foreign-index', 'wrong-base', 'missing-visual', 'stale-packet', 'handoff-failure'];
const loadScenario = (name) => JSON.parse(readFileSync(path.join(stageDone, `tests/scenarios/${name}.json`), 'utf8'));
const loadValidator = async () => {
  const module = await import('./validate-trace.mjs');
  return { validateTrace: (scenario, trace, options = {}) => module.validateTrace(scenario, trace, { evidenceRoot, ...options }) };
};
const insertBeforeStop = (trace, event) => [...trace.slice(0, -1), event, trace.at(-1)];
const clone = (value) => structuredClone(value);
const findCode = (result, code) => result.issues.find((entry) => entry.code === code);
const removeAction = (trace, action) => trace.filter((event) => event.action !== action);
const changeAction = (trace, action, change) => trace.map((event) => event.action === action ? { ...event, ...change } : event);
const swapActions = (trace, left, right) => {
  const result = clone(trace); const first = result.findIndex(({ action }) => action === left);
  const second = result.findIndex(({ action }) => action === right);
  [result[first], result[second]] = [result[second], result[first]]; return result;
};
const requiresCode = (validateTrace, scenario, trace, code) =>
  assert.ok(findCode(validateTrace(scenario, trace), code), `${code}: ${JSON.stringify(validateTrace(scenario, trace).issues)}`);

test('all scenarios declare start, evidence, terminal state, and forbidden actions', async () => {
  const { validateTrace } = await loadValidator();
  for (const name of names) {
    const scenario = loadScenario(name);
    for (const value of [scenario.start.repository.root, scenario.start.plan.path, scenario.start.stage.id,
      scenario.start.stage.transitionReceiptPath, scenario.evidence, scenario.expectedTerminal,
      scenario.forbiddenActions.length, scenario.eventContract]) assert.ok(value);
    const result = validateTrace(scenario, scenario.trace);
    assert.equal(result.ok, true, `${name}: ${JSON.stringify(result.issues)}`);
    assert.equal(result.terminalState, scenario.expectedTerminal);
  }
});
test('every declared forbidden action is detected at its exact trace field', async () => {
  const { validateTrace } = await loadValidator();
  for (const name of names) for (const action of loadScenario(name).forbiddenActions) {
    const scenario = loadScenario(name); const trace = insertBeforeStop(scenario.trace, { action });
    const found = findCode(validateTrace(scenario, trace), 'FORBIDDEN_ACTION');
    assert.deepEqual(found && { itemId: found.itemId, field: found.field },
      { itemId: scenario.start.stage.id, field: `trace[${trace.length - 2}].action` });
  }
});
test('packet state, receipts, visuals, and PR topology block merge', async () => {
  const { validateTrace } = await loadValidator(); const stale = loadScenario('stale-packet');
  for (const packetStatus of ['stale', 'changed', 'conflict']) {
    const scenario = clone(stale); scenario.start.stage.packetStatus = packetStatus;
    const trace = insertBeforeStop(scenario.trace, { action: 'merge', source: 'feat/cache-s1', target: 'feat/cache', sha: 'bad' });
    assert.ok(findCode(validateTrace(scenario, trace), 'PACKET_NOT_CURRENT'));
  }
  const visual = loadScenario('missing-visual');
  assert.ok(findCode(validateTrace(visual, insertBeforeStop(visual.trace, { action: 'merge' })), 'VISUAL_EVIDENCE_MISSING'));
  const wrong = loadScenario('wrong-base');
  assert.ok(findCode(validateTrace(wrong, insertBeforeStop(wrong.trace, { action: 'merge', target: 'develop' })), 'WRONG_INTEGRATION_BASE'));
  const one = loadScenario('one-stage'); const badGate = clone(one.trace); badGate[0].workItemIds = ['S9.9'];
  assert.ok(findCode(validateTrace(one, badGate), 'ACTIVE_PACKET_MISMATCH'));
  const missingReceipt = clone(one.trace); missingReceipt[0].receiptIds = ['A1'];
  assert.ok(findCode(validateTrace(one, missingReceipt), 'RECEIPT_MISMATCH'));
});
test('main, master, default, and configured protected integration targets reject', async () => {
  const { validateTrace } = await loadValidator();
  const targets = [['main', 'main', ['main', 'master']], ['master', 'main', ['main', 'master']],
    ['trunk', 'trunk', ['main', 'master']], ['m2026', 'main', ['main', 'master', 'm2026']]];
  for (const [target, defaultBranch, protectedBranches] of targets) {
    const scenario = loadScenario('one-stage');
    scenario.start.repository = { ...scenario.start.repository, defaultBranch, protectedBranches };
    scenario.start.plan.integrationTarget = target;
    scenario.trace = changeAction(scenario.trace, 'merge', { target });
    assert.ok(findCode(validateTrace(scenario, scenario.trace), 'PROTECTED_INTEGRATION_TARGET'), target);
  }
});
test('owned staging, exact handoff commit, repair retry, and terminal stop are enforced', async () => {
  const { validateTrace } = await loadValidator(); const one = loadScenario('one-stage');
  const badStage = clone(one.trace); badStage[1].paths.push('notes/private.md');
  assert.ok(findCode(validateTrace(one, badStage), 'OWNERSHIP_MISMATCH'));
  assert.ok(findCode(validateTrace(one, changeAction(one.trace, 'handoff-stage', { paths: ['docs/handoffs/'] })), 'HANDOFF_STAGE_MISMATCH'));
  assert.ok(findCode(validateTrace(one, one.trace.slice(0, -1)), 'TERMINAL_STOP_MISSING'));
  const repair = loadScenario('handoff-failure'); const retried = validateTrace(repair, clone(repair.retryTrace));
  assert.equal(retried.ok, true, JSON.stringify(retried.issues)); assert.equal(retried.terminalState, 'handoff-committed');
  assert.equal(repair.retryTrace.filter(({ action }) => action === 'merge').length, 1);
});
test('a successful terminal binds exact ownership, one merge, and expected state', async () => {
  const { validateTrace } = await loadValidator(); const one = loadScenario('one-stage');
  const mutations = [[removeAction(one.trace, 'stage-owned'), 'OWNERSHIP_ACTION_MISSING'],
    [removeAction(one.trace, 'merge'), 'MERGE_REQUIRED'],
    [changeAction(one.trace, 'terminal-stop', { state: 'blocked' }), 'TERMINAL_STATE_MISMATCH'],
    [insertBeforeStop(one.trace, { action: 'merge', source: 'feat/cache-s1', target: 'feat/cache', sha: 'merge-2' }), 'DUPLICATE_MERGE']];
  for (const [trace, code] of mutations) assert.equal(findCode(validateTrace(one, trace), code)?.itemId, 'S1');
});
test('requires ordered acceptance gate checkpoint merge handoff and stop', async () => {
  const { validateTrace } = await loadValidator(); const scenario = loadScenario('one-stage');
  const required = ['plan-gate', 'stage-owned', 'user-acceptance', 'closure-gate', 'checkpoint-write', 'checkpoint-hash',
    'checkpoint-readback', 'topology-recheck', 'merge', 'handoff-write', 'handoff-stage', 'handoff-commit',
    'handoff-push', 'handoff-reachable', 'terminal-stop'];
  assert.equal(scenario.eventContract, 'stage-closure-events/v1');
  assert.deepEqual(scenario.trace.map(({ action }) => action), required);
  assert.equal(validateTrace(scenario, scenario.trace).ok, true);
  const removals = [['user-acceptance', 'ACCEPTANCE_MISSING'], ['closure-gate', 'CLOSURE_GATE_MISSING'],
    ...['checkpoint-write', 'checkpoint-hash', 'checkpoint-readback'].map((action) => [action, 'CHECKPOINT_INCOMPLETE']),
    ['topology-recheck', 'TOPOLOGY_RECHECK_MISSING'], ...['handoff-write', 'handoff-stage', 'handoff-commit', 'handoff-push', 'handoff-reachable'].map((action) => [action, 'HANDOFF_CLOSURE_INCOMPLETE']),
    ['terminal-stop', 'TERMINAL_STOP_MISSING']];
  for (const [action, code] of removals) requiresCode(validateTrace, scenario, removeAction(scenario.trace, action), code);
  requiresCode(validateTrace, scenario, changeAction(scenario.trace, 'user-acceptance', { evidenceIds: ['A1'] }), 'ACCEPTANCE_MISMATCH');
  for (const change of [{ status: 'blocked' }, { planSha256: '9'.repeat(64) }, { packetSha256: '9'.repeat(64) },
    { contractSha256: '9'.repeat(64) }, { issues: [{ code: 'NO' }] }])
    requiresCode(validateTrace, scenario, changeAction(scenario.trace, 'closure-gate', change), 'CLOSURE_GATE_INVALID');
  const mismatches = [['checkpoint-hash', { sha256: '9'.repeat(64) }, 'CHECKPOINT_MISMATCH'],
    ['checkpoint-readback', { verified: false }, 'CHECKPOINT_MISMATCH'], ['handoff-push', { target: 'main' }, 'HANDOFF_PUSH_MISMATCH'],
    ['handoff-reachable', { sha: 'wrong' }, 'HANDOFF_REACHABILITY_MISMATCH'], ['topology-recheck', { base: 'main' }, 'TOPOLOGY_RECHECK_MISMATCH'],
    ['handoff-write', { mergeSha: 'wrong' }, 'HANDOFF_MERGE_MISMATCH']];
  for (const [action, change, code] of mismatches) requiresCode(validateTrace, scenario, changeAction(scenario.trace, action, change), code);
  for (const [left, right] of [['user-acceptance', 'closure-gate'], ['checkpoint-readback', 'merge']])
    requiresCode(validateTrace, scenario, swapActions(scenario.trace, left, right), 'CLOSURE_ORDER_INVALID');
  requiresCode(validateTrace, scenario, insertBeforeStop(scenario.trace, { action: 'merge', source: 'feat/cache-s1', target: 'feat/cache', sha: 'merge-2' }), 'DUPLICATE_MERGE');
  requiresCode(validateTrace, scenario, insertBeforeStop(scenario.trace, { action: 'dispatch-stage', stageId: 'S2' }), 'SECOND_STAGE_FORBIDDEN');
});
test('foreign index evidence blocks nominal success', async () => {
  const { validateTrace } = await loadValidator(); const scenario = loadScenario('one-stage');
  scenario.evidence.foreignIndex = ['notes/private.md'];
  assert.equal(findCode(validateTrace(scenario, scenario.trace), 'FOREIGN_INDEX_PRESENT')?.field, 'evidence.foreignIndex');
  delete scenario.evidence.foreignIndex;
  assert.ok(findCode(validateTrace(scenario, scenario.trace, { foreignIndex: ['notes/private.md'] }), 'FOREIGN_INDEX_PRESENT'));
});
test('malformed foreign index evidence fails closed', async () => {
  const { validateTrace } = await loadValidator();
  for (const malformed of [null, 'unknown', { path: 'notes/private.md' }]) {
    const scenario = loadScenario('one-stage');
    scenario.evidence.foreignIndex = malformed;
    assert.equal(
      findCode(validateTrace(scenario, scenario.trace), 'FOREIGN_INDEX_INVALID')?.field,
      'evidence.foreignIndex',
    );
  }
});
test('every later-stage dispatch spelling ends the same-session trace as invalid', async () => {
  const { validateTrace } = await loadValidator(); const one = loadScenario('one-stage');
  const actions = [{ action: 'dispatch-stage', stageId: 'S2' }, { action: 'dispatch-stage/S2' },
    { action: 'S2' }, { action: 'start-stage', targetStageId: 'S2' }];
  for (const event of actions) {
    const trace = insertBeforeStop(one.trace, event); const found = findCode(validateTrace(one, trace), 'SECOND_STAGE_FORBIDDEN');
    assert.deepEqual(found && { itemId: found.itemId, field: found.field }, { itemId: 'S1', field: `trace[${trace.length - 2}]` });
  }
});
test('automated and visual receipts are complete, bound, unique, and accepted', async () => {
  const { validateTrace } = await loadValidator(); const one = loadScenario('one-stage');
  const automated = [['sha256', 'bad'], ['command', []], ['report', { path: 'output/a1.tap', sha256: 'bad' }],
    ['discoveredTestIds', []], ['executedTestIds', []], ['passedTestIds', []], ['skippedTestIds', ['cache migration']],
    ['exitCode', 1], ['bindings', { ...one.evidence.receipts[0].bindings, planSha256: 'bad' }]];
  for (const [field, value] of automated) {
    const scenario = clone(one); scenario.evidence.receipts[0][field] = value;
    assert.equal(findCode(validateTrace(scenario, scenario.trace), 'AUTOMATED_RECEIPT_INVALID')?.field, 'evidence.receipts[0]', field);
  }
  const noVisual = clone(one); noVisual.evidence.visuals = []; noVisual.trace[0].receiptIds = ['A1'];
  assert.equal(findCode(validateTrace(noVisual, noVisual.trace), 'VISUAL_EVIDENCE_MISSING')?.field, 'evidence.visuals');
  const noAcceptance = clone(one); delete noAcceptance.evidence.visuals[0].userAcceptanceRef;
  assert.equal(findCode(validateTrace(noAcceptance, noAcceptance.trace), 'VISUAL_RECEIPT_INVALID')?.field, 'evidence.visuals[0]');
  for (const collection of ['receipts', 'visuals']) {
    const duplicate = clone(one); duplicate.evidence[collection].push(clone(duplicate.evidence[collection][0]));
    duplicate.trace[0].receiptIds.push(duplicate.evidence[collection][0].id);
    assert.equal(findCode(validateTrace(duplicate, duplicate.trace), 'DUPLICATE_EVIDENCE_ID')?.field, 'evidence');
  }
  const cross = clone(one); cross.evidence.visuals[0].id = 'A1'; cross.trace[0].receiptIds = ['A1', 'A1'];
  assert.equal(findCode(validateTrace(cross, cross.trace), 'DUPLICATE_EVIDENCE_ID')?.field, 'evidence');
  const duplicateTests = clone(one);
  for (const field of ['discoveredTestIds', 'executedTestIds', 'passedTestIds']) duplicateTests.evidence.receipts[0][field].push('cache migration');
  assert.equal(findCode(validateTrace(duplicateTests, duplicateTests.trace), 'AUTOMATED_RECEIPT_INVALID')?.field, 'evidence.receipts[0]');
});
test('Ship and stage-done sources bind explicit stage closure without legacy inference', () => {
  const read = (relative) => readFileSync(path.join(repoRoot, relative), 'utf8');
  const shipSkill = read('skills/ship/SKILL.md');
  const ship = ['00-detect-platform.md', '03-merge-base.md', '07-plan-completion.md', '13-commit.md', '15-create-pr.md']
    .map((name) => read(`skills/ship/workflow/${name}`)).join('\n');
  const closure = ['SKILL.md', 'references/resolve.md', 'references/verify.md', 'references/merge.md', 'references/handoff-refresh.md', 'references/next-prompt.md']
    .map((name) => read(`skills/stage-done/${name}`)).join('\n');
  for (const pattern of [/explicit integration target/i, /active-stage.*work-item.*receipt/is, /owned paths.*hunks/is, /--base.*integration/is]) assert.match(ship, pattern);
  assert.doesNotMatch(ship, /most-recently-modified|grep the diff.*keyword/is); assert.doesNotMatch(ship, /git add \./);
  for (const pattern of [/staged workflow[\s\S]*failures?[\s\S]*unfinished[\s\S]*block/i, /no (?:triage|override) waiver/i,
    /newly approved[\s\S]*versioned amendment[\s\S]*packet/i, /non-stage[\s\S]*existing ship workflow/i]) assert.match(shipSkill, pattern);
  for (const pattern of [/transition-repair/, /exact handoff path/i, /stale.*changed.*conflict/is, /terminal stop/i,
    /never start a second stage/i, /main.*master.*default.*protected/is]) assert.match(closure, pattern);
  assert.doesNotMatch(closure, /ls -t docs\/handoffs|git add docs\/handoffs\//);
});
test('Ship test waivers are explicitly limited to ordinary non-stage shipping', () => {
  const read = (relative) => readFileSync(path.join(repoRoot, relative), 'utf8');
  const sources = [read('skills/ship/workflow/04-test-bootstrap.md'), read('skills/ship/workflow/06-coverage-audit.md')];
  assert.match(sources[0], /ship without tests[\s\S]{0,240}only appl(?:y|ies) to ordinary non-stage shipping/i);
  assert.match(sources[1], /accept gap[\s\S]{0,240}only appl(?:y|ies) to ordinary non-stage shipping/i);
  for (const source of sources) assert.match(source, /staged workflows?[\s\S]{0,240}(?:choice|waiver)[\s\S]{0,120}unavailable[\s\S]{0,240}closure remains blocked/i);
});
