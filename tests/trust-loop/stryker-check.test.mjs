import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { faultsFor, mutationScore, summarize } from '../../scripts/trust-loop/stryker-check.mjs';
import { validateAdapter } from '../../scripts/trust-loop/adapter.mjs';
import { evaluatePlan } from '../../scripts/trust-loop/rules.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const CLI = join(HERE, '../../scripts/trust-loop/stryker-check.mjs');
const FIX = join(HERE, 'fixtures/stryker');
const REPORT = join(FIX, 'report.json');
const ADAPTER = join(FIX, 'adapter.json');
const report = JSON.parse(readFileSync(REPORT, 'utf8'));
const adapter = JSON.parse(readFileSync(ADAPTER, 'utf8'));
const ctx = { task: 't', runId: 'r1', commit: 'abc' };

const mutant = (id, status, over = {}) => ({ id: String(id), mutatorName: 'M', status, location: { start: { line: 1, column: 1 } }, ...over });
const mk = (files, extra = {}) => ({ schemaVersion: '1.0', thresholds: { high: 90, low: 80, break: 80 }, testFiles: {}, files, ...extra });
const file = (...statuses) => ({ mutants: statuses.map((s, i) => mutant(i, s)) });

test('score: (Killed+Timeout) over those plus Survived and NoCoverage; other statuses are excluded', () => {
  const counts = { Killed: 3, Timeout: 1, Survived: 1, NoCoverage: 1, CompileError: 9, RuntimeError: 9, Ignored: 9, Pending: 9 };
  assert.equal(mutationScore(counts), 4 / 6 * 100);
  assert.equal(mutationScore({ Killed: 1, Survived: 1 }), 50);
  assert.equal(mutationScore({ Killed: 1, NoCoverage: 1 }), 50);
  assert.equal(mutationScore({ Killed: 1, Timeout: 1 }), 100);
  assert.equal(mutationScore({ CompileError: 3 }), null);
});

test('summarize: real Stryker 10.1.1 report counts, overall and per-file score rounded to 2 decimals', () => {
  const s = summarize(report);
  assert.deepEqual(s.counts, { Killed: 9, NoCoverage: 6, Survived: 8 });
  assert.equal(s.score, 39.13);
  assert.deepEqual(s.files, { 'src/calc.js': 39.13 });
});

test('summarize: per-file scores differ from the overall score', () => {
  const s = summarize(mk({ 'a.js': file('Killed', 'Killed'), 'b.js': file('Survived', 'Killed', 'Ignored') }));
  assert.deepEqual(s.files, { 'a.js': 100, 'b.js': 50 });
  assert.equal(s.score, 75);
  assert.deepEqual(s.counts, { Killed: 3, Survived: 1, Ignored: 1 });
});

test('rows: one assertion; met, exactly at, below and null break', () => {
  const row = (score, brk) => summarize(mk({ 'a.js': file(...score) }, { thresholds: { break: brk } })).rows;
  assert.deepEqual(row(['Killed', 'Killed', 'Killed', 'Survived'], 75), [{ name: 'mutation score meets break threshold', file: null, ok: true, skipped: false }]);
  assert.equal(row(['Killed', 'Survived'], 50)[0].ok, true);
  const below = row([...Array(7).fill('Killed'), ...Array(6).fill('Survived')], 85);
  assert.equal(below.length, 1);
  assert.equal(below[0].ok, false);
  assert.deepEqual(below[0].failure, { kind: 'assertion', message: 'mutation score 53.85% is below break 85' });
  const none = row(['Survived'], null);
  assert.deepEqual(none, [{ name: 'mutation score recorded (no break threshold)', file: null, ok: true, skipped: false }]);
  assert.equal(summarize(mk({ 'a.js': file('Killed') }, { thresholds: {} })).rows[0].name, 'mutation score recorded (no break threshold)');
});

test('summarize: no scorable mutants gives a failing row', () => {
  const s = summarize(mk({ 'a.js': file('CompileError') }));
  assert.equal(s.rows[0].ok, false);
  assert.equal(s.score, null);
});

