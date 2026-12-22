// run.mjs --live records every guarded attempt and the adapter's steps, by the allowlist only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { node, put } from './eval-suite-helpers.mjs';
import { editLines, passing, replayReport, threeCases } from './eval-tamper-helpers.mjs';
import { read } from './eval-skill-helpers.mjs';
import { byTrace, events, starts, traceProblems } from './eval-trace-helpers.mjs';

const CEILINGS = { spend: { amount: 20, currency: 'USD' }, calls: 20, retries: 1, requestTimeoutMs: 100 };
const ADAPTER = `import { appendFileSync } from 'node:fs';
export const versions = { code: 'c1', prompt: '1', model: 'fake', settings: 'none' };
let calls = 0;
export const run = async ({ testCase, call, trace }) => {
  const ids = await trace.retrieval('search', { question: testCase.input.question }, (s) => { s.set({ documents: ['doc-1'] }); return ['doc-1']; });
  await trace.tool('lookup', { table: 'orders', password: 'SECRET-tool' }, () => ids);
  const raw = await call({ worstCost: { amount: 1, currency: 'USD' }, name: 'write', send: async () => {
    appendFileSync('calls.log', 'x');
    calls += 1;
    if (calls === 1) throw new Error('SECRET-in-error');
    return { value: '{"sql": "SELECT 1"}', usage: { inputTokens: 1, outputTokens: 1, cost: { amount: 1, currency: 'USD' } } };
  } });
  const answer = trace.parse('read', raw, JSON.parse);
  return trace.delivery('reply', {}, () => ({ ...answer, apiKey: 'SECRET-output' }));
};
`;

const live = (t, { adapter = ADAPTER, allow = ['question', 'sql', 'raw', 'table'], ceilings = {} } = {}) => {
  const project = passing(t, { plan: threeCases({ ceilings: { ...CEILINGS, ...ceilings } }) });
  put(project, 'evals/adapter.mjs', adapter);
  put(project, 'evals/allow.json', JSON.stringify(allow));
  const r = node(join(project, 'evals/run.mjs'), ['--live', '--run', 'l'], { cwd: project });
  return { project, ...r };
};
const traces = (project) => [...byTrace(events(join(project, 'evals/traces/l.jsonl'))).values()];
const report = (project, run = 'l') => node(join(project, 'evals/report.mjs'), ['--run', run], { cwd: project });

test('a new suite records no content until fields are named', (t) => {
  const project = passing(t);
  assert.deepEqual(JSON.parse(read(join(project, 'evals/allow.json'))), []);
});

test('every attempt is a model span under the case, retries are linked, and steps are spans', (t) => {
  const r = live(t);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const [first, second] = traces(r.project);
  const spans = starts(first);
  assert.deepEqual(spans.map((s) => s.kind), ['request', 'retrieval', 'tool', 'model', 'model', 'parse', 'delivery']);
  assert.ok(spans.slice(1).every((s) => s.parent === spans[0].span));
  const [failed, retried] = spans.filter((s) => s.kind === 'model');
  assert.equal(retried.retryOf, failed.span);
  const ends = first.filter((e) => e.event === 'end');
  assert.equal(ends.find((e) => e.span === failed.span).status, 'error');
  const ok = ends.find((e) => e.span === retried.span);
  assert.deepEqual([ok.output.raw, ok.usage.cost], ['{"sql": "SELECT 1"}', { amount: 1, currency: 'USD' }]);
  assert.deepEqual(ends.find((e) => e.span === spans[1].span).documents, ['doc-1']);
  assert.deepEqual([first, second].flatMap(traceProblems), []);
  assert.doesNotMatch(read(join(r.project, 'evals/traces/l.jsonl')), /SECRET/);
  // The failed attempt has no known cost, which the report already says.
  assert.deepEqual(report(r.project).json.gaps.map((g) => g.kind), ['usage-unknown']);
});

test('an unreadable reply shows as a failed parse and the case as not finished', (t) => {
  const r = live(t, { adapter: ADAPTER.replace(`'{"sql": "SELECT 1"}'`, `'{oops'`), ceilings: { retries: 1 } });
  const [first] = traces(r.project);
  const parse = starts(first).find((s) => s.kind === 'parse');
  assert.equal(first.find((e) => e.event === 'end' && e.span === parse.span).status, 'error');
  assert.equal(report(r.project).json.verdict, 'UNPROVEN');
});

