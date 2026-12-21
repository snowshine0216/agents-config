// Pilot controls: a skipped or empty deep-class test must never count as executed evidence.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DECODE_VARIANTS } from './fixtures/python-orders-app.mjs';
import { commitRepo, createPythonOrdersRepo, writeRepoFiles } from './fixtures/python-orders.mjs';
import { cli, runArgs, withSandbox } from './fixtures/pilot-harness.mjs';

const FUZZ = 'tests/test_fuzz.py';
const SKIPPED = (src) => src.replace('    def test_decode_fuzz', "    @unittest.skip('disabled')\n    def test_decode_fuzz");
const EMPTY = (src) => src.replace('class FuzzTests(unittest.TestCase):\n    def test_decode_fuzz', 'class FuzzTests:\n  class test_decode_fuzz(unittest.TestCase):\n    pass\n  def _unused');

const verdictAfter = (name, rewrite) => withSandbox(`py-pilot-${name}-`, ({ home, repo, out }) => {
  const { layout, base } = createPythonOrdersRepo(repo);
  writeRepoFiles(repo, { [layout.decodePath]: `${DECODE_VARIANTS.ok}# change\n`, [FUZZ]: rewrite(readFileSync(join(repo, FUZZ), 'utf8')) });
  commitRepo(repo, `${name} fuzz`);
  const args = runArgs(repo, base, 'P6', `${name}1`, out);
  cli(home, 'run', ...args);
  return cli(home, 'verify', ...args);
});

test('Python pilot control: a skip-decorated fuzz test is rejected by verify', () => {
  const verdict = verdictAfter('skip', SKIPPED);
  assert.notEqual(verdict.code, 0, 'skipped fuzz test must not prove the fuzz class');
});

test('Python pilot control: a zero-test fuzz selection is rejected by verify', () => {
  const verdict = verdictAfter('empty', EMPTY);
  assert.notEqual(verdict.code, 0, 'empty fuzz selection must not prove the fuzz class');
});

test('Python pilot control: the unmodified fuzz test still proves the class', () => {
  assert.equal(verdictAfter('clean', (src) => src).code, 0);
});
