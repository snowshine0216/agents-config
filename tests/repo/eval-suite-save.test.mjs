// Run mode is read-only by default: results go to stdout, and eval/result.json needs an explicit --save.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, rmSync, symlinkSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const SUITE = join(dirname(fileURLToPath(import.meta.url)), '../../scripts/eval/suite.mjs');
const env = () => Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT'));
const joinSource = `export const joinCustomers = (customers, orders) => customers.map((c) => ({ id: c.id, name: c.name,
  total: orders.filter((o) => o.customerId === c.id).reduce((sum, o) => sum + o.amount, 0) }));
export const displayAnswer = (rows) => rows.map((row) => row.name + ':' + row.total).join(',');
`;

const suite = (mode, dir, extra = []) => {
  const ran = spawnSync(process.execPath, [SUITE, '--mode', mode, '--project', dir, ...extra], { encoding: 'utf8', env: env() });
  return { status: ran.status, parsed: ran.stdout.trim() ? JSON.parse(ran.stdout) : null };
};

const project = () => {
  const dir = mkdtempSync(join(tmpdir(), 'eval-suite-save-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/join.mjs'), joinSource);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }));
  suite('implement', dir);
  return dir;
};

test('a default run prints the result and leaves no eval/result.json', () => {
  const dir = project();
  const ran = suite('run', dir);
  assert.equal(ran.parsed.ok, true);
  assert.equal(existsSync(join(dir, 'eval/result.json')), false);
  rmSync(dir, { recursive: true, force: true });
});

test('--save persists the result and replay reads it', () => {
  const dir = project();
  assert.equal(suite('run', dir, ['--save']).parsed.ok, true);
  assert.equal(JSON.parse(readFileSync(join(dir, 'eval/result.json'), 'utf8')).verdict, 'PASS');
  const replay = suite('run', dir, ['--skip-run', '--require-evidence']);
  assert.equal(replay.parsed.ok, true);
  rmSync(dir, { recursive: true, force: true });
});

test('--save refuses to write through a linked result path', () => {
  const dir = project();
  const target = join(dir, 'src/join.mjs');
  symlinkSync(target, join(dir, 'eval/result.json'));
  const ran = suite('run', dir, ['--save']);
  assert.equal(ran.parsed.verdict, 'UNPROVEN');
  assert.equal(readFileSync(target, 'utf8'), joinSource);
  rmSync(dir, { recursive: true, force: true });
});

test('the router never emits --save', async () => {
  const { deriveWorkflowPlan } = await import('../../scripts/trust-loop/routing.mjs');
  const plan = deriveWorkflowPlan({ prompt: 'Run eval for SQL' });
  assert.equal(plan.commands.some((command) => command.includes('--save')), false);
});
