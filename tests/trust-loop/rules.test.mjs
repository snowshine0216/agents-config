import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePlan as evaluateStrict, RULE_IDS } from '../../scripts/trust-loop/rules.mjs';
import { CHECK_CLASSES } from '../../scripts/trust-loop/adapter.mjs';

// Every class completed with exit 0 unless a test supplies its own attempts.
const evaluatePlan = (args) => evaluateStrict({ attempts: CHECK_CLASSES.map((c) => ({ class: c, status: 0 })), ...args });
import { validateCorrectionProof } from '../../scripts/trust-loop/correct-check.mjs';

const ok = (name) => ({ name, ok: true, skipped: false });
const bad = (name, message = 'expected rejection') => ({ name, ok: false, skipped: false, failure: { kind: 'assertion', message } });
const env = (type, assertions, extra = {}) => ({ type, assertions, ...extra });
const model = { id: 'm', invariant: 'never negative', symbols: ['post'], events: ['post', 'retry'], files: ['src/l.js'], reviewed: { revision: 'r1', events: ['post', 'retry'], files: { 'src/l.js': 'h1' } } };
const plan = (obligations, extra = {}) => ({
  obligations: [...new Set(obligations.map(o => o.class))].map(c => ({ id: c, rule: 'check.classes', class: c })).concat(obligations),
  gaps: [], models: { m: model }, ...extra,
});
const validity = [
  { id: 'd.valid', rule: 'boundary.validity', class: 'integration', assertions: ['accepts complete'] },
  { id: 'd.invalid', rule: 'boundary.validity', class: 'integration', assertions: ['rejects missing id'] },
];
const verdict = (res, rule) => res.rules[rule].verdict;

test('rules: the rule set is the six Pstack rules plus class coverage, classification and adapter', () => {
  assert.deepEqual(RULE_IDS, ['correction.proof', 'boundary.validity', 'impact.coverage', 'behavior.proof', 'model.scope', 'model.freshness', 'check.classes', 'classification', 'adapter']);
});

test('boundary.validity: valid and invalid examples pass; dropping the field check fails the invalid case only', () => {
  const good = evaluatePlan({ plan: plan(validity), results: [env('integration', [ok('accepts complete'), ok('rejects missing id')])] });
  assert.equal(verdict(good, 'boundary.validity'), 'PASS');
  assert.equal(good.overall, 'PASS');
  const broken = evaluatePlan({ plan: plan(validity), results: [env('integration', [ok('accepts complete'), bad('rejects missing id')])] });
  assert.equal(verdict(broken, 'boundary.validity'), 'FAIL');
  assert.deepEqual(broken.rules['boundary.validity'].obligations.map(o => o.verdict), ['PASS', 'FAIL']);
  assert.equal(broken.overall, 'FAIL');
});

test('behavior.proof: named assertions only; unrelated successes, skipped and wrong-class results do not count', () => {
  const ob = [{ id: 'b', rule: 'behavior.proof', class: 'unit', assertions: ['totals match'] }];
  assert.equal(verdict(evaluatePlan({ plan: plan(ob), results: [env('unit', [ok('totals match')])] }), 'behavior.proof'), 'PASS');
  assert.equal(verdict(evaluatePlan({ plan: plan(ob), results: [env('unit', [bad('totals match')])] }), 'behavior.proof'), 'FAIL');
  assert.equal(verdict(evaluatePlan({ plan: plan(ob), results: [env('unit', [ok('something else')])] }), 'behavior.proof'), 'UNPROVEN');
  assert.equal(verdict(evaluatePlan({ plan: plan(ob), results: [env('unit', [{ ...ok('totals match'), skipped: true }])] }), 'behavior.proof'), 'UNPROVEN');
  assert.equal(verdict(evaluatePlan({ plan: plan(ob), results: [env('integration', [ok('totals match')])] }), 'behavior.proof'), 'UNPROVEN');
});

