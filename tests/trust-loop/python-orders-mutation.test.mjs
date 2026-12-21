// Pilot controls: a mutant is killed only when the intended test fails against a clean baseline.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_LAYOUT } from './fixtures/python-orders-app.mjs';
import { createPythonOrdersRepo, writeRepoFiles } from './fixtures/python-orders.mjs';
import { withSandbox } from './fixtures/pilot-harness.mjs';

const DEDUP = 'tests.test_submit.SubmitTests.test_dedup_on_lost_ack';
const OVERLONG = 'tests.test_submit.DecodeTests.test_rejects_overlong_key';

const mutantResult = (repo, rel, marker, testId) => {
  const code = `import json, sys; sys.path.insert(0, 'scripts'); import mutate; print(json.dumps(mutate.run_mutant(${JSON.stringify(rel)}, ${JSON.stringify(marker)}, ${JSON.stringify(testId)}, 'b', 'v', 'a')))`;
  const res = spawnSync('python3', ['-c', code], { cwd: repo, encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  return JSON.parse(res.stdout);
};

const withRepo = (name, fn) => withSandbox(`py-pilot-mut-${name}-`, ({ repo }) => { createPythonOrdersRepo(repo); return fn(repo); });

test('mutation: a guard removal that fails the intended test is a kill', () => withRepo('kill', (repo) => {
  const res = mutantResult(repo, DEFAULT_LAYOUT.submitPath, '# guard:dedup', DEDUP);
  assert.equal(res.killed, true);
  assert.deepEqual(res.killedBy, ['a']);
}));

test('mutation: a mutant that fails a different test than the intended one is not a kill', () => withRepo('other', (repo) => {
  const res = mutantResult(repo, DEFAULT_LAYOUT.decodePath, '# guard:max-key', DEDUP);
  assert.equal(res.killed, false);
}));

test('mutation: an already-failing baseline never credits a kill', () => withRepo('baseline', (repo) => {
  const path = join(repo, 'tests/test_submit.py');
  writeRepoFiles(repo, { 'tests/test_submit.py': readFileSync(path, 'utf8').replace("['dup-1'])", "['dup-1', 'unrelated'])") });
  const res = mutantResult(repo, DEFAULT_LAYOUT.submitPath, '# guard:dedup', DEDUP);
  assert.equal(res.killed, false, 'unrelated baseline assertion failure must not count as a kill');
  assert.deepEqual(res.killedBy, []);
}));

test('mutation: the exact intended test id fails on its own guard', () => withRepo('exact', (repo) => {
  const res = mutantResult(repo, DEFAULT_LAYOUT.decodePath, '# guard:max-key', OVERLONG);
  assert.equal(res.killed, true);
}));
