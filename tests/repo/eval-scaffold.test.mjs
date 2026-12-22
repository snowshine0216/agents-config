// scaffold.mjs creates new files only and leaves the project unchanged when it refuses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, linkSync, mkdirSync, symlinkSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { DIGEST, SCRIPTS, example, examplePlan, put, scaffold, scaffolded, snapshot, tmp } from './eval-suite-helpers.mjs';
import { read } from './eval-skill-helpers.mjs';

const { writeNew } = await import(join(SCRIPTS, 'lib/safe-write.mjs'));

test('an approved plan creates the suite', (t) => {
  const dir = scaffolded(t);
  for (const path of ['plan.json', 'cases.jsonl', 'rubrics/wrong-join.md', 'controls/wrong-join.jsonl', 'run.mjs', 'report.mjs',
    'adapter.mjs', 'evaluators/wrong-join.mjs', 'evaluators/note-contradicts-sql.mjs', '.gitignore']) assert.ok(existsSync(join(dir, 'evals', path)), path);
  assert.equal(read(join(dir, 'evals/.gitignore')), 'traces/\nresults/\n');
  const approved = JSON.parse(read(join(dir, 'evals/approved.json')));
  assert.deepEqual(approved, { schema: 'eval-approved-v1', digest: DIGEST(), date: new Date().toISOString().slice(0, 10) });
  assert.deepEqual(JSON.parse(read(join(dir, 'evals/plan.json'))), examplePlan());
  const today = new Date().toISOString().slice(0, 10);
  assert.equal(read(join(dir, 'evals/rubrics/wrong-join.md')), example('rubric').replace('2026-12-22', today));
});

const refused = (t, arrange, { plan = examplePlan(), digest = DIGEST(), message }) => {
  const dir = tmp(t);
  const outside = tmp(t);
  arrange(dir, outside);
  const before = [snapshot(dir), snapshot(outside)];
  const r = scaffold(dir, plan, digest);
  assert.equal(r.code, 1, r.stdout + r.stderr);
  assert.match(JSON.stringify(r.json.refused), message);
  assert.deepEqual([snapshot(dir), snapshot(outside)], before);
};

test('refuses a plan that changed after approval', (t) => refused(t, () => {}, { plan: { ...examplePlan(), trials: 2 }, message: /digest/ }));
test('refuses an invalid plan', (t) => refused(t, () => {}, { plan: { ...examplePlan(), decision: '' }, message: /decision/ }));
test('refuses to overwrite a file', (t) => refused(t, (dir) => put(dir, 'evals/run.mjs', 'mine'), { message: /exists/ }));
test('refuses a symlinked evals folder', (t) => refused(t, (dir, out) => symlinkSync(out, join(dir, 'evals')), { message: /symbolic link/ }));
test('refuses a symlinked folder inside evals', (t) => refused(t, (dir, out) => {
  mkdirSync(join(dir, 'evals'));
  symlinkSync(out, join(dir, 'evals/recordings'));
}, { message: /symbolic link/ }));
test('refuses a symlinked file', (t) => refused(t, (dir, out) => {
  mkdirSync(join(dir, 'evals'));
  symlinkSync(join(out, 'target.mjs'), join(dir, 'evals/run.mjs'));
}, { message: /symbolic link/ }));
test('refuses a hard link', (t) => refused(t, (dir, out) => {
  put(out, 'other.jsonl', 'x');
  mkdirSync(join(dir, 'evals'));
  linkSync(join(out, 'other.jsonl'), join(dir, 'evals/labels.jsonl'));
}, { message: /hard link/ }));
test('refuses when evals is a file', (t) => refused(t, (dir) => put(dir, 'evals', 'x'), { message: /not a folder/ }));

test('a write that fails partway removes only what this run created', (t) => {
  const dir = tmp(t);
  put(dir, 'evals/notes.md', 'keep');
  const before = snapshot(dir).map((row) => row.split('|')[0]);
  const files = ['evals/a.txt', 'evals/new/b.txt', 'evals/new/c.txt'].map((path) => ({ path, content: 'x' }));
  const failing = (fd, content) => {
    if (existsSync(join(dir, 'evals/new/c.txt'))) throw new Error('disk full');
    writeSync(fd, content);
  };
  const result = writeNew(dir, files, failing);
  assert.match(JSON.stringify(result.refused), /disk full/);
  assert.deepEqual(snapshot(dir).map((row) => row.split('|')[0]), before);
});

test('refuses a path that leaves the project', (t) => {
  const dir = tmp(t);
  const result = writeNew(dir, [{ path: '../escape.txt', content: 'x' }]);
  assert.match(JSON.stringify(result.refused), /outside the project/);
  assert.equal(existsSync(join(dir, '../escape.txt')), false);
});

test('bad input gives exit 2 and writes nothing', (t) => {
  const dir = tmp(t);
  const r = scaffold(dir, null, DIGEST());
  assert.equal(r.code, 2);
  assert.deepEqual(snapshot(dir), []);
});
