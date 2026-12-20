import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = join(dirname(fileURLToPath(import.meta.url)), '../../scripts/trust-loop/node-check.mjs');
const ctx = { task: 't', runId: 'r1', commit: 'abc' };

const runCheck = (files, cls = 'unit') => {
  const dir = mkdtempSync(join(tmpdir(), 'node-check-'));
  const out = mkdtempSync(join(tmpdir(), 'node-check-out-'));
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name), body);
  const res = spawnSync(process.execPath, [CLI, cls, ...Object.keys(files)], {
    cwd: dir, encoding: 'utf8', env: { ...process.env, TRUST_LOOP_RESULT_DIR: out, TRUST_LOOP_CONTEXT: JSON.stringify(ctx), TRUST_LOOP_STAGE: 'full' },
  });
  const written = readdirSync(out);
  const env = written.length ? JSON.parse(readFileSync(join(out, written[0]), 'utf8')) : null;
  rmSync(dir, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true });
  return { res, env, written };
};

const PASS = "import test from 'node:test'; test('adds', () => {}); test('skips', { skip: true }, () => {});";
const FAIL = "import test from 'node:test'; test('breaks', () => { throw new Error('boom'); });";

test('node-check writes a bound check-v1 envelope with every named test', () => {
  const { res, env, written } = runCheck({ 'a.test.mjs': PASS });
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(written, ['full-unit.json']);
  assert.equal(env.schema, 'trust-loop/check-v1');
  assert.deepEqual([env.task, env.runId, env.commit, env.id, env.type, env.status], ['t', 'r1', 'abc', 'unit', 'unit', 'PASS']);
  assert.deepEqual(env.assertions.map((a) => [a.name, a.ok, a.skipped]), [['adds', true, false], ['skips', true, true]]);
});

test('node-check reports FAIL with the failing assertion and exits nonzero', () => {
  const { res, env } = runCheck({ 'a.test.mjs': PASS, 'b.test.mjs': FAIL });
  assert.notEqual(res.status, 0);
  assert.equal(env.status, 'FAIL');
  const broken = env.assertions.find((a) => a.name === 'breaks');
  assert.equal(broken.ok, false);
  assert.equal(broken.failure.kind, 'assertion');
  assert.match(broken.failure.message, /boom/);
});

test('node-check classifies import, syntax and hook errors as setup failures', () => {
  const cases = {
    'missing-import.test.mjs': "import './does-not-exist.mjs';\nimport test from 'node:test';\ntest('unreachable', () => {});\n",
    'syntax.test.mjs': 'const broken = (\n',
    'hook.test.mjs': "import test, { before } from 'node:test';\nbefore(() => { throw new Error('hook boom'); });\ntest('blocked', () => {});\n",
  };
  for (const [file, body] of Object.entries(cases)) {
    const { res, env } = runCheck({ [file]: body });
    assert.notEqual(res.status, 0, file);
    const failed = env.assertions.filter((a) => !a.ok);
    assert.ok(failed.length > 0, file);
    assert.ok(failed.every((a) => a.failure.kind === 'setup'), `${file}: ${JSON.stringify(failed)}`);
  }
});

test('node-check refuses an unknown class and an empty file list', () => {
  assert.notEqual(runCheck({ 'a.test.mjs': PASS }, 'nonsense').res.status, 0);
  const res = spawnSync(process.execPath, [CLI, 'unit'], { encoding: 'utf8' });
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /usage/);
});