test('faults: only killed mutants, only declared assertions, only safeguard behaviors, with full variant naming', () => {
  const faults = faultsFor(report, adapter);
  assert.deepEqual(faults.map((f) => f.behavior), ['calc.add', 'calc.add', ...Array(5).fill('calc.verdict')]);
  assert.deepEqual(faults[0], { behavior: 'calc.add', variant: 'src/calc.js:1:30 ArithmeticOperator#1', killed: true, killedBy: ['add > sums two numbers'] });
  assert.ok(faults.every((f) => f.killed === true && f.killedBy.length > 0));
  assert.ok(!faults.some((f) => ["calc.clamp", "calc.untested", "calc.add-plain"].includes(f.behavior)));
  assert.ok(!faults.some((f) => /#(7|8|9|10|11|12|21|22)$/.test(f.variant)), 'survivors are never fault variants');
});

test('faults: a mutant killed by an undeclared test is not a variant, and killedBy lists only declared names', () => {
  const rep = mk({ 'src/x.js': { mutants: [mutant(1, 'Killed', { killedBy: ['a'] }), mutant(2, 'Killed', { killedBy: ['a', 'b'] }), mutant(3, 'Killed', { killedBy: ['b'] })] } },
    { testFiles: { 't.js': { tests: [{ id: 'a', name: 'declared' }, { id: 'b', name: 'other' }] } } });
  const ad = { capabilities: [{ id: 'c', paths: ['src/x.js'], behaviors: [{ id: 'c.b', assertions: ['declared'], safeguard: true }] }] };
  assert.deepEqual(faultsFor(rep, ad).map((f) => [f.variant, f.killedBy]), [['src/x.js:1:1 M#1', ['declared']], ['src/x.js:1:1 M#2', ['declared']]]);
});

// A Killed mutant whose statusReason is a runtime crash only proves the test ran the code, not that it checks it.
const crashFaults = (reasons) => {
  const mutants = reasons.map((statusReason, i) => mutant(i, 'Killed', { killedBy: ['a'], ...(statusReason === undefined ? {} : { statusReason }) }));
  const rep = mk({ 'src/x.js': { mutants } }, { testFiles: { 't.js': { tests: [{ id: 'a', name: 'declared' }] } } });
  const ad = { capabilities: [{ id: 'c', paths: ['src/x.js'], behaviors: [{ id: 'c.b', assertions: ['declared'], safeguard: true }] }] };
  return faultsFor(rep, ad).map((f) => Number(f.variant.split('#')[1]));
};

test('faults: a mutant killed by a runtime crash is not a variant; an assertion failure is kept', () => {
  assert.deepEqual(crashFaults(["Cannot read properties of undefined (reading 'replace')", 'expected 1 to be 2 // Object.is equality']), [1]);
});

test('faults: a missing, empty or null statusReason is not a crash, so the mutant is kept', () => {
  assert.deepEqual(crashFaults([undefined, '', null]), [0, 1, 2]);
});

test('faults: each crash pattern excludes on its own; lookalikes in assertion messages are kept', () => {
  const crashes = ['TypeError: x', 'ReferenceError: y', 'RangeError: Invalid array length', 'Cannot read properties of null', 'foo is not a function', 'x is not iterable', 'zed is not defined'];
  crashes.forEach((reason) => assert.deepEqual(crashFaults([reason]), [], reason));
  const asserts = ["expected 'TypeErrors' to be 1", 'expected undefined to be 7', 'expected 2 to be 3'];
  assert.deepEqual(crashFaults(asserts), [0, 1, 2]);
});

test('faults: only report files that match the capability paths', () => {
  const m = { mutants: [mutant(1, 'Killed', { killedBy: ['a'] })] };
  const rep = mk({ 'src/in.js': m, 'src/out.js': { mutants: [mutant(2, 'Killed', { killedBy: ['a'] })] } }, { testFiles: { 't.js': { tests: [{ id: 'a', name: 'declared' }] } } });
  const ad = { capabilities: [{ id: 'c', paths: ['src/in.js'], behaviors: [{ id: 'c.b', assertions: ['declared'], safeguard: true }] }] };
  assert.deepEqual(faultsFor(rep, ad).map((f) => f.variant), ['src/in.js:1:1 M#1']);
});

test('faults: the hollow fixture test (calls the code, asserts nothing) is killed only by crashes, so it yields no fault', () => {
  const hollow = { capabilities: [{ id: 'c', paths: ['src/calc.js'], behaviors: [{ id: 'c.label', assertions: ['label > calls the code but never checks the result'], safeguard: true }] }] };
  const names = Object.fromEntries(Object.values(report.testFiles).flatMap((f) => f.tests).map((t) => [t.id, t.name]));
  const killed = Object.values(report.files).flatMap((f) => f.mutants).filter((m) => m.status === 'Killed' && (m.killedBy ?? []).some((id) => names[id] === hollow.capabilities[0].behaviors[0].assertions[0]));
  assert.equal(killed.length, 2);
  assert.ok(killed.every((m) => /Cannot read properties/.test(m.statusReason)));
  assert.deepEqual(faultsFor(report, hollow), []);
  assert.ok(!faultsFor(report, adapter).some((f) => f.behavior === 'calc.label'));
});

test('faults: a safeguard with no killing assertion emits nothing; the fixture adapter is valid', () => {
  assert.deepEqual(validateAdapter(adapter).problems, []);
  assert.deepEqual(faultsFor(report, { capabilities: [{ id: 'c', paths: ['src/calc.js'], behaviors: [{ id: 'c.clamp', assertions: ['clamp > runs without throwing but asserts nothing useful'], safeguard: true }] }] }), []);
});

// Runs the CLI with a child command that copies `fixture` (or writes nothing) to the report path and exits `code`.
const runCheck = ({ fixture = REPORT, code = 0, stale = null, withAdapter = false, args = null } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'stryker-check-'));
  const out = mkdtempSync(join(tmpdir(), 'stryker-check-out-'));
  const path = join(dir, 'report.json');
  if (stale) writeFileSync(path, stale);
  const script = `${fixture ? `require('fs').copyFileSync(${JSON.stringify(fixture)}, ${JSON.stringify(path)});` : ''} process.exit(${code});`;
  const argv = args ?? [...(withAdapter ? ['--adapter', ADAPTER] : []), path, '--', process.execPath, '-e', script];
  const res = spawnSync(process.execPath, [CLI, ...argv], {
    encoding: 'utf8', env: { ...process.env, TRUST_LOOP_RESULT_DIR: out, TRUST_LOOP_CONTEXT: JSON.stringify(ctx), TRUST_LOOP_STAGE: undefined },
  });
  const written = readdirSync(out);
  const env = written.length ? JSON.parse(readFileSync(join(out, written[0]), 'utf8')) : null;
  const staleGone = !existsSync(path);
  rmSync(dir, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true });
  return { res, env, written, staleGone };
};

