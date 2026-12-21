import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = join(dirname(fileURLToPath(import.meta.url)), '../../scripts/trust-loop/exit-check.mjs');
const ctx = { task: 't', runId: 'r1', commit: 'abc' };

const runCheck = (args) => {
  const out = mkdtempSync(join(tmpdir(), 'exit-check-out-'));
  const res = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8', env: { ...process.env, TRUST_LOOP_RESULT_DIR: out, TRUST_LOOP_CONTEXT: JSON.stringify(ctx), TRUST_LOOP_STAGE: 'full' },
  });
  const written = readdirSync(out);
  const env = written.length ? JSON.parse(readFileSync(join(out, written[0]), 'utf8')) : null;
  rmSync(out, { recursive: true, force: true });
  return { res, env, written };
};

test('a command that exits 0 gives one passing named assertion and a PASS envelope', () => {
  const { res, env, written } = runCheck(['static', 'typecheck passes', '--', process.execPath, '-e', 'process.exit(0)']);
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual(written, ['full-static.json']);
  assert.deepEqual({ schema: env.schema, id: env.id, type: env.type, status: env.status, task: env.task },
    { schema: 'trust-loop/check-v1', id: 'static', type: 'static', status: 'PASS', task: 't' });
  assert.deepEqual(env.assertions, [{ name: 'typecheck passes', file: null, ok: true, skipped: false }]);
});

test('a non-zero exit fails the assertion and the check, keeping the exit code', () => {
  const { res, env } = runCheck(['static', 'typecheck passes', '--', process.execPath, '-e', 'process.exit(4)']);
  assert.equal(res.status, 4);
  assert.equal(env.status, 'FAIL');
  assert.deepEqual(env.assertions[0].failure, { kind: 'assertion', message: 'command exited 4' });
});

test('a command that cannot start is a setup failure', () => {
  const { res, env } = runCheck(['static', 'lint passes', '--', '/nonexistent/tool']);
  assert.equal(res.status, 1);
  assert.equal(env.status, 'FAIL');
  assert.equal(env.assertions[0].failure.kind, 'setup');
});

test('no shell: arguments reach the command literally', () => {
  const { res, env } = runCheck(['unit', 'literal', '--', process.execPath, '-e', 'process.exit(process.argv[1] === "$HOME;x" ? 0 : 5)', '$HOME;x']);
  assert.equal(res.status, 0, res.stderr);
  assert.equal(env.status, 'PASS');
});

test('usage errors exit 2 and write nothing', () => {
  for (const args of [['nonsense', 'n', '--', 'true'], ['static', '--', 'true'], ['static', 'n', 'true'], ['static', 'n', '--']]) {
    const { res, written } = runCheck(args);
    assert.equal(res.status, 2, args.join(' '));
    assert.deepEqual(written, []);
  }
});
