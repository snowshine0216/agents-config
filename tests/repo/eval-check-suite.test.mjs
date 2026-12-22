// check-suite.mjs proves the suite can fail, and rejects suites that cannot.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { JOIN_CHECK, addRecordings, examplePlan, put, scaffolded, script, snapshot } from './eval-suite-helpers.mjs';
import { read } from './eval-skill-helpers.mjs';

const codeOnly = () => {
  const plan = examplePlan();
  const first = plan.failureModes[0].id;
  return { ...plan, failureModes: [plan.failureModes[0]], controls: plan.controls.filter((c) => c.failureMode === first),
    cases: plan.cases.map((c) => ({ ...c, failureModes: [first] })) };
};
const ready = (t, plan = codeOnly()) => {
  const digest = script('check-plan.mjs', [], { input: JSON.stringify(plan) }).json.digest;
  const project = scaffolded(t, plan, digest);
  addRecordings(project);
  put(project, 'evals/evaluators/wrong-join.mjs', JOIN_CHECK);
  return project;
};
const suite = (project) => {
  const before = snapshot(project);
  const r = script('check-suite.mjs', ['--project', project]);
  assert.deepEqual(snapshot(project), before, 'check-suite changed the project');
  assert.ok(r.json, r.stdout + r.stderr);
  return r;
};
const failed = (r) => r.json.checks.filter((c) => c.status === 'failed').map((c) => `${c.name}: ${c.detail}`).join('\n');

test('a sound code-only suite passes', (t) => {
  const r = suite(ready(t));
  assert.deepEqual([r.code, r.json.verdict], [0, 'PASS'], r.stdout);
});

test('human and judge evaluators are not run offline, so the result is UNPROVEN', (t) => {
  const r = suite(ready(t, examplePlan()));
  assert.deepEqual([r.code, r.json.verdict], [2, 'UNPROVEN'], r.stdout);
  const skipped = r.json.checks.filter((c) => c.status === 'not-run-offline');
  assert.equal(skipped.length, 1);
  assert.match(skipped[0].detail, /judge/);
  assert.ok(r.json.checks.some((c) => c.name.startsWith('report') && c.status === 'proven'));
});

const BROKEN = [
  ['an evaluator that always passes', 'evals/evaluators/wrong-join.mjs', `export const evaluate = () => ({ verdict: 'PASS', reason: 'x' });`, /join-on-order-id/],
  ['an evaluator that always fails', 'evals/evaluators/wrong-join.mjs', `export const evaluate = () => ({ verdict: 'FAIL', reason: 'x' });`, /join-by-subquery/],
  ['an evaluator that throws', 'evals/evaluators/wrong-join.mjs', `export const evaluate = () => { throw new Error('x'); };`, /join-on-order-id/],
  ['a report that always says PASS', 'evals/report.mjs', `console.log(JSON.stringify({ verdict: 'PASS' }));`, /removed/],
  ['a report that crashes', 'evals/report.mjs', `process.exit(1);`, /report/],
  ['a report that ignores edits after approval', 'evals/lib/drift.mjs',
    'export const planDrift = () => [];\nexport const caseDrift = () => [];\nexport const rubricDrift = () => [];\n', /removed approved case/],
  ['an incomplete rubric', 'evals/rubrics/wrong-join.md', '# Rubric: wrong-join\n', /rubric/],
  ['an incomplete trace', 'evals/recordings/base.jsonl', null, /trace/],
];

for (const [name, path, text, detail] of BROKEN) {
  test(`rejects ${name}`, (t) => {
    const project = ready(t);
    put(project, path, text ?? read(join(project, path)).split('\n').slice(0, -2).join('\n') + '\n');
    const r = suite(project);
    assert.deepEqual([r.code, r.json.verdict], [1, 'FAIL'], r.stdout);
    assert.match(failed(r), detail);
  });
}

test('a stub evaluator or a missing recording is UNPROVEN', (t) => {
  const project = ready(t);
  rmSync(join(project, 'evals/recordings'), { recursive: true });
  assert.equal(suite(project).json.verdict, 'UNPROVEN');
  const stub = scaffolded(t);
  addRecordings(stub);
  assert.equal(suite(stub).json.verdict, 'UNPROVEN');
});

test('a project without a suite or with unreadable data is exit 2', (t) => {
  const project = ready(t);
  put(project, 'evals/plan.json', '{bad');
  assert.equal(suite(project).code, 2);
  rmSync(join(project, 'evals'), { recursive: true });
  assert.equal(suite(project).code, 2);
});

test('a recording whose output was cut is UNPROVEN, not proven', (t) => {
  const project = ready(t);
  const path = 'evals/recordings/base.jsonl';
  put(project, path, read(join(project, path)).replace('"output": {"sql"', '"dropped": 1, "output": {"sql"'));
  const r = suite(project);
  assert.equal(r.json.verdict, 'UNPROVEN', r.stdout);
  assert.match(JSON.stringify(r.json.checks), /cut or has fields left out/);
});
