// Hostile or damaged suite files: no stack trace, no silent pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { writeSync } from 'node:fs';
import { LIB, SCRIPTS, addRecordings, example, exampleLines, jsonl, node, put, scaffolded, snapshot, tmp, script, examplePlan } from './eval-suite-helpers.mjs';

const { readRubric } = await import(join(LIB, 'rubric.mjs'));
const { writeNew } = await import(join(SCRIPTS, 'lib/safe-write.mjs'));
const rubric = (edit = (t) => t) => readRubric(edit(example('rubric')), 'wrong-join', 'code');

test('the contract rubric is complete, also with Windows line ends', () => {
  assert.deepEqual(rubric(), { version: '0.1', problems: [] });
  assert.deepEqual(rubric((t) => t.replace(/\n/g, '\r\n')), { version: '0.1', problems: [] });
});

const DAMAGE = [
  ['a repeated section', (t) => `${t}\n## PASS\n\nanything\n`, /sections/],
  ['a row with another label', (t) => t.replace('\n\n## Ignore', '\n| MAYBE | no | a | b |\n\n## Ignore'), /Examples/],
  ['a Version bullet only inside a section', (t) => t.replace('- Version: 0.1\n', '').replace('## Ignore\n', '## Ignore\n\n- Version: 0.1\n'), /Version/],
  ['an empty Definition', (t) => t.replace('The query returns the reference rows on the fixture data', ''), /Definition/],
];
for (const [name, edit, problem] of DAMAGE) {
  test(`a rubric with ${name} is incomplete`, () => assert.match(rubric(edit).problems.join('; '), problem));
}

test('hostile result lines do not crash the report or hide a counted FAIL', (t) => {
  const project = scaffolded(t);
  addRecordings(project);
  const [first] = exampleLines('results');
  const deep = `${'['.repeat(20000)}${']'.repeat(20000)}`;
  const odd = { toString: 1, valueOf: 1 };
  put(project, 'evals/results/r1.jsonl', jsonl([{ ...first, verdict: 'FAIL' }, { ...first, case: odd, verdict: odd, failureMode: odd, trial: odd }])
    + `{"case":"x","trial":${deep}}\n`);
  const r = node(join(project, 'evals/report.mjs'), ['--run', 'r1']);
  assert.deepEqual([r.code, r.json?.verdict], [1, 'FAIL'], r.stdout.slice(0, 500) + r.stderr.slice(0, 500));
});

test('run and report refuse a plan whose ceilings are not numbers', (t) => {
  const project = scaffolded(t);
  put(project, 'evals/plan.json', JSON.stringify({ ...examplePlan(), ceilings: { ...examplePlan().ceilings, spend: { amount: 'lots', currency: 'USD' } } }));
  for (const file of ['run.mjs', 'report.mjs']) assert.match(node(join(project, 'evals', file)).stdout, /not a usable/);
});

test('folders made before a failure are removed', (t) => {
  const dir = tmp(t);
  const long = 'x'.repeat(300);
  const result = writeNew(dir, [{ path: `evals/a/${long}/f`, content: 'x' }], writeSync);
  assert.match(JSON.stringify(result.refused), /write failed/);
  assert.deepEqual(snapshot(dir), []);
});

test('inspect ignores a package.json with unexpected types', (t) => {
  const dir = tmp(t);
  put(dir, 'package.json', '{"scripts":"eval","devDependencies":null,"dependencies":7}');
  const r = script('inspect.mjs', ['--project', dir]);
  assert.deepEqual([r.code, r.json.commands], [0, { eval: [], test: [] }]);
});

test('check-suite rejects an evaluator that writes into the project', (t) => {
  const project = scaffolded(t);
  addRecordings(project);
  put(project, 'evals/evaluators/wrong-join.mjs', `import { writeFileSync } from 'node:fs';
export const evaluate = () => { writeFileSync('left-behind.txt', 'x'); return { verdict: 'PASS', reason: 'x' }; };
`);
  const r = script('check-suite.mjs', ['--project', project]);
  assert.equal(r.json.checks.find((c) => c.name === 'project unchanged').status, 'failed');
});