test('behavior.proof: a new safeguard needs fault evidence that its assertion kills the variant', () => {
  const ob = [{ id: 'g', rule: 'behavior.proof', class: 'unit', assertions: ['blocks leak'] }, { id: 'g#fault', rule: 'behavior.proof', class: 'mutation', fault: 'g', assertions: ['blocks leak'] }];
  const unit = env('unit', [ok('blocks leak')]);
  const mutation = (faults) => env('mutation', [ok('mutants executed')], { faults });
  assert.equal(verdict(evaluatePlan({ plan: plan(ob), results: [unit, mutation([{ behavior: 'g', variant: 'drop guard', killed: true, killedBy: ['blocks leak'] }])] }), 'behavior.proof'), 'PASS');
  assert.equal(verdict(evaluatePlan({ plan: plan(ob), results: [unit, mutation([{ behavior: 'g', variant: 'drop guard', killed: false, killedBy: [] }])] }), 'behavior.proof'), 'FAIL');
  assert.equal(verdict(evaluatePlan({ plan: plan(ob), results: [unit, mutation([{ behavior: 'g', variant: 'drop guard', killed: true, killedBy: ['unrelated'] }])] }), 'behavior.proof'), 'UNPROVEN');
  assert.equal(verdict(evaluatePlan({ plan: plan(ob), results: [unit, mutation([])] }), 'behavior.proof'), 'UNPROVEN');
  assert.equal(verdict(evaluatePlan({ plan: plan(ob), results: [unit, mutation([
    { behavior: 'g', variant: 'drop guard', killed: true, killedBy: ['blocks leak'] },
    { behavior: 'g', variant: 'weaken bound', killed: false, killedBy: [] },
  ])] }), 'behavior.proof'), 'FAIL');
  assert.equal(verdict(evaluatePlan({ plan: plan(ob), results: [unit, mutation([
    { behavior: 'g', variant: 'drop guard', killed: true, killedBy: ['blocks leak'] },
    { behavior: 'g', variant: 'weaken bound', killed: true, killedBy: ['unrelated'] },
  ])] }), 'behavior.proof'), 'UNPROVEN');
  assert.equal(verdict(evaluatePlan({ plan: plan(ob), results: [unit, mutation([
    { behavior: 'g', variant: 'drop guard', killed: true, killedBy: ['blocks leak'] },
    { behavior: 'g', variant: '', killed: true, killedBy: ['blocks leak'] },
  ])] }), 'behavior.proof'), 'UNPROVEN');
  assert.equal(verdict(evaluatePlan({ plan: plan(ob), results: [unit, mutation([
    { behavior: 'g', variant: 'drop guard', killed: true, killedBy: ['blocks leak'] },
    { behavior: 'g', variant: 'weaken bound', killed: true, killedBy: ['blocks leak'] },
  ])] }), 'behavior.proof'), 'PASS');
});

const modelOb = [{ id: 'm', rule: 'model.scope', class: 'model' }];
const modelRun = (over = {}) => env('model', [ok('ledger model explored')], { models: [{ id: 'm', kind: 'bounded', holds: true, invariant: 'never negative', coveredSymbols: ['post', 'extra'], assumptions: ['one writer per key'], bounds: { depth: 6 }, statesExplored: 412, brokenVariant: { id: 'no-lock', rejected: true, counterexample: ['post', 'retry', 'post'] }, ...over }] });

test('model.scope: checks invariant, symbols, assumptions, bounds, search and a rejected broken variant', () => {
  const good = evaluatePlan({ plan: plan(modelOb), results: [modelRun()] });
  assert.equal(verdict(good, 'model.scope'), 'PASS');
  assert.match(good.rules['model.scope'].obligations[0].detail, /bounded check, not a proof/);
  for (const [over, expected] of [
    [{ statesExplored: 0 }, 'UNPROVEN'], [{ bounds: {} }, 'UNPROVEN'], [{ bounds: undefined }, 'UNPROVEN'],
    [{ coveredSymbols: ['extra'] }, 'UNPROVEN'], [{ invariant: 'something weaker' }, 'UNPROVEN'], [{ assumptions: undefined }, 'UNPROVEN'],
    [{ brokenVariant: { id: 'no-lock', rejected: false, counterexample: [] } }, 'FAIL'], [{ brokenVariant: undefined }, 'UNPROVEN'],
    [{ brokenVariant: { id: 'no-lock', counterexample: ['post'] } }, 'UNPROVEN'],
    [{ brokenVariant: { id: 'no-lock', rejected: 'yes', counterexample: ['post'] } }, 'UNPROVEN'],
    [{ holds: false }, 'FAIL'],
  ]) assert.equal(verdict(evaluatePlan({ plan: plan(modelOb), results: [modelRun(over)] }), 'model.scope'), expected, JSON.stringify(over));
  assert.equal(verdict(evaluatePlan({ plan: plan(modelOb), results: [modelRun({ kind: 'proof', bounds: undefined })] }), 'model.scope'), 'PASS');
});

