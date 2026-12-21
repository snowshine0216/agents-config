import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseJUnit } from '../../scripts/trust-loop/junit-check.mjs';
import { evaluatePlan } from '../../scripts/trust-loop/rules.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = join(HERE, '../../scripts/trust-loop/junit-check.mjs');
const FIXTURE = (name) => readFileSync(join(HERE, 'fixtures/junit', name), 'utf8');
const ctx = { task: 't', runId: 'r1', commit: 'abc' };
const brief = (rows) => rows.map((r) => [r.name, r.ok, r.skipped, r.failure?.kind ?? null]);

// Runs the CLI with a child command that writes `xml` (or nothing) to the report path and exits `code`.
const runCheck = ({ xml = null, code = 0, cls = 'unit', stale = null } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'junit-check-'));
  const out = mkdtempSync(join(tmpdir(), 'junit-check-out-'));
  const report = join(dir, 'report.xml');
  if (stale) writeFileSync(report, stale);
  const script = `${xml === null ? '' : `require('fs').writeFileSync(${JSON.stringify(report)}, ${JSON.stringify(xml)});`} process.exit(${code});`;
  const res = spawnSync(process.execPath, [CLI, cls, report, '--', process.execPath, '-e', script], {
    encoding: 'utf8', env: { ...process.env, TRUST_LOOP_RESULT_DIR: out, TRUST_LOOP_CONTEXT: JSON.stringify(ctx), TRUST_LOOP_STAGE: 'full' },
  });
  const written = readdirSync(out);
  const env = written.length ? JSON.parse(readFileSync(join(out, written[0]), 'utf8')) : null;
  rmSync(dir, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true });
  return { res, env, written };
};

test('parseJUnit maps real pytest output: pass, assertion failure, skip and fixture setup error', () => {
  const rows = parseJUnit(FIXTURE('pytest.xml'));
  assert.deepEqual(brief(rows), [
    ['test_adds', true, false, null],
    ['test_breaks', false, false, 'assertion'],
    ['test_skipped', true, true, null],
    ['test_uses_broken', false, false, 'setup'],
  ]);
  assert.match(rows[1].failure.message, /math & <logic> broke/);
  assert.equal(rows[0].file, 'tests.test_sample');
});

test('parseJUnit maps real Vitest output: import and hook failures are setup, assertion failures are not', () => {
  const rows = parseJUnit(FIXTURE('vitest.xml'));
  assert.deepEqual(brief(rows), [
    ['broken-import.test.mjs', false, false, 'setup'],
    ['totals > adds', true, false, null],
    ['totals > breaks & <fails>', false, false, 'assertion'],
    ['totals > skipped', true, true, null],
    ['hooked > never runs', true, true, null],
    ['hooked', false, false, 'setup'],
  ]);
});

test('parseJUnit returns no rows for an empty suite or a document that is not JUnit', () => {
  assert.deepEqual(parseJUnit('<?xml version="1.0"?><testsuites><testsuite name="x" tests="0"></testsuite></testsuites>'), []);
  assert.deepEqual(parseJUnit('<html><testcase name="looks like one"/></html>'), []);
  assert.deepEqual(parseJUnit(''), []);
});

test('CLI writes a PASS check-v1 envelope for a passing report and exits 0', () => {
  const xml = '<testsuites><testsuite name="s" tests="1"><testcase classname="a.test.ts" name="adds"/></testsuite></testsuites>';
  const { res, env } = runCheck({ xml });
  assert.equal(res.status, 0, res.stderr);
  assert.deepEqual({ schema: env.schema, id: env.id, type: env.type, status: env.status, task: env.task, commit: env.commit },
    { schema: 'trust-loop/check-v1', id: 'unit', type: 'unit', status: 'PASS', task: 't', commit: 'abc' });
  assert.deepEqual(env.assertions, [{ name: 'adds', file: 'a.test.ts', ok: true, skipped: false }]);
});

test('CLI fails when the test command fails, even if its report looks green', () => {
  const xml = '<testsuites><testsuite name="s" tests="1"><testcase classname="a" name="adds"/></testsuite></testsuites>';
  const { res, env } = runCheck({ xml, code: 3 });
  assert.notEqual(res.status, 0);
  assert.equal(env.status, 'FAIL');
});

test('CLI fails with zero assertions when the report is missing, empty, or only a stale earlier file', () => {
  const missing = runCheck({ xml: null });
  const empty = runCheck({ xml: '<testsuites><testsuite name="s" tests="0"></testsuite></testsuites>' });
  const stale = runCheck({ xml: null, stale: '<testsuites><testsuite name="s"><testcase classname="a" name="adds"/></testsuite></testsuites>' });
  for (const { res, env } of [missing, empty, stale]) {
    assert.equal(res.status, 1);
    assert.equal(env.status, 'FAIL');
    assert.deepEqual(env.assertions, []);
  }
  assert.match(missing.env.problems.join(' '), /no report/);
  assert.match(empty.env.problems.join(' '), /zero test cases/);
});

test('CLI rejects an unknown class or a missing command with exit 2 and writes nothing', () => {
  const bad = spawnSync(process.execPath, [CLI, 'nonsense', 'r.xml', '--', 'true'], { encoding: 'utf8' });
  const noCmd = spawnSync(process.execPath, [CLI, 'unit', 'r.xml'], { encoding: 'utf8' });
  assert.equal(bad.status, 2);
  assert.equal(noCmd.status, 2);
  assert.equal(existsSync('r.xml'), false);
});

test('the gate never accepts a skipped required case from a translated report', () => {
  const rows = parseJUnit(FIXTURE('pytest.xml'));
  const obligation = (name) => [{ id: 'unit', rule: 'check.classes', class: 'unit' }, { id: 'b', rule: 'behavior.proof', class: 'unit', assertions: [name] }];
  const verdict = (name) => evaluatePlan({ plan: { obligations: obligation(name), gaps: [], models: {} }, results: [{ type: 'unit', assertions: rows.filter((r) => r.name === name) }], attempts: [{ class: 'unit', status: 0 }] }).rules['behavior.proof'].verdict;
  assert.equal(verdict('test_adds'), 'PASS');
  assert.equal(verdict('test_skipped'), 'UNPROVEN');
  assert.equal(verdict('test_breaks'), 'FAIL');
});

test('parseJUnit treats import and syntax errors inside a single test as setup, like node-check', () => {
  const xml = `<testsuites><testsuite name="a.test.ts">
    <testcase classname="a.test.ts" name="loads lazily"><failure message="Cannot find module './gone.js' imported from a.test.ts" type="Error"/></testcase>
    <testcase classname="a.test.ts" name="parses"><failure message="Unexpected token" type="SyntaxError">SyntaxError: Unexpected token</failure></testcase>
    <testcase classname="a.test.ts" name="compares"><failure message="expected 2 to be 3" type="AssertionError"/></testcase>
  </testsuite></testsuites>`;
  assert.deepEqual(parseJUnit(xml).map((r) => r.failure.kind), ['setup', 'setup', 'assertion']);
});
