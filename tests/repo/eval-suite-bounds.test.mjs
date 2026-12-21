// Write-boundary and exact-evidence checks for the disposable eval suite.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, linkSync, lstatSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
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

test('implement mode does not follow a dangling check symlink into product code', () => {
  const dir = makeProject();
  mkdirSync(join(dir, 'eval'));
  const target = join(dir, 'src/join.mjs');
  rmSync(target);
  symlinkSync(target, join(dir, 'eval/check.test.mjs'));
  const written = runSuite('implement', dir);
  assert.equal(existsSync(target), false);
  assert.notEqual(written.parsed?.ok, true);
  assert.notEqual(written.status, 0);
  rmSync(dir, { recursive: true, force: true });
});

test('implement mode does not overwrite a hard-linked product file', () => {
  const dir = makeProject();
  mkdirSync(join(dir, 'eval'));
  linkSync(join(dir, 'src/join.mjs'), join(dir, 'eval/check.test.mjs'));
  const before = hashFile(join(dir, 'src/join.mjs'));
  const written = runSuite('implement', dir);
  assert.equal(hashFile(join(dir, 'src/join.mjs')), before);
  assert.equal(lstatSync(join(dir, 'src/join.mjs')).nlink, 2);
  assert.notEqual(written.parsed?.ok, true);
  assert.notEqual(written.status, 0);
  rmSync(dir, { recursive: true, force: true });
});

test('duplicate manifest ids and a missing journey case cannot pass', () => {
  const dir = makeProject();
  runSuite('implement', dir);
  writeFileSync(join(dir, 'eval/cases.json'), JSON.stringify({
    capability: 'sql-join',
    cases: [
      { id: 'join.same-name', level: 'component' },
      { id: 'join.same-name', level: 'journey' },
    ],
  }));
  writeFileSync(join(dir, 'eval/check.test.mjs'), `import test from 'node:test';
test('join.same-name keeps separate totals', () => {});
`);
  const ran = runSuite('run', dir);
  assert.equal(ran.parsed.ok, false);
  rmSync(dir, { recursive: true, force: true });
});

test('a null saved case row is unproven rather than a thrown error', () => {
  const dir = makeProject();
  runSuite('implement', dir);
  writeFileSync(join(dir, 'eval/result.json'), JSON.stringify({
    ok: true,
    verdict: 'PASS',
    cases: [null, { id: 'join.same-name', ok: true, missing: false }, { id: 'join.zero-purchase', ok: true, missing: false }],
  }));
  const saved = runSuite('run', dir, ['--require-evidence', '--skip-run']);
  assert.equal(saved.parsed?.ok, false);
  assert.equal(saved.parsed?.verdict, 'UNPROVEN');
  rmSync(dir, { recursive: true, force: true });
});

test('duplicate native case results, extra saved rows, and null manifest rows cannot pass', () => {
  const dup = makeProject();
  runSuite('implement', dup);
  writeFileSync(join(dup, 'eval/check.test.mjs'), `import test from 'node:test';
test('join.same-name keeps separate totals', () => {});
test('join.same-name keeps separate totals again', () => {});
test('join.zero-purchase keeps the customer', () => {});
`);
  assert.equal(runSuite('run', dup).parsed.ok, false);

  const extra = makeProject();
  runSuite('implement', extra);
  writeFileSync(join(extra, 'eval/result.json'), JSON.stringify({
    ok: true,
    verdict: 'PASS',
    cases: [
      { id: 'join.same-name', ok: true, missing: false },
      { id: 'join.zero-purchase', ok: true, missing: false },
      { id: 'cleanup', ok: false, missing: false },
    ],
  }));
  assert.equal(runSuite('run', extra, ['--require-evidence', '--skip-run']).parsed.ok, false);

  const missing = makeProject();
  runSuite('implement', missing);
  writeFileSync(join(missing, 'eval/cases.json'), JSON.stringify({
    capability: 'sql-join',
    cases: [
      { id: 'join.same-name', level: 'component' },
      { id: 'join.zero-purchase', level: 'journey' },
      null,
    ],
  }));
  assert.equal(runSuite('run', missing).parsed.ok, false);
  rmSync(dup, { recursive: true, force: true });
  rmSync(extra, { recursive: true, force: true });
  rmSync(missing, { recursive: true, force: true });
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
test('a prefix case id cannot reuse another id TAP line', () => {
  const dir = makeProject();
  runSuite('implement', dir);
  writeFileSync(join(dir, 'eval/cases.json'), JSON.stringify({
    capability: 'sql-join',
    cases: [
      { id: 'join.same-name', level: 'component' },
      { id: 'join.zero-purchase', level: 'journey' },
      { id: 'join.same-name keeps', level: 'component' },
    ],
  }));
  const ran = runSuite('run', dir);
  assert.equal(ran.parsed.ok, false);
  assert.notEqual(ran.parsed.verdict, 'PASS');
  rmSync(dir, { recursive: true, force: true });
});
