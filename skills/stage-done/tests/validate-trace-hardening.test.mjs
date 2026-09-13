import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateTrace } from './validate-trace.mjs';

const testsRoot = path.dirname(fileURLToPath(import.meta.url));
const evidenceRoot = path.join(testsRoot, 'scenarios/evidence');
const load = () => JSON.parse(readFileSync(path.join(testsRoot, 'scenarios/one-stage.json'), 'utf8'));
const clone = (value) => structuredClone(value);
const validate = (scenario, trace = scenario.trace) => validateTrace(scenario, trace, { evidenceRoot });
const code = (result, expected) => result.issues.some((entry) => entry.code === expected);
const beforeStop = (trace, event) => [...trace.slice(0, -1), event, trace.at(-1)];

test('closure rejects nonexistent or invented artifact bytes and hashes', () => {
  for (const [collection, field, value] of [
    ['receipts', 'path', 'missing-receipt.json'],
    ['receipts', 'path', '../outside-receipt.json'],
    ['receipts', 'path', '/tmp/outside-receipt.json'],
    ['receipts', 'sha256', 'a'.repeat(64)],
    ['receipts', 'report', { path: 'missing-report.json', sha256: 'b'.repeat(64) }],
    ['receipts', 'report', { path: 'reports/cache-report.json', sha256: 'b'.repeat(64) }],
    ['visuals', 'path', 'missing-visual.png'],
    ['visuals', 'sha256', 'c'.repeat(64)],
  ]) {
    const scenario = load();
    scenario.evidence[collection][0][field] = value;
    assert.equal(code(validate(scenario), 'EVIDENCE_ARTIFACT_INVALID'), true, `${collection}.${field}`);
  }
});

test('closure rejects arbitrary terminal states and semantic later-stage actions', () => {
  const arbitrary = load();
  arbitrary.expectedTerminal = 'done';
  arbitrary.trace.at(-1).state = 'done';
  assert.equal(code(validate(arbitrary), 'INVALID_TERMINAL_STATE'), true);

  const later = load();
  later.trace = beforeStop(later.trace, { action: 'launch-stage', stageId: 2 });
  assert.equal(code(validate(later), 'SECOND_STAGE_FORBIDDEN'), true);
});

test('closure declarations require unique trimmed nonempty identifiers and tests', () => {
  const mutations = [
    (scenario) => { scenario.start.stage.workItemIds = []; scenario.trace[0].workItemIds = []; },
    (scenario) => { scenario.start.stage.requirementIds = []; },
    (scenario) => { scenario.start.stage.ownedPaths = []; scenario.trace[1].paths = []; },
    (scenario) => { scenario.start.stage.ownedHunks = []; scenario.trace[1].hunks = []; },
    (scenario) => { scenario.start.stage.workItemIds.push('S1.1'); scenario.trace[0].workItemIds.push('S1.1'); },
    (scenario) => { scenario.start.stage.requirementIds.push('R1'); },
    (scenario) => { scenario.start.stage.requirementIds = [' R1 ']; },
    (scenario) => { scenario.evidence.receipts[0].id = ' A1 '; scenario.trace[0].receiptIds[0] = ' A1 '; },
    (scenario) => { scenario.evidence.receipts[0].discoveredTestIds = []; scenario.evidence.receipts[0].executedTestIds = []; scenario.evidence.receipts[0].passedTestIds = []; },
    (scenario) => { scenario.evidence.receipts[0].command = ['node', ' ']; },
    (scenario) => { scenario.evidence.visuals[0].userAcceptanceRef = ' '; },
  ];
  for (const mutate of mutations) {
    const scenario = load(); mutate(scenario);
    assert.equal(validate(scenario).ok, false);
  }
});

test('report bytes must independently prove the claimed test result', () => {
  const scenario = load();
  scenario.evidence.receipts[0].passedTestIds = ['invented test'];
  scenario.evidence.receipts[0].executedTestIds = ['invented test'];
  scenario.evidence.receipts[0].discoveredTestIds = ['invented test'];
  assert.equal(code(validate(scenario), 'AUTOMATED_REPORT_MISMATCH'), true);
});

test('legacy integration checkpoint and closed machine terminal are rejected', () => {
  const current = load();
  const legacy = clone(current);
  legacy.expectedTerminal = 'closed';
  legacy.trace = current.trace.flatMap((event) => {
    if (event.action === 'checkpoint-write') return [{ action: 'checkpoint-write', status: 'open', stageId: 'S1',
      packetSha256: current.start.stage.packetDigest, paths: [current.start.stage.handoffPath, current.start.stage.transitionReceiptPath] }];
    if (event.action === 'checkpoint-hash') return [{ action: 'checkpoint-stage', paths: [current.start.stage.handoffPath, current.start.stage.transitionReceiptPath] }];
    if (event.action === 'checkpoint-readback') return [
      { action: 'checkpoint-commit', paths: [current.start.stage.handoffPath, current.start.stage.transitionReceiptPath], sha: 'checkpoint-1' },
      { action: 'checkpoint-push', sha: 'checkpoint-1', target: current.start.plan.integrationTarget },
      { action: 'checkpoint-reachable', sha: 'checkpoint-1', target: current.start.plan.integrationTarget, reachable: true },
    ];
    if (['handoff-push', 'handoff-reachable'].includes(event.action)) return [];
    if (event.action === 'terminal-stop') return [{ ...event, state: 'closed' }];
    return [event];
  });
  assert.equal(code(validate(legacy), 'CHECKPOINT_INTEGRATION_OVERLAP'), true);
  assert.equal(code(validate(legacy), 'MACHINE_TERMINAL_STATE_INVALID'), true);
});

