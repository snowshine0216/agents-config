// The generated suite runs on its own: empty HOME, Node's standard library only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { JOIN_CHECK, addRecordings, examplePlan, node, put, scaffolded, script, tmp } from './eval-suite-helpers.mjs';
import { read, walk } from './eval-skill-helpers.mjs';

const suiteRun = (t, project, file, args = []) => node(join(project, 'evals', file), args,
  { env: { PATH: process.env.PATH, HOME: tmp(t, 'home-') }, cwd: project });

test('the suite never refers to ~/.agents and imports only the standard library', (t) => {
  const files = walk(join(scaffolded(t), 'evals')).filter((p) => p.endsWith('.mjs'));
  assert.ok(files.length > 8);
  for (const file of files) {
    assert.doesNotMatch(read(file), /\.agents|skills\/eval/, file);
    for (const [, from] of read(file).matchAll(/from '([^']+)'/g)) assert.match(from, /^(node:|\.\.?\/)/, file);
  }
});

const results = (project) => readdirSync(join(project, 'evals/results')).flatMap((f) =>
  read(join(project, 'evals/results', f)).trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)));

test('a new suite replays to UNPROVEN, then decides code checks once filled in', (t) => {
  const project = scaffolded(t);
  addRecordings(project);
  assert.equal(suiteRun(t, project, 'run.mjs', ['--run', 'stub']).code, 0);
  assert.deepEqual(results(project).map((r) => r.verdict), ['UNPROVEN', 'UNPROVEN', 'UNPROVEN']);
  assert.equal(suiteRun(t, project, 'report.mjs', ['--run', 'stub']).code, 2);
  put(project, 'evals/evaluators/wrong-join.mjs', JOIN_CHECK.replace('output?.sql', '(output?.sql ?? output?.raw)').replace('!output.sql', '!(output.sql ?? output.raw)'));
  assert.equal(suiteRun(t, project, 'run.mjs', ['--run', 'real']).code, 0);
  const report = suiteRun(t, project, 'report.mjs', ['--run', 'real']);
  assert.deepEqual([report.code, report.json.counts.pass, report.json.counts.unproven], [2, 2, 1]);
  assert.match(report.stderr, /UNPROVEN/);
  assert.match(results(project).at(-1).reason + results(project).map((r) => r.reason).join(), /blocked: 0 PASS and 0 FAIL/);
});

const liveProject = (t, ceilings) => {
  const plan = { ...examplePlan(), ceilings: { ...examplePlan().ceilings, ...ceilings } };
  const digest = script('check-plan.mjs', [], { input: JSON.stringify(plan) }).json.digest;
  const project = scaffolded(t, plan, digest);
  put(project, 'evals/evaluators/wrong-join.mjs', JOIN_CHECK);
  put(project, 'evals/adapter.mjs', `import { appendFileSync } from 'node:fs';
export const versions = { code: 'c1', prompt: '1', model: 'fake', settings: 'none' };
export const run = async ({ testCase, call }) => ({ sql: await call({ worstCost: { amount: 1, currency: 'USD' }, send: async () => {
  appendFileSync('calls.log', testCase.id + '\\n');
  return { value: 'SELECT 1', usage: { inputTokens: 1, outputTokens: 1, cost: { amount: 1, currency: 'USD' } } };
} }) });
`);
  return project;
};

test('live mode at zero budget never calls the client and writes no result', (t) => {
  const project = liveProject(t, {});
  const r = suiteRun(t, project, 'run.mjs', ['--live', '--run', 'z']);
  assert.deepEqual([r.code, r.json.stopped, r.json.written], [2, 'spend', 0]);
  assert.equal(existsSync(join(project, 'calls.log')), false);
});

test('live mode stops at a ceiling and the report is UNPROVEN', (t) => {
  const project = liveProject(t, { spend: { amount: 5, currency: 'USD' }, calls: 1 });
  const r = suiteRun(t, project, 'run.mjs', ['--live', '--run', 'one']);
  assert.deepEqual([r.code, r.json.stopped, r.json.written], [2, 'calls', 2]);
  assert.equal(read(join(project, 'calls.log')), 'revenue-by-customer\n');
  assert.equal(suiteRun(t, project, 'report.mjs', ['--run', 'one']).json.verdict, 'UNPROVEN');
});

test('a full live run writes complete traces and results', (t) => {
  const project = liveProject(t, { spend: { amount: 5, currency: 'USD' }, calls: 5 });
  assert.equal(suiteRun(t, project, 'run.mjs', ['--live', '--run', 'all']).code, 0);
  const report = suiteRun(t, project, 'report.mjs', ['--run', 'all']);
  assert.deepEqual(report.json.gaps.map((g) => g.kind), ['unproven']);
  assert.deepEqual(results(project)[0].usage.cost, { amount: 1, currency: 'USD' });
  assert.equal(suiteRun(t, project, 'run.mjs', ['--live', '--run', 'all']).code, 2, 'a run id is never reused');
});

test('replay never loads the adapter', (t) => {
  const project = scaffolded(t);
  addRecordings(project);
  put(project, 'evals/adapter.mjs', `throw new Error('loaded');`);
  assert.equal(suiteRun(t, project, 'run.mjs').code, 0);
});

test('a trace ID is never built from names that can collide', (t) => {
  const project = liveProject(t, { spend: { amount: 50, currency: 'USD' }, calls: 50 });
  for (const run of ['a', 'a-revenue']) assert.equal(suiteRun(t, project, 'run.mjs', ['--live', '--run', run]).code, 0);
  const ids = results(project).map((r) => `${r.run} ${r.case} ${r.trace}`);
  const traces = new Set(results(project).map((r) => r.trace));
  assert.equal(traces.size, new Set(ids).size);
  assert.ok([...traces].every((id) => !id.includes('revenue')), [...traces].join());
});

test('unreadable suite input gives UNPROVEN, not a stack trace', (t) => {
  for (const [path, text] of [['evals/cases.jsonl', '{bad\n'], ['evals/plan.json', 'null'], ['evals/labels.jsonl', '[1]\n'], ['evals/recordings/a.jsonl', '{}\n']]) {
    const project = scaffolded(t);
    put(project, path, text);
    for (const file of ['run.mjs', 'report.mjs']) {
      const r = suiteRun(t, project, file);
      assert.equal(r.code, 2, `${file} ${path}: ${r.stdout}${r.stderr}`);
      assert.doesNotMatch(r.stderr, /\n\s+at /);
    }
  }
});
