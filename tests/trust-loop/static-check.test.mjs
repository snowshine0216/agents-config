import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLI = join(dirname(fileURLToPath(import.meta.url)), '../../scripts/trust-loop/static-check.mjs');
const ADAPTER = { schema: 'trust-loop/adapter-v1', capabilities: [{ id: 'core', paths: ['lib/**'] }] };

const runStatic = (files) => {
  const dir = mkdtempSync(join(tmpdir(), 'static-check-'));
  const out = mkdtempSync(join(tmpdir(), 'static-check-out-'));
  for (const [name, body] of Object.entries(files)) { mkdirSync(dirname(join(dir, name)), { recursive: true }); writeFileSync(join(dir, name), body); }
  const res = spawnSync(process.execPath, [CLI, 'lib', '.trust-loop'], { cwd: dir, encoding: 'utf8', env: { ...process.env, TRUST_LOOP_RESULT_DIR: out, TRUST_LOOP_CONTEXT: JSON.stringify({ task: 't', runId: 'r', commit: 'c' }) } });
  const env = JSON.parse(readFileSync(join(out, readdirSync(out)[0]), 'utf8'));
  rmSync(dir, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true });
  return { res, env };
};

test('static-check passes parseable modules, JSON and a valid adapter', () => {
  const { res, env } = runStatic({ 'lib/a.mjs': 'export const a = 1;\n', 'lib/b.json': '{"x":1}', '.trust-loop/adapter.json': JSON.stringify(ADAPTER) });
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.deepEqual([env.type, env.status], ['static', 'PASS']);
  assert.deepEqual(env.assertions.map((a) => a.name).sort(), ['adapter valid: .trust-loop/adapter.json', 'json parses: .trust-loop/adapter.json', 'json parses: lib/b.json', 'syntax: lib/a.mjs']);
});

test('static-check fails a syntax error, bad JSON and an invalid adapter', () => {
  const { res, env } = runStatic({ 'lib/a.mjs': 'export const = ;\n', 'lib/b.json': '{x', '.trust-loop/adapter.json': '{"schema":"other"}' });
  assert.notEqual(res.status, 0);
  assert.equal(env.status, 'FAIL');
  assert.deepEqual(env.assertions.filter((a) => !a.ok).map((a) => a.name).sort(), ['adapter valid: .trust-loop/adapter.json', 'json parses: lib/b.json', 'syntax: lib/a.mjs']);
});
