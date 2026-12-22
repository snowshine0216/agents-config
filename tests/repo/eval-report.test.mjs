// report.mjs verdict rules: every gap in contracts.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assess, kinds, suite } from './eval-report-helpers.mjs';

const result = (edit) => (d) => Object.assign(d.results[0], edit);
const live = (usage) => (d) => {
  d.results = d.results.map((r) => ({ ...r, mode: 'live', usage: { ...r.usage, cost: { amount: 0, currency: 'USD' }, ...usage } }));
  d.traces = { replay: [], live: d.traces.replay };
};
const platform = (count) => (d) => { d.plan.tracing = { mode: 'platform', platform: 'phoenix', instrument: [] }; d.traceCount = count; };

const GAPS = [
  ['missing result', (d) => { d.results = d.results.slice(1); }, 'missing'],
  ['duplicate result', (d) => { d.results = [...d.results, d.results[0]]; }, 'duplicate'],
  ['unknown case', (d) => { d.results = [...d.results, { ...d.results[0], case: 'ghost' }]; }, 'unknown-id'],
  ['unknown trial', (d) => { d.results = [...d.results, { ...d.results[0], trial: 2 }]; }, 'unknown-id'],
  ['unknown verdict', result({ verdict: 'MAYBE' }), 'unknown-verdict'],
  ['skip', result({ verdict: 'SKIP' }), 'unknown-verdict'],
  ['UNPROVEN result', result({ verdict: 'UNPROVEN' }), 'unproven'],
  ['malformed result', result({ usage: 3 }), 'invalid-result'],
  ['unknown result field', result({ trusted: true }), 'invalid-result'],
  ['result from another run', result({ run: 'r2' }), 'invalid-result'],
  ['stale rubric version', result({ rubricVersion: '0.0' }), 'rubric-version'],
  ['evaluator differs from plan', result({ evaluator: 'human' }), 'evaluator-mismatch'],
  ['no trace', result({ trace: null }), 'trace-incomplete'],
  ['span without end', (d) => { d.traces.replay = d.traces.replay.filter((e) => !(e.event === 'end' && e.span === 's2')); }, 'trace-incomplete'],
  ['missing parent', (d) => { d.traces.replay = d.traces.replay.map((e) => (e.parent === 's1' ? { ...e, parent: 's9' } : e)); }, 'trace-incomplete'],
  ['root without versions', (d) => { d.traces.replay = d.traces.replay.map((e) => ({ ...e, versions: undefined })); }, 'trace-incomplete'],
  ['trace of another case', result({ trace: 'rec-sql-step-1' }), 'trace-incomplete'],
  ['extra trace', (d) => { d.traces.replay = [...d.traces.replay, ...d.traces.replay.filter((e) => e.trace === 'rec-sql-step-1').map((e) => ({ ...e, trace: 'again' }))]; }, 'trace-count'],
  ['platform without a count', platform(null), 'trace-count'],
  ['platform count differs', platform(3), 'trace-count'],
  ['live cost unknown', live({ cost: null }), 'usage-unknown'],
  ['live latency unknown', live({ latencyMs: null }), 'usage-unknown'],
  ['another currency', result({ usage: { inputTokens: 1, outputTokens: 1, latencyMs: 1, cost: { amount: 1, currency: 'CNY' } } }), 'currency'],
  ['incomplete rubric', (d) => { d.rubrics.set('wrong-join', { version: '0.1', problems: ['no FAIL example'] }); }, 'rubric-incomplete'],
  ['missing rubric', (d) => { d.rubrics.delete('wrong-join'); }, 'rubric-incomplete'],
  ['failure mode without a case', (d) => { d.cases = d.cases.map((c) => ({ ...c, failureModes: ['wrong-join'] })); d.results = d.results.filter((r) => r.evaluator === 'code'); }, 'no-case'],
  ['case with an unknown failure mode', (d) => { d.cases[1].failureModes = ['wrong-join', 'ghost']; }, 'unknown-id'],
];

test('the clean example suite passes', () => {
  const r = assess(suite());
  assert.deepEqual([r.verdict, r.exit, r.gaps], ['PASS', 0, []]);
  assert.deepEqual(r.counts, { expected: 3, pass: 3, fail: 0, unproven: 0 });
});

for (const [name, edit, kind] of GAPS) {
  test(`gap makes the run UNPROVEN: ${name}`, () => {
    const r = assess(suite(edit));
    assert.deepEqual([r.verdict, r.exit], ['UNPROVEN', 2], JSON.stringify(r.gaps));
    assert.ok(kinds(r).includes(kind), `${kind}: ${JSON.stringify(r.gaps)}`);
  });
}

test('platform and live runs can pass', () => {
  assert.equal(assess(suite(platform(2))).verdict, 'PASS');
  assert.equal(assess(suite(live({}))).verdict, 'PASS');
});

test('a counted FAIL outranks gaps and still lists them', () => {
  const r = assess(suite((d) => { d.results = [{ ...d.results[0], verdict: 'FAIL' }, d.results[1]]; }));
  assert.deepEqual([r.verdict, r.exit], ['FAIL', 1]);
  assert.ok(kinds(r).includes('missing'));
});

test('a FAIL that cannot be counted is UNPROVEN', () => {
  for (const edit of [{ rubricVersion: '0.0' }, { trace: null }, { evaluator: 'judge' }]) {
    assert.equal(assess(suite(result({ verdict: 'FAIL', ...edit }))).verdict, 'UNPROVEN');
  }
  assert.equal(assess(suite((d) => { d.results = [{ ...d.results[0], verdict: 'FAIL' }, ...d.results]; })).verdict, 'UNPROVEN');
});

test('no cases is UNPROVEN even with nothing else wrong', () => {
  const r = assess(suite((d) => { d.cases = []; d.results = []; }));
  assert.deepEqual([r.verdict, r.exit], ['UNPROVEN', 2]);
});
