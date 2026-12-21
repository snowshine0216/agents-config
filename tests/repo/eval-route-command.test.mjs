// Prove the shared eval route names and can execute the native disposable suite command.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { deriveWorkflowPlan } from '../../scripts/trust-loop/routing.mjs';

const env = () => Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT'));

const validJoin = `export function joinCustomers(customers, orders) {
  return customers.map((customer) => ({
    id: customer.id,
    name: customer.name,
    total: orders.filter((order) => order.customerId === customer.id).reduce((sum, order) => sum + order.amount, 0),
  }));
}
export function displayAnswer(rows) {
  return rows.map((row) => row.name + ':' + row.total).join(',');
}
`;

const commandOf = (prompt) => {
  const plan = deriveWorkflowPlan({ prompt });
  return (plan.commands ?? []).find((row) => row.includes('scripts/eval/suite.mjs')) ?? null;
};

test('the eval route command runs unchanged against the disposable project', () => {
  const implement = commandOf('Implement an eval for my SQL generator. Catch wrong joins.');
  const run = commandOf('eval worksheet generation');
  assert.equal(typeof implement, 'string');
  assert.equal(typeof run, 'string');
  const dir = mkdtempSync(join(tmpdir(), 'eval-route-command-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/join.mjs'), validJoin);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }));
  const wrote = spawnSync('sh', ['-c', implement], { cwd: dir, encoding: 'utf8', env: env() });
  assert.equal(wrote.status, 0, wrote.stderr);
  const ran = spawnSync('sh', ['-c', run], { cwd: dir, encoding: 'utf8', env: env() });
  const parsed = ran.stdout.trim() ? JSON.parse(ran.stdout) : null;
  assert.equal(ran.status, 0, ran.stderr);
  assert.equal(parsed?.ok, true);
  rmSync(dir, { recursive: true, force: true });
});