test('model.freshness: drift in code or events stays UNPROVEN until a reviewed record matches', () => {
  const ob = [{ id: 'm', rule: 'model.freshness', class: 'model' }];
  const run = (current, models) => verdict(evaluatePlan({ plan: plan(ob, models ? { models } : {}), results: [modelRun()], currentModels: { m: current } }), 'model.freshness');
  assert.equal(run({ files: { 'src/l.js': 'h1' }, events: ['post', 'retry'] }), 'PASS');
  assert.equal(run({ files: { 'src/l.js': 'h2' }, events: ['post', 'retry'] }), 'UNPROVEN');
  assert.equal(run({ files: { 'src/l.js': 'h1' }, events: ['cancel', 'post', 'retry'] }), 'UNPROVEN');
  assert.equal(run({ files: { 'src/l.js': 'h1' }, events: ['post', 'retry'] }, { m: { ...model, reviewed: null } }), 'UNPROVEN');
});

test('check.classes: zero cases, skipped rows, failed commands and missing results never pass', () => {
  const p = plan([], { obligations: [{ id: 'unit', rule: 'check.classes', class: 'unit' }] });
  assert.equal(evaluatePlan({ plan: p, results: [env('unit', [ok('a')])] }).overall, 'PASS');
  assert.equal(evaluatePlan({ plan: p, results: [env('unit', [])] }).overall, 'UNPROVEN');
  assert.equal(evaluatePlan({ plan: p, results: [env('unit', [{ ...ok('a'), skipped: true }])] }).overall, 'UNPROVEN');
  assert.equal(evaluatePlan({ plan: p, results: [] }).overall, 'UNPROVEN');
  assert.equal(evaluatePlan({ plan: p, results: [env('unit', [ok('a')])], attempts: [{ class: 'unit', status: 1 }] }).overall, 'FAIL');
});

test('gaps make their rule UNPROVEN and the whole verdict UNPROVEN', () => {
  const res = evaluatePlan({ plan: plan([], { gaps: [{ id: 'src/x.ts', rule: 'classification', reason: 'unclassified' }] }), results: [] });
  assert.equal(verdict(res, 'classification'), 'UNPROVEN');
  assert.equal(verdict(res, 'model.scope'), 'NOT_APPLICABLE');
  assert.equal(res.overall, 'UNPROVEN');
});

const correction = { id: 'R7', ledger: 'R7', original: 'aaa', class: 'unit', assertion: 'keeps the field', controls: ['parses an empty object'], expectedFailure: 'field missing', kind: 'behavior-regression', layer: 'executable-test' };
const proof = (beforeRows, afterRows, over = {}) => ({
  correction, ledgerIds: ['R6', 'R7'], candidate: 'bbb', attempts: { before: { status: 1 }, after: { status: 0 } },
  before: { revision: 'aaa', result: env('unit', beforeRows) },
  after: { revision: 'bbb', result: env('unit', afterRows) }, ...over,
});

test('correction.proof: binds the exact case, the intended pre-fix failure, a passing control and the ledger row', () => {
  const control = ok('parses an empty object');
  assert.deepEqual(validateCorrectionProof(proof([bad('keeps the field', 'field missing: id'), control], [ok('keeps the field'), control])), { ok: true, verdict: 'PASS', problems: [] });
  const reject = (p) => { const r = validateCorrectionProof(p); assert.equal(r.ok, false); return r.problems.join(' | '); };
  assert.match(reject(proof([ok('keeps the field'), bad('unrelated test')], [ok('keeps the field'), control])), /did not fail before/);
  assert.match(reject(proof([{ ...bad('keeps the field'), failure: { kind: 'setup', message: 'field missing: cannot import' } }], [ok('keeps the field'), control])), /setup failure/);
  assert.match(reject(proof([bad('keeps the field', 'TypeError: x is undefined'), control], [ok('keeps the field'), control])), /intended failure/);
  assert.match(reject(proof([bad('keeps the field', 'field missing'), bad('parses an empty object')], [ok('keeps the field'), control])), /control/);
  assert.match(reject(proof([bad('keeps the field', 'field missing'), control], [ok('another test'), control])), /does not pass after/);
  assert.match(reject(proof([bad('keeps the field', 'field missing'), control], [ok('keeps the field'), control], { ledgerIds: ['R6'] })), /ledger/);
  assert.match(reject(proof([bad('keeps the field', 'field missing'), control], [ok('keeps the field'), control], { before: { revision: 'zzz', result: env('unit', [bad('keeps the field', 'field missing'), control]) } })), /original revision/);
  assert.match(reject(proof([bad('keeps the field', 'field missing'), control], [ok('keeps the field'), control], { correction: { ...correction, layer: 'prose' } })), /prose-only/);
});
