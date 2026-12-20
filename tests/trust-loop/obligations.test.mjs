import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAdapter, mergeAdapters, ADAPTER_SCHEMA } from '../../scripts/trust-loop/adapter.mjs';
import { derivePlan } from '../../scripts/trust-loop/obligations.mjs';

const adapter = (over = {}) => ({
  schema: ADAPTER_SCHEMA,
  capabilities: [
    { id: 'decoder', paths: ['src/decoder/**'], boundaries: ['untrusted-input', 'typed'],
      behaviors: [{ id: 'decoder.keeps-fields', class: 'unit', assertions: ['decodes every field'] }] },
    { id: 'report', paths: ['src/report.js'], behaviors: [{ id: 'report.totals', class: 'unit', assertions: ['report totals match'] }] },
    { id: 'ledger', paths: ['src/ledger.js'], boundaries: ['concurrency'],
      model: { id: 'ledger-model', invariant: 'balance never negative', symbols: ['post'], events: ['post', 'retry'], files: ['src/ledger.js'] } },
  ],
  edges: [{ from: 'decoder', to: 'report' }, { from: 'report', to: 'decoder' }],
  cases: {
    'decoder.valid': { class: 'integration', assertions: ['accepts a complete payload'] },
    'decoder.invalid': { class: 'integration', assertions: ['rejects a payload without id'] },
  },
  commands: { unit: 'test', static: 'check', integration: 'contract', property: 'property', fuzz: 'fuzz', model: 'model', mutation: 'mutate' },
  ...over,
});
const ids = (plan, rule) => plan.obligations.filter(o => o.rule === rule).map(o => o.id).sort();

test('adapter: schema version, unknown boundary kinds and unresolved edges are configuration gaps', () => {
  assert.equal(validateAdapter(adapter()).ok, true);
  assert.match(validateAdapter(adapter({ schema: 'trust-loop/adapter-v0' })).problems.join(), /incompatible adapter schema/);
  const odd = adapter();
  odd.capabilities[1] = { ...odd.capabilities[1], boundaries: ['quantum'] };
  assert.match(validateAdapter(odd).problems.join(), /unknown boundary quantum/);
  assert.match(validateAdapter(adapter({ edges: [{ from: 'decoder', to: 'ghost' }] })).problems.join(), /unresolved edge decoder -> ghost/);
});

test('plan: an unknown boundary kind adds an adapter gap but never an undefined check class', () => {
  const odd = adapter();
  odd.capabilities[1] = { ...odd.capabilities[1], boundaries: ['quantum'] };
  const plan = derivePlan({ base: odd, candidate: odd, changes: [{ status: 'M', path: 'src/report.js' }] });
  assert.ok(plan.requiredClasses.every((c) => typeof c === 'string'));
  assert.ok(plan.gaps.some((g) => g.rule === 'adapter'));
});

test('plan: a decoder change derives contract, property, fuzz, valid/invalid cases and downstream behaviors once despite a cycle', () => {
  const plan = derivePlan({ base: adapter(), candidate: adapter(), changes: [{ status: 'M', path: 'src/decoder/json.js' }] });
  assert.deepEqual(plan.requiredClasses, ['fuzz', 'integration', 'property', 'static', 'unit']);
  assert.deepEqual(ids(plan, 'boundary.validity'), ['decoder.invalid', 'decoder.valid']);
  assert.deepEqual(ids(plan, 'behavior.proof'), ['decoder.keeps-fields']);
  assert.deepEqual(ids(plan, 'impact.coverage'), ['report.totals']);
  assert.deepEqual(plan.gaps, []);
  assert.deepEqual(derivePlan({ base: adapter(), candidate: adapter(), changes: [{ status: 'M', path: 'src/decoder/json.js' }] }), plan, 'deterministic');
});

test('plan: a neutral producer-only diff still selects the downstream test; removing the edge in the candidate cannot erase it', () => {
  const candidate = adapter({ edges: [] });
  const plan = derivePlan({ base: adapter(), candidate, changes: [{ status: 'M', path: 'src/decoder/json.js' }] });
  assert.deepEqual(ids(plan, 'impact.coverage'), ['report.totals']);
});

test('plan: removing a case from the candidate adapter keeps the base requirement', () => {
  const candidate = adapter();
  delete candidate.cases['decoder.invalid'];
  const plan = derivePlan({ base: adapter(), candidate, changes: [{ status: 'M', path: 'src/decoder/json.js' }] });
  assert.ok(ids(plan, 'boundary.validity').includes('decoder.invalid'));
});

test('plan: a declared boundary without a mapped case or command is a gap, not a silent pass', () => {
  const base = adapter({ cases: {}, commands: { unit: 'test', static: 'check', property: 'property' } });
  const plan = derivePlan({ base, candidate: base, changes: [{ status: 'M', path: 'src/decoder/json.js' }] });
  const gapText = plan.gaps.map(g => `${g.rule}:${g.id}`).join(' ');
  assert.match(gapText, /boundary\.validity:decoder\.valid/);
  assert.match(gapText, /check\.classes:fuzz/);
  assert.match(gapText, /check\.classes:integration/);
});

test('plan: an unclassified executable path is a classification gap with baseline checks; docs are not', () => {
  const plan = derivePlan({ base: adapter(), candidate: adapter(), changes: [{ status: 'A', path: 'src/upload/parse.ts' }, { status: 'M', path: 'README.md' }] });
  assert.deepEqual(plan.requiredClasses, ['static', 'unit']);
  assert.deepEqual(plan.gaps.map(g => g.id), ['src/upload/parse.ts']);
  assert.equal(plan.gaps[0].rule, 'classification');
});

test('plan: both sides of a rename are classified', () => {
  const plan = derivePlan({ base: adapter(), candidate: adapter(), changes: [{ status: 'R', path: 'src/codec.js', from: 'src/decoder/json.js' }] });
  assert.ok(plan.changedCapabilities.includes('decoder'));
  assert.ok(plan.gaps.some(g => g.id === 'src/codec.js'));
});

test('plan: a modeled concurrency capability requires model, mutation, model.scope and model.freshness', () => {
  const plan = derivePlan({ base: adapter(), candidate: adapter(), changes: [{ status: 'M', path: 'src/ledger.js' }] });
  assert.ok(plan.requiredClasses.includes('model') && plan.requiredClasses.includes('mutation'));
  assert.deepEqual(ids(plan, 'model.scope'), ['ledger-model']);
  assert.deepEqual(ids(plan, 'model.freshness'), ['ledger-model']);
});

test('plan: project extras add requirements; a candidate cannot drop shared minimums', () => {
  const base = adapter();
  base.capabilities[1] = { ...base.capabilities[1], checks: ['mutation'] };
  const candidate = adapter();
  candidate.capabilities[0] = { ...candidate.capabilities[0], boundaries: [] };
  const plan = derivePlan({ base, candidate, changes: [{ status: 'M', path: 'src/decoder/json.js' }] });
  assert.ok(plan.requiredClasses.includes('fuzz'));
  assert.ok(plan.requiredClasses.includes('mutation'), 'impacted consumer extras apply');
  assert.deepEqual(mergeAdapters(base, candidate).capabilities[0].boundaries.sort(), ['typed', 'untrusted-input']);
});