test('CLI: writes deep-mutation.json with mutation summary, one row and no faults key without --adapter', () => {
  const { res, env, written } = runCheck({ fixture: REPORT, code: 0 });
  assert.deepEqual(written, ['deep-mutation.json']);
  assert.equal(env.schema, 'trust-loop/check-v1');
  assert.deepEqual([env.task, env.runId, env.commit, env.stage, env.id, env.type], ['t', 'r1', 'abc', 'deep', 'mutation', 'mutation']);
  assert.equal(env.assertions.length, 1);
  assert.equal(env.status, 'FAIL');
  assert.equal(env.assertions[0].failure.message, 'mutation score 39.13% is below break 80');
  assert.equal(env.mutation.score, 39.13);
  assert.equal(env.mutation.break, 80);
  assert.deepEqual(env.mutation.counts, { Killed: 9, NoCoverage: 6, Survived: 8 });
  assert.deepEqual(env.mutation.files, { 'src/calc.js': 39.13 });
  assert.equal('faults' in env, false);
  assert.equal(res.status, 1);
});

test('CLI: a passing report exits 0; --adapter adds faults; a non-zero command exit fails the envelope', () => {
  const lenient = JSON.parse(readFileSync(REPORT, 'utf8'));
  const dir = mkdtempSync(join(tmpdir(), 'stryker-lenient-'));
  const lenientPath = join(dir, 'lenient.json');
  writeFileSync(lenientPath, JSON.stringify({ ...lenient, thresholds: { break: null } }));
  const pass = runCheck({ fixture: lenientPath, withAdapter: true });
  assert.equal(pass.res.status, 0);
  assert.equal(pass.env.status, 'PASS');
  assert.equal(pass.env.assertions[0].name, 'mutation score recorded (no break threshold)');
  assert.equal(pass.env.faults.length, 7);
  const failed = runCheck({ fixture: lenientPath, code: 3 });
  assert.equal(failed.env.status, 'FAIL');
  assert.equal(failed.res.status, 3);
  assert.match(failed.env.problems.join('\n'), /command exited 3/);
  rmSync(dir, { recursive: true, force: true });
});