test('every closure boundary preserves the exact dispatch session and transition paths', () => {
  const scenario = load();
  const actions = ['plan-gate', 'user-acceptance', 'checkpoint-write', 'checkpoint-hash',
    'checkpoint-readback', 'handoff-write', 'handoff-stage', 'handoff-commit', 'handoff-push', 'handoff-reachable'];
  for (const action of actions) {
    const changed = clone(scenario.trace);
    const event = changed.find((entry) => entry.action === action);
    event.dispatchBindings.rootSessionId = 'other-root-session';
    assert.equal(code(validate(scenario, changed), 'DISPATCH_BINDING_MISMATCH'), true, action);
  }
});

test('closure gate consumes the seven flattened validated boundary fields', () => {
  const scenario = load();
  const fields = ['personalInstallationDigest', 'rootSessionId', 'sessionIdentityAssurance', 'freshSessionUserRef',
    'sessionObservabilityLimit', 'handoffPath', 'transitionReceiptPath'];
  for (const field of fields) {
    const changed = clone(scenario.trace);
    const gate = changed.find((entry) => entry.action === 'closure-gate');
    gate[field] = gate[field] === null ? 'tampered' : null;
    assert.equal(code(validate(scenario, changed), 'CLOSURE_GATE_BOUNDARY_MISMATCH'), true, field);
    const omitted = clone(scenario.trace);
    delete omitted.find((entry) => entry.action === 'closure-gate')[field];
    assert.equal(code(validate(scenario, omitted), 'CLOSURE_GATE_BOUNDARY_MISMATCH'), true, `missing ${field}`);
  }
});

test('accepted closure binds one evidence digest through acceptance gate checkpoint and handoff', () => {
  const scenario = load();
  const actions = ['user-acceptance', 'closure-gate', 'checkpoint-write', 'checkpoint-hash', 'checkpoint-readback',
    'handoff-write', 'handoff-stage', 'handoff-commit', 'handoff-push', 'handoff-reachable'];
  assert.equal(validate(scenario).ok, true, JSON.stringify(validate(scenario).issues));
  for (const action of actions) {
    const changed = clone(scenario.trace);
    changed.find((entry) => entry.action === action).evidenceSha256 = '9'.repeat(64);
    assert.equal(code(validate(scenario, changed), 'EVIDENCE_BINDING_MISMATCH'), true, action);
    const omitted = clone(scenario.trace);
    delete omitted.find((entry) => entry.action === action).evidenceSha256;
    assert.equal(code(validate(scenario, omitted), 'EVIDENCE_BINDING_MISMATCH'), true, `missing ${action}`);
  }
});

test('all six session and transition fields propagate beyond the closure gate', () => {
  const scenario = load();
  assert.equal(validate(scenario).ok, true, JSON.stringify(validate(scenario).issues));
  for (const action of ['plan-gate', 'checkpoint-write', 'handoff-write']) {
    for (const field of ['freshSessionUserRef', 'sessionObservabilityLimit']) {
      const changed = clone(scenario.trace);
      changed.find((entry) => entry.action === action).dispatchBindings[field] = 'tampered';
      assert.equal(code(validate(scenario, changed), 'DISPATCH_BINDING_MISMATCH'), true, `${action}.${field}`);
      const omitted = clone(scenario.trace);
      delete omitted.find((entry) => entry.action === action).dispatchBindings[field];
      assert.equal(code(validate(scenario, omitted), 'DISPATCH_BINDING_MISMATCH'), true, `missing ${action}.${field}`);
    }
  }
});

test('operator-attested closure accepts its exact null ref and observability tuple', () => {
  const scenario = load();
  const operator = { rootSessionId: null, sessionIdentityAssurance: 'operator-attested',
    freshSessionUserRef: 'user-message:fresh-root', sessionObservabilityLimit: 'host session identity unavailable',
    handoffPath: scenario.start.stage.handoffPath, transitionReceiptPath: scenario.start.stage.transitionReceiptPath };
  Object.assign(scenario.start.stage, operator);
  for (const event of scenario.trace) {
    if (event.dispatchBindings) event.dispatchBindings = { ...operator };
    if (event.action === 'closure-gate') Object.assign(event, operator);
  }
  assert.equal(validate(scenario).ok, true, JSON.stringify(validate(scenario).issues));
});

import './validate-trace-lineage.test.mjs';
