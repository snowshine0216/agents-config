// Digest, malformed input and the read-only promise of inspect and check-plan.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { DIGEST, examplePlan, put, script, snapshot, tmp } from './eval-suite-helpers.mjs';

const check = (input, options) => script('check-plan.mjs', [], { input, ...options });
const reversed = (v) => (Array.isArray(v) ? v.map(reversed) : v && typeof v === 'object'
  ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reversed(x)])) : v);

test('the contracts example passes with the stated digest and a readable summary', () => {
  const r = check(JSON.stringify(examplePlan()));
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual([r.json.valid, r.json.problems, r.json.digest], [true, [], DIGEST()]);
  assert.match(r.json.summary, /SQL generator/);
  assert.match(r.json.summary, /Wrong join/);
  assert.deepEqual(r.json.blockedJudges, []);
});

test('a judge with too few labels is valid but blocked', () => {
  const plan = examplePlan();
  plan.failureModes[1].evaluator.humanLabels = { pass: 19, fail: 30 };
  const r = check(JSON.stringify(plan));
  assert.equal(r.code, 0);
  assert.deepEqual(r.json.blockedJudges, [{ failureMode: 'note-contradicts-sql', pass: 19, fail: 30 }]);
});

test('key order and whitespace keep the digest, a value or array order change does not', () => {
  const digest = (plan, space) => check(JSON.stringify(plan, null, space)).json.digest;
  assert.equal(digest(reversed(examplePlan()), 4), DIGEST());
  const changed = { ...examplePlan(), decision: 'Another decision' };
  assert.notEqual(digest(changed), DIGEST());
  const swapped = examplePlan();
  swapped.cases.reverse();
  assert.notEqual(digest(swapped), DIGEST());
});

test('all problems are listed, each with a path and a message', () => {
  const r = check(JSON.stringify({ ...examplePlan(), decision: 7, trials: null, extra: 1 }));
  assert.equal(r.code, 1);
  assert.deepEqual(r.json.problems.map((p) => p.path).sort(), ['decision', 'extra', 'trials']);
  assert.ok(r.json.problems.every((p) => p.message));
});

const deep = `{"schema":"eval-plan-v1","x":${'['.repeat(100000)}${']'.repeat(100000)}}`;
const proto = JSON.stringify(examplePlan()).replace('{', '{"__proto__":{"a":1},"constructor":2,"toString":3,');
const hostile = [['empty', '', 2], ['invalid JSON', '{nope', 2], ['null', 'null', 2], ['array', '[]', 2], ['number', '7', 2],
  ['unknown schema', '{"schema":"v9"}', 2], ['deep nesting', deep, 2], ['prototype keys', proto, 1],
  ['wrong types', '{"schema":"eval-plan-v1","capability":[],"failureModes":{},"cases":[null,3],"controls":"x"}', 1],
  ['null members', '{"schema":"eval-plan-v1","failureModes":[null,{"rubric":{"examples":[null]},"evaluator":null}],"cases":[{"failureModes":"a"}],"coverage":null}', 1]];

for (const [name, input, code] of hostile) {
  test(`malformed plan is reported without a stack trace: ${name}`, () => {
    const r = check(input);
    assert.equal(r.code, code, r.stdout + r.stderr);
    assert.ok(r.json.problems.length > 0);
    assert.doesNotMatch(r.stdout + r.stderr, /\n\s+at /);
  });
}

const project = (t) => {
  const dir = tmp(t);
  const outside = tmp(t);
  put(outside, 'secret.js', 'SECRET_OUTSIDE');
  put(dir, 'package.json', JSON.stringify({ scripts: { test: 'node --test', 'eval:sql': 'node x.mjs --key SECRET_SCRIPT' }, devDependencies: { vitest: '1' } }));
  put(dir, 'Makefile', 'eval:\n\techo SECRET_MAKE\n');
  put(dir, 'src/a.mjs', 'throw new Error("SECRET_SOURCE")');
  put(dir, '.env', 'API_KEY=SECRET_ENV');
  put(dir, 'logs/traces.jsonl', '{"secret":"SECRET_TRACE"}\n');
  put(dir, 'evals/run.mjs', '');
  symlinkSync(outside, join(dir, 'linked'));
  symlinkSync(join(outside, 'secret.js'), join(dir, 'alias.py'));
  return dir;
};

test('inspect reports facts without contents and leaves the project unchanged', (t) => {
  const dir = project(t);
  const before = snapshot(dir);
  const r = script('inspect.mjs', ['--project', dir]);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.deepEqual(snapshot(dir), before);
  assert.doesNotMatch(r.stdout, /SECRET|\.env|linked|alias|secret\.js/);
  assert.deepEqual(r.json.languages.map((l) => l.name), ['JavaScript']);
  assert.ok(r.json.testRunners.includes('vitest') && r.json.testRunners.includes('node:test'));
  assert.deepEqual(r.json.commands.eval, ['make eval', 'npm run eval:sql']);
  assert.deepEqual(r.json.commands.test, ['npm run test']);
  assert.ok(r.json.recordings.includes('logs/traces.jsonl') && r.json.evalFiles.includes('evals/run.mjs'));
  assert.equal(r.json.git.revision, null);
});

test('check-plan leaves the project unchanged', (t) => {
  const dir = project(t);
  const before = snapshot(dir);
  assert.equal(check(JSON.stringify(examplePlan()), { cwd: dir }).code, 0);
  assert.deepEqual(snapshot(dir), before);
});

test('inspect skips ignored and temporary folders and gives the real totals', (t) => {
  const dir = tmp(t);
  spawnSync('git', ['init', '-q', dir]);
  put(dir, '.gitignore', 'runs/\n*.log\n');
  put(dir, 'runs/1/trace.jsonl', '');
  put(dir, '.mutation-tmp/sandbox/src/a.ts', '');
  put(dir, 'coverage/report.js', '');
  put(dir, 'src/a.ts', '');
  put(dir, 'debug.log', '');
  Array.from({ length: 205 }, (_, i) => put(dir, `evals/recordings/${i}.jsonl`, ''));
  const r = script('inspect.mjs', ['--project', dir]);
  assert.deepEqual(r.json.languages, [{ name: 'TypeScript', files: 1 }]);
  assert.deepEqual([r.json.recordings.length, r.json.recordingsTotal], [200, 205]);
  assert.deepEqual([r.json.evalFiles.length, r.json.evalFilesTotal], [200, 205]);
  assert.deepEqual(r.json.skipped.sort(), ['.git', '.mutation-tmp', 'coverage', 'runs']);
  assert.equal(r.json.skippedTotal, 4);
});

test('inspect refuses bad input without a stack trace', (t) => {
  for (const args of [[], ['--project', join(tmp(t), 'none')], ['--nope']]) {
    const r = script('inspect.mjs', args);
    assert.equal(r.code, 2);
    assert.doesNotMatch(r.stderr, /\n\s+at /);
  }
});