test('CLI: a stale report is deleted before the run and never replayed; a missing report fails with problems', () => {
  const { res, env, staleGone } = runCheck({ fixture: null, stale: readFileSync(REPORT, 'utf8') });
  assert.equal(staleGone, true);
  assert.equal(env.status, 'FAIL');
  assert.equal(env.assertions.length, 0);
  assert.match(env.problems.join('\n'), /no report at .* after the command/);
  assert.equal(res.status, 1);
});

test('CLI: zero mutants and an unparseable report fail with problems', () => {
  const dir = mkdtempSync(join(tmpdir(), 'stryker-empty-'));
  const empty = join(dir, 'empty.json');
  writeFileSync(empty, JSON.stringify(mk({ 'a.js': { mutants: [] } })));
  const zero = runCheck({ fixture: empty });
  assert.equal(zero.env.status, 'FAIL');
  assert.match(zero.env.problems.join('\n'), /zero mutants/);
  const junk = join(dir, 'junk.json');
  writeFileSync(junk, 'not json');
  assert.match(runCheck({ fixture: junk }).env.problems.join('\n'), /not a valid Stryker JSON report/);
  rmSync(dir, { recursive: true, force: true });
});

test('CLI: usage errors exit 2 and write no envelope', () => {
  for (const args of [[], ['r.json'], ['r.json', 'x', 'node'], ['r.json', '--'], ['--adapter', ADAPTER], ['--adapter', 'r.json', '--', 'node'], ['--adapter', '/nonexistent/a.json', 'r.json', '--', 'node']]) {
    const { res, written } = runCheck({ args });
    assert.equal(res.status, 2, JSON.stringify(args));
    assert.match(res.stderr, /usage|adapter/);
    assert.deepEqual(written, []);
  }
});

test('rules: a safeguard fault obligation passes with a variant and is UNPROVEN without', () => {
  const ob = [
    { id: 'calc.add', rule: 'behavior.proof', class: 'unit', assertions: ['add > sums two numbers'] },
    { id: 'calc.add#fault', rule: 'behavior.proof', class: 'mutation', fault: 'calc.add', assertions: ['add > sums two numbers'] },
    { id: 'calc.clamp#fault', rule: 'behavior.proof', class: 'mutation', fault: 'calc.clamp', assertions: ['clamp > runs without throwing but asserts nothing useful'] },
  ];
  const plan = { obligations: [{ id: 'mutation', rule: 'check.classes', class: 'mutation' }, ...ob], gaps: [], models: {} };
  const unit = { type: 'unit', assertions: [{ name: 'add > sums two numbers', ok: true, skipped: false }] };
  const evalWith = (adapterArg, obligations) => {
    const { rows, ...rest } = summarize(report);
    const mutation = { type: 'mutation', assertions: [{ name: 'x', ok: true, skipped: false }], mutation: rest, ...(adapterArg ? { faults: faultsFor(report, adapterArg) } : {}) };
    return evaluatePlan({ plan: { ...plan, obligations }, results: [unit, mutation], attempts: [{ class: 'unit', status: 0 }, { class: 'mutation', status: 0 }] });
  };
  const only = (id) => [plan.obligations[0], ob.find((o) => o.id === id)];
  const detail = (res, id) => res.rules['behavior.proof'].obligations.find((o) => o.id === id).verdict;
  assert.equal(detail(evalWith(adapter, only('calc.add#fault')), 'calc.add#fault'), 'PASS');
  assert.equal(detail(evalWith(null, only('calc.add#fault')), 'calc.add#fault'), 'UNPROVEN');
  assert.equal(detail(evalWith(adapter, only('calc.clamp#fault')), 'calc.clamp#fault'), 'UNPROVEN');
});
