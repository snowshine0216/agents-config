// Repository-content checks: they read files the portable bundle does not ship, so they live outside tests/trust-loop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { implementEval, planEval, runEval } from '../../scripts/eval/suite.mjs';

const hashFile = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');

const buggyJoin = `export function joinCustomers(customers, orders) {
  return customers.map((customer) => ({
    name: customer.name,
    total: orders.filter((order) => order.name === customer.name).reduce((sum, order) => sum + order.amount, 0),
  }));
}
export function displayAnswer(rows) {
  return rows.filter((row) => row.total > 0).map((row) => row.name + ':' + row.total).join(',');
}
`;

const makeProject = () => {
  const dir = mkdtempSync(join(tmpdir(), 'eval-suite-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/join.mjs'), buggyJoin);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }));
  return dir;
};

test('plan mode returns cases and writes nothing', () => {
  const dir = makeProject();
  const before = readdirSync(dir).sort();
  const planned = planEval({ projectDir: dir, capability: 'sql-join' });
  assert.deepEqual(readdirSync(dir).sort(), before);
  assert.ok(planned.cases.length >= 2);
  assert.ok(planned.rubric);
  rmSync(dir, { recursive: true, force: true });
});

test('implement mode writes native checks, catches the name-join defect, and leaves product code unchanged', () => {
  const dir = makeProject();
  const product = join(dir, 'src/join.mjs');
  const before = hashFile(product);
  const written = implementEval({ projectDir: dir, capability: 'sql-join' });
  assert.equal(hashFile(product), before);
  assert.ok(written.files.length >= 1);
  const failed = runEval({ projectDir: dir });
  assert.equal(failed.ok, false);
  assert.match(failed.reason, /join|total|customer/i);
  rmSync(dir, { recursive: true, force: true });
});

test('the same checks pass a valid alternative join and fail when evidence is missing', () => {
  const dir = makeProject();
  implementEval({ projectDir: dir, capability: 'sql-join' });
  writeFileSync(join(dir, 'src/join.mjs'), `export function joinCustomers(customers, orders) {
  return customers.map((customer) => ({
    id: customer.id,
    name: customer.name,
    total: orders.filter((order) => order.customerId === customer.id).reduce((sum, order) => sum + order.amount, 0),
  }));
}
export function displayAnswer(rows) {
  return rows.map((row) => row.name + ':' + row.total).join(',');
}
`);
  const passed = runEval({ projectDir: dir });
  assert.equal(passed.ok, true);
  rmSync(join(dir, 'eval/result.json'), { force: true });
  const missing = runEval({ projectDir: dir, requireEvidence: true, skipRun: true });
  assert.equal(missing.ok, false);
  assert.equal(missing.verdict, 'UNPROVEN');
  rmSync(dir, { recursive: true, force: true });
});

test('implementEval refuses to run a model or edit files outside eval/', () => {
  const dir = makeProject();
  const result = implementEval({ projectDir: dir, capability: 'sql-join' });
  assert.equal(result.modelCalls, 0);
  assert.ok(result.files.every((file) => file.startsWith('eval/')));
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT'));
  const listed = spawnSync(process.execPath, ['--test', join(dir, 'eval/check.test.mjs')], { encoding: 'utf8', env });
  assert.notEqual(listed.status, 0);
  rmSync(dir, { recursive: true, force: true });
});
