// Prove the shared eval route names and can execute the native disposable suite command.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { deriveWorkflowPlan } from '../../scripts/trust-loop/routing.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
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

test('the eval route command runs the native disposable suite', () => {
  const plan = deriveWorkflowPlan({ prompt: 'eval worksheet generation' });
  const command = (plan.commands ?? []).find((row) => row.includes('scripts/eval/suite.mjs'));
  assert.equal(typeof command, 'string');
  const dir = mkdtempSync(join(tmpdir(), 'eval-route-command-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/join.mjs'), validJoin);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }));
  const implement = spawnSync(process.execPath, [join(ROOT, 'scripts/eval/suite.mjs'), '--mode', 'implement', '--project', dir, '--capability', 'sql-join'], {
    encoding: 'utf8',
    env: env(),
  });
  assert.equal(implement.status, 0);
  const ran = spawnSync('sh', ['-c', command.replace('--project .', `--project ${dir}`)], {
    cwd: ROOT,
    encoding: 'utf8',
    env: env(),
  });
  const parsed = ran.stdout.trim() ? JSON.parse(ran.stdout) : null;
  assert.equal(ran.status, 0);
  assert.equal(parsed?.ok, true);
  rmSync(dir, { recursive: true, force: true });
});