test('an invalid allowlist stops the run before any call', (t) => {
  const project = passing(t, { plan: threeCases({ ceilings: CEILINGS }) });
  put(project, 'evals/adapter.mjs', ADAPTER);
  put(project, 'evals/allow.json', '{"all": true}');
  const r = node(join(project, 'evals/run.mjs'), ['--live', '--run', 'l'], { cwd: project });
  assert.equal(r.code, 2);
  assert.equal(existsSync(join(project, 'calls.log')), false);
});

test('a recording failure is visible and stops further paid calls', (t) => {
  const broken = ADAPTER.replace('const ids =', `const { rmSync, mkdirSync } = await import('node:fs');
  rmSync('evals/traces/l.jsonl'); mkdirSync('evals/traces/l.jsonl');
  const ids =`);
  const r = live(t, { adapter: broken });
  assert.deepEqual([r.code, r.json.stopped, r.json.written], [2, 'recording-failed', 1], r.stdout);
  assert.ok(r.json.recording.failures > 0);
  assert.equal(read(join(r.project, 'calls.log')), 'xx');
  assert.equal(readdirSync(join(r.project, 'evals/results')).length, 1);
});

test('a request made while grading is not a span of the case', (t) => {
  const r = live(t);
  put(r.project, 'evals/evaluators/wrong-join.mjs', `export const evaluate = async ({ call }) => {
  await call({ worstCost: { amount: 1, currency: 'USD' }, send: async () => ({ value: 'PASS', usage: {} }) });
  return { verdict: 'PASS', reason: 'asked' };
};`);
  const second = node(join(r.project, 'evals/run.mjs'), ['--live', '--run', 'g'], { cwd: r.project });
  assert.equal(second.code, 0, second.stdout);
  assert.deepEqual([...byTrace(events(join(r.project, 'evals/traces/g.jsonl'))).values()].flatMap(traceProblems), []);
  const kinds = report(r.project, 'g').json.gaps.map((g) => g.kind);
  assert.ok(!kinds.some((k) => k.startsWith('trace')), kinds.join());
});

const cut = (edit) => (rows) => rows.map((e) => (e.event === 'end' && e.trace === 'rec-hard' ? { ...e, ...edit } : e));

test('a recording with a shortened or incomplete output can never give PASS', (t) => {
  for (const edit of [{ dropped: 1 }, { truncated: [{ field: 'output.sql', originalLength: 9000 }] },
    { truncated: [{ field: 'endState.rows', originalLength: 2000 }] }]) {
    const project = passing(t);
    editLines(project, 'evals/recordings/base.jsonl', cut(edit));
    const r = replayReport(project);
    assert.equal(r.json.verdict, 'UNPROVEN', JSON.stringify(edit));
    assert.ok(r.json.gaps.some((g) => g.kind === 'trace-shortened'));
  }
});

test('a shortened output still lets a FAIL count', (t) => {
  const project = passing(t, { hardSql: 'SELECT 1 FROM a JOIN b ON o.id = c.id' });
  editLines(project, 'evals/recordings/base.jsonl', cut({ dropped: 1 }));
  assert.equal(replayReport(project).json.verdict, 'FAIL');
});

const EMPTY_REJECTIONS = [
  ['the adapter throws nothing', `export const versions = {};
export const run = async () => { throw undefined; };
`],
  ['a swallowed request rejects with nothing', `export const versions = {};
export const run = async ({ call }) => {
  await call({ worstCost: { amount: 1, currency: 'USD' }, send: () => Promise.reject() }).catch(() => {});
  return { sql: 'SELECT 1' };
};
`],
];
for (const [name, adapter] of EMPTY_REJECTIONS) {
  test(`${name}: the case is not finished, never PASS`, (t) => {
    const r = live(t, { adapter, ceilings: { retries: 0 } });
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.notEqual(report(r.project).json.verdict, 'PASS');
    assert.ok(traces(r.project).every((own) => own.at(-1).status === 'error'));
  });
}
