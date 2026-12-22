// A run that did not finish stays UNPROVEN however it is read: live, replayed, imported or by an edited result.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { node, put, script } from './eval-suite-helpers.mjs';
import { editLines, passing, threeCases } from './eval-tamper-helpers.mjs';
import { assess, JUDGE, label, suite } from './eval-report-helpers.mjs';
import { GOOD, exportOf, importFile, platformProject, rootSpan, verdictOf } from './eval-phoenix-helpers.mjs';
import { read } from './eval-skill-helpers.mjs';

const CEILINGS = { spend: { amount: 20, currency: 'USD' }, calls: 20, retries: 0, requestTimeoutMs: 100 };
// The adapter catches the failed request and still returns a good answer.
const ADAPTER = (send) => `export const versions = {};
export const run = async ({ call }) => {
  await call({ worstCost: { amount: 1, currency: 'USD' }, send: ${send} }).catch(() => {});
  return { sql: 'SELECT 1' };
};
`;
const lines = (path) => read(path).trim().split('\n').map((l) => JSON.parse(l));

for (const [status, send] of [['error', `() => Promise.reject(new Error('503'))`], ['timeout', '() => new Promise(() => {})']]) {
  test(`a live run that ended in ${status} replays as UNPROVEN with the same reason`, (t) => {
    const project = passing(t, { plan: threeCases({ ceilings: CEILINGS }) });
    put(project, 'evals/adapter.mjs', ADAPTER(send));
    put(project, 'evals/allow.json', '["question", "schema", "sql"]');
    const run = (args) => node(join(project, 'evals/run.mjs'), args, { cwd: project });
    assert.equal(run(['--live', '--run', 'l']).code, 0);
    mkdirSync(join(project, 'evals/recordings'), { recursive: true });
    copyFileSync(join(project, 'evals/traces/l.jsonl'), join(project, 'evals/recordings/base.jsonl'));
    assert.equal(run(['--run', 'r']).code, 0);
    const reasons = (id) => [...new Set(lines(join(project, `evals/results/${id}.jsonl`)).map((r) => `${r.verdict} ${r.reason}`))];
    assert.deepEqual(reasons('r'), reasons('l'));
    assert.deepEqual(reasons('r'), [`UNPROVEN the capability did not finish: ${status}`]);
    const report = () => node(join(project, 'evals/report.mjs'), ['--run', 'r'], { cwd: project }).json;
    assert.equal(report().counts.pass, 0);
    editLines(project, 'evals/results/r.jsonl', (rows) => rows.map((r) => ({ ...r, verdict: 'PASS' })));
    assert.deepEqual([report().verdict, report().counts.pass], ['UNPROVEN', 0]);
    assert.ok(report().gaps.some((g) => g.kind === 'trace-failed'));
    assert.equal(script('check-suite.mjs', ['--project', project]).json.verdict, 'UNPROVEN');
  });
}

const failedRoots = (d) => { d.traces.replay = d.traces.replay.map((e) => (e.event === 'end' ? { ...e, status: 'error' } : e)); };

test('the report counts no PASS on a failed root, for code, judge and human results', () => {
  const code = assess(suite(failedRoots));
  assert.equal(code.counts.pass, 0);
  const human = suite((d) => {
    failedRoots(d);
    d.plan.failureModes[1].evaluator = { type: 'human', check: 'read it' };
    d.results = d.results.map((r) => (r.failureMode === JUDGE ? { ...r, evaluator: 'human', judge: undefined } : r))
      .map((r) => JSON.parse(JSON.stringify(r)));
    d.labels = [label({})];
  });
  const report = assess(human);
  assert.equal(report.counts.pass, 0, JSON.stringify(report.gaps));
  assert.ok(report.gaps.some((g) => g.kind === 'trace-failed' && g.failureMode === JUDGE));
});

const ROOT_FAILURES = [
  ['a root with status ERROR', (root) => ({ ...root, status_code: 'ERROR' })],
  ['eval.status error under an OTel OK', (root) => ({ ...root, attributes: { ...root.attributes, 'eval.status': 'error' } })],
  ['eval.status timeout under an OTel UNSET', (root) => ({ ...root, status_code: 'UNSET',
    attributes: { ...root.attributes, 'eval.status': 'timeout' } })],
];
for (const [name, edit] of ROOT_FAILURES) {
  test(`an import of ${name} is a failed run`, async (t) => {
    const spans = await exportOf();
    const bad = rootSpan(spans, 'hard-case');
    bad.attributes = { ...bad.attributes, 'output.value': JSON.stringify({ sql: GOOD }) };
    const project = platformProject(t);
    importFile(project, { spans: spans.map((s) => (s === bad ? edit(s) : s)), annotations: [] });
    const report = verdictOf(project);
    assert.deepEqual([report.verdict, report.counts.pass], ['UNPROVEN', 2], JSON.stringify(report.gaps));
  });
}
