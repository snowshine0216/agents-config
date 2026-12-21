// Repository-content checks: they read files the portable bundle does not ship, so they live outside tests/trust-loop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const SUITE = join(ROOT, 'scripts/eval/suite.mjs');
const hashFile = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const env = () => Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT'));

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

const weakJoin = `export function joinCustomers() {
  return [
    { id: 'c1', name: 'Ada', total: 5 },
    { id: 'c1', name: 'Ada', total: 7 },
    { id: 'c3', name: 'Lin', total: 0.99 },
  ];
}
export function displayAnswer(rows) {
  return rows.map((row) => row.name + ':' + row.total).join(',');
}
`;

const makeProject = (source = buggyJoin) => {
  const dir = mkdtempSync(join(tmpdir(), 'eval-suite-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/join.mjs'), source);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }));
  return dir;
};

const runSuite = (mode, projectDir, extra = []) => {
  const ran = spawnSync(process.execPath, [SUITE, '--mode', mode, '--project', projectDir, '--capability', 'sql-join', ...extra], {
    encoding: 'utf8',
    env: env(),
  });
  const parsed = ran.stdout.trim() ? JSON.parse(ran.stdout) : null;
  return { status: ran.status, parsed, stderr: ran.stderr };
};

test('plan mode returns cases and writes nothing', () => {
  const dir = makeProject();
  const before = readdirSync(dir).sort();
  const planned = runSuite('plan', dir);
  assert.equal(planned.status, 0);
  assert.deepEqual(readdirSync(dir).sort(), before);
  assert.ok(planned.parsed.cases.length >= 2);
  assert.ok(planned.parsed.rubric);
  rmSync(dir, { recursive: true, force: true });
});

test('implement mode writes native checks, catches the name-join defect, and leaves product code unchanged', () => {
  const dir = makeProject();
  const product = join(dir, 'src/join.mjs');
  const before = hashFile(product);
  const written = runSuite('implement', dir);
  assert.equal(written.status, 0);
  assert.equal(hashFile(product), before);
  assert.ok(written.parsed.files.length >= 1);
  const failed = runSuite('run', dir);
  assert.equal(failed.parsed.ok, false);
  assert.match(String(failed.parsed.reason), /join|total|customer|c1|c2|Lin/i);
  rmSync(dir, { recursive: true, force: true });
});

test('the same checks pass a valid alternative join and fail when evidence is missing', () => {
  const dir = makeProject();
  runSuite('implement', dir);
  writeFileSync(join(dir, 'src/join.mjs'), validJoin);
  const passed = runSuite('run', dir);
  assert.equal(passed.parsed.ok, true);
  assert.ok(passed.parsed.cases.length >= 2);
  rmSync(join(dir, 'eval/result.json'), { force: true });
  const missing = runSuite('run', dir, ['--require-evidence', '--skip-run']);
  assert.equal(missing.parsed.ok, false);
  assert.equal(missing.parsed.verdict, 'UNPROVEN');
  rmSync(dir, { recursive: true, force: true });
});

test('duplicate ids, a missing customer, and a near-zero display cannot pass', () => {
  const dir = makeProject(weakJoin);
  runSuite('implement', dir);
  const failed = runSuite('run', dir);
  assert.equal(failed.parsed.ok, false);
  rmSync(dir, { recursive: true, force: true });
});

test('skipped cases, a failed cleanup, and loosely typed saved evidence cannot pass', () => {
  const skipped = makeProject(validJoin);
  runSuite('implement', skipped);
  writeFileSync(join(skipped, 'eval/check.test.mjs'), `import test from 'node:test';
test('join.same-name keeps separate totals', { skip: true }, () => {});
test('join.zero-purchase keeps the customer', { skip: true }, () => {});
`);
  assert.equal(runSuite('run', skipped).parsed.ok, false);

  const cleanup = makeProject(validJoin);
  runSuite('implement', cleanup);
  writeFileSync(join(cleanup, 'eval/check.test.mjs'), `import test from 'node:test';
import assert from 'node:assert/strict';
test('join.same-name keeps separate totals', () => { assert.equal(1, 1); });
test('join.zero-purchase keeps the customer', () => { assert.equal(1, 1); });
test.after(() => { throw new Error('cleanup failed'); });
`);
  assert.equal(runSuite('run', cleanup).parsed.ok, false);

  const saved = makeProject(validJoin);
  runSuite('implement', saved);
  writeFileSync(join(saved, 'eval/result.json'), JSON.stringify({
    ok: false,
    verdict: 'FAIL',
    cases: [
      { id: 'join.same-name', ok: 'false', missing: false },
      { id: 'join.zero-purchase', ok: 'false', missing: false },
    ],
  }));
  const typed = runSuite('run', saved, ['--require-evidence', '--skip-run']);
  assert.equal(typed.parsed.ok, false);
  rmSync(skipped, { recursive: true, force: true });
  rmSync(cleanup, { recursive: true, force: true });
  rmSync(saved, { recursive: true, force: true });
});

test('exit status and unchecked saved JSON are not enough for a pass', () => {
  const dir = makeProject(validJoin);
  runSuite('implement', dir);
  writeFileSync(join(dir, 'eval/check.test.mjs'), 'import test from "node:test";\n');
  const empty = runSuite('run', dir);
  assert.equal(empty.parsed.ok, false);
  writeFileSync(join(dir, 'eval/result.json'), JSON.stringify({ ok: true, verdict: 'PASS', reason: 'forged' }));
  const forged = runSuite('run', dir, ['--require-evidence', '--skip-run']);
  assert.equal(forged.parsed.ok, false);
  assert.equal(forged.parsed.verdict, 'UNPROVEN');
  writeFileSync(join(dir, 'eval/result.json'), JSON.stringify({ ok: true, verdict: 'PASS', cases: [] }));
  const zero = runSuite('run', dir, ['--require-evidence', '--skip-run']);
  assert.equal(zero.parsed.ok, false);
  rmSync(dir, { recursive: true, force: true });
});

test('implement mode refuses to run a model or edit files outside eval/', () => {
  const dir = makeProject();
  const result = runSuite('implement', dir);
  assert.equal(result.parsed.modelCalls, 0);
  assert.ok(result.parsed.files.every((file) => file.startsWith('eval/')));
  const listed = spawnSync(process.execPath, ['--test', join(dir, 'eval/check.test.mjs')], { encoding: 'utf8', env: env() });
  assert.notEqual(listed.status, 0);
  rmSync(dir, { recursive: true, force: true });
});
