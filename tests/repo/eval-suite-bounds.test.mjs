// Write-boundary and exact-evidence checks for the disposable eval suite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const SUITE = join(dirname(fileURLToPath(import.meta.url)), '../../scripts/eval/suite.mjs');
const hashFile = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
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

const makeProject = () => {
  const dir = mkdtempSync(join(tmpdir(), 'eval-suite-bounds-'));
  mkdirSync(join(dir, 'src'));
  writeFileSync(join(dir, 'src/join.mjs'), validJoin);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ type: 'module' }));
  return dir;
};

const runSuite = (mode, projectDir, extra = []) => {
  const ran = spawnSync(process.execPath, [SUITE, '--mode', mode, '--project', projectDir, '--capability', 'sql-join', ...extra], {
    encoding: 'utf8',
    env: env(),
  });
  return { status: ran.status, parsed: ran.stdout.trim() ? JSON.parse(ran.stdout) : null };
};

test('implement mode does not follow a check symlink into product code', () => {
  const dir = makeProject();
  mkdirSync(join(dir, 'eval'));
  symlinkSync(join(dir, 'src/join.mjs'), join(dir, 'eval/check.test.mjs'));
  const before = hashFile(join(dir, 'src/join.mjs'));
  const written = runSuite('implement', dir);
  assert.equal(hashFile(join(dir, 'src/join.mjs')), before);
  assert.notEqual(written.parsed?.ok, true);
  rmSync(dir, { recursive: true, force: true });
});

test('near-miss case names and contradictory saved rows cannot pass', () => {
  const names = makeProject();
  runSuite('implement', names);
  writeFileSync(join(names, 'eval/check.test.mjs'), `import test from 'node:test';
test('joinXsame-name keeps separate totals', () => {});
test('joinXzero-purchase keeps the customer', () => {});
`);
  assert.equal(runSuite('run', names).parsed.ok, false);

  const saved = makeProject();
  runSuite('implement', saved);
  writeFileSync(join(saved, 'eval/result.json'), JSON.stringify({
    ok: true,
    verdict: 'PASS',
    cases: [
      { id: 'join.same-name', ok: true, missing: false },
      { id: 'join.same-name', ok: false, missing: false },
      { id: 'join.zero-purchase', ok: true, missing: false },
    ],
  }));
  assert.equal(runSuite('run', saved, ['--require-evidence', '--skip-run']).parsed.ok, false);
  writeFileSync(join(saved, 'eval/result.json'), JSON.stringify({
    ok: true,
    verdict: 'PASS',
    cases: [
      { id: 'join.same-name', ok: true, missing: 'true' },
      { id: 'join.zero-purchase', ok: true, missing: 'true' },
    ],
  }));
  assert.equal(runSuite('run', saved, ['--require-evidence', '--skip-run']).parsed.ok, false);
  rmSync(names, { recursive: true, force: true });
  rmSync(saved, { recursive: true, force: true });
});
