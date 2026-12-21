#!/usr/bin/env node
// Run a Stryker mutation run that writes the JSON report (mutation-testing-report-schema) and translate it into one
// trust-loop/check-v1 envelope of class "mutation", like junit-check.mjs does for JUnit XML.
// Usage: node stryker-check.mjs [--adapter <adapter.json>] <report.json> -- <command> [args...]   (no shell)
// The report is deleted before the command runs, so an earlier file is never replayed.
// Score: (Killed + Timeout) / (Killed + Timeout + Survived + NoCoverage) x 100; CompileError, RuntimeError, Ignored and
// Pending are excluded. Overall and per-file scores land in `mutation: {score, break, counts, files}` (2 decimals).
// `assertions` holds exactly one row: score >= thresholds.break, or "recorded" when break is null or absent.
// With --adapter, `faults: [{behavior, variant, killed, killedBy}]` lists, for every capability behavior marked
// `safeguard`, the Killed mutants in files matching the capability `paths` whose killing tests include a declared
// assertion name; `killedBy` keeps only those names. A safeguard without such a mutant gets no fault, so rules.mjs
// reports UNPROVEN. Survivors are deliberately NOT emitted as fault variants: a project keeps documented survivors
// (equivalent or accepted mutants) and the rule would FAIL the gate on each, while the break threshold already
// bounds the survivors in aggregate.
// A Killed mutant whose statusReason is a runtime crash (TypeError, "Cannot read properties", "is not a function", ...)
// is not a fault variant: a hollow test that only calls the code is "killed" when the mutant makes that call throw, which
// proves the test runs the code, not that it checks it. Assertion failures and mutants with a missing or empty
// statusReason still count (nothing says they crashed). Known limitation: Stryker records ONE statusReason per mutant even
// when several tests kill it under --disableBail, so the reason may belong to another killing test; the filter can
// misattribute a crash or an assertion to the wrong test. Exact attribution would need per-test results, which the JSON
// report lacks, so this is an approximation.
// Run Stryker with --disableBail when a safeguard is bound: otherwise killedBy names only the first killing test.
// Exit codes: 0 PASS, max(1, command status) otherwise, 2 usage error. Stage comes from TRUST_LOOP_STAGE (default deep).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchesAny, validateAdapter } from './adapter.mjs';
import { toEnvelope } from './node-check.mjs';

const HIT = ['Killed', 'Timeout'];
const MISS = ['Survived', 'NoCoverage'];
const sum = (counts, names) => names.reduce((n, k) => n + (counts[k] ?? 0), 0);
const round2 = (n) => Math.round(n * 100) / 100;

export const mutationScore = (counts) => {
  const total = sum(counts, [...HIT, ...MISS]);
  return total === 0 ? null : (sum(counts, HIT) / total) * 100;
};

const tally = (mutants) => mutants.reduce((c, m) => ({ ...c, [m.status]: (c[m.status] ?? 0) + 1 }), {});
const mutantsOf = (report) => Object.values(report.files ?? {}).flatMap((f) => f.mutants ?? []);
const rounded = (n) => (n === null ? null : round2(n));

const rowFor = (score, brk) => {
  const base = { file: null, skipped: false };
  if (score === null) return { name: 'mutation score meets break threshold', ...base, ok: false, failure: { kind: 'setup', message: 'no scorable mutants in the report' } };
  if (typeof brk !== 'number') return { name: 'mutation score recorded (no break threshold)', ...base, ok: true };
  const ok = score >= brk;
  const failure = { kind: 'assertion', message: `mutation score ${round2(score)}% is below break ${brk}` };
  return { name: 'mutation score meets break threshold', ...base, ok, ...(ok ? {} : { failure }) };
};

export const summarize = (report) => {
  const counts = tally(mutantsOf(report));
  const score = mutationScore(counts);
  const brk = typeof report.thresholds?.break === 'number' ? report.thresholds.break : null;
  const files = Object.fromEntries(Object.entries(report.files ?? {}).map(([p, f]) => [p, rounded(mutationScore(tally(f.mutants ?? [])))]));
  return { counts, score: rounded(score), break: brk, files, rows: [rowFor(score, brk)] };
};

export const RUNTIME_CRASH_RE = /\b(?:TypeError|ReferenceError|RangeError)\b|Cannot read properties|is not a function|is not iterable|is not defined/;
const crashed = (m) => typeof m.statusReason === 'string' && RUNTIME_CRASH_RE.test(m.statusReason);

const testNames = (report) => Object.fromEntries(Object.values(report.testFiles ?? {}).flatMap((f) => f.tests ?? []).map((t) => [t.id, t.name]));

const variantsFor = (behavior, cap, report, names) => Object.entries(report.files ?? {})
  .filter(([path]) => matchesAny(path, cap.paths))
  .flatMap(([path, f]) => (f.mutants ?? []).filter((m) => m.status === 'Killed' && !crashed(m)).map((m) => ({ path, m })))
  .map(({ path, m }) => ({ path, m, killedBy: [...new Set((m.killedBy ?? []).map((id) => names[id]))].filter((n) => behavior.assertions.includes(n)) }))
  .filter(({ killedBy }) => killedBy.length > 0)
  .map(({ path, m, killedBy }) => ({ behavior: behavior.id, variant: `${path}:${m.location.start.line}:${m.location.start.column} ${m.mutatorName}#${m.id}`, killed: true, killedBy }));

export const faultsFor = (report, adapter) => {
  const names = testNames(report);
  return (adapter.capabilities ?? []).flatMap((cap) => (cap.behaviors ?? []).filter((b) => b.safeguard === true)
    .flatMap((b) => variantsFor(b, cap, report, names)));
};

const readReport = (path) => {
  if (!existsSync(path)) return { problems: [`no report at ${path} after the command`] };
  try {
    const report = JSON.parse(readFileSync(path, 'utf8'));
    if (typeof report?.files !== 'object' || report.files === null) throw Error('no files');
    return mutantsOf(report).length ? { report, problems: [] } : { problems: [`zero mutants in ${path}`] };
  } catch { return { problems: [`${path} is not a valid Stryker JSON report`] }; }
};

const runCommand = ([cmd, ...args]) => {
  const res = spawnSync(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'] });
  if (res.error) return { status: 1, problems: [`could not run ${cmd}: ${res.error.message}`] };
  const status = res.status ?? 1;
  return { status, problems: status === 0 ? [] : [`command exited ${res.status ?? res.signal}`] };
};

const usage = (why = '') => { process.stderr.write(`${why}usage: stryker-check.mjs [--adapter <adapter.json>] <report.json> -- <command> [args...]\n`); return 2; };

const parseArgs = (argv) => {
  const [adapter, rest] = argv[0] === '--adapter' ? [argv[1], argv.slice(2)] : [null, argv];
  const command = rest.slice(2);
  const ok = (adapter !== undefined) && rest[0] && rest[1] === '--' && command.length > 0;
  return ok ? { adapterPath: adapter, report: rest[0], command } : null;
};

const loadAdapter = (path) => {
  try {
    const adapter = JSON.parse(readFileSync(path, 'utf8'));
    return validateAdapter(adapter).problems.length ? null : adapter;
  } catch { return null; }
};

const buildEnvelope = ({ report, adapter, ran, problems }) => {
  const context = process.env.TRUST_LOOP_CONTEXT ? JSON.parse(process.env.TRUST_LOOP_CONTEXT) : { task: 'local', runId: 'local', commit: 'local' };
  const stage = process.env.TRUST_LOOP_STAGE ?? 'deep';
  const s = report ? summarize(report) : { rows: [] };
  const { rows, ...mutation } = s;
  const all = [...ran.problems, ...problems];
  return {
    ...toEnvelope({ cls: 'mutation', context, stage, rows, status: ran.status }),
    ...(report ? { mutation } : {}),
    ...(report && adapter ? { faults: faultsFor(report, adapter) } : {}),
    ...(all.length ? { problems: all } : {}),
  };
};

export const main = (argv) => {
  const args = parseArgs(argv);
  if (!args) return usage();
  const adapter = args.adapterPath ? loadAdapter(args.adapterPath) : null;
  if (args.adapterPath && !adapter) return usage(`cannot use adapter ${args.adapterPath}\n`);
  const path = resolve(args.report);
  rmSync(path, { force: true });
  const ran = runCommand(args.command);
  const { report, problems } = readReport(path);
  const envelope = buildEnvelope({ report, adapter, ran, problems });
  if (process.env.TRUST_LOOP_RESULT_DIR) writeFileSync(join(process.env.TRUST_LOOP_RESULT_DIR, `${envelope.stage}-mutation.json`), JSON.stringify(envelope));
  return envelope.status === 'PASS' ? 0 : Math.max(1, ran.status);
};

const invokedDirectly = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (invokedDirectly()) process.exitCode = main(process.argv.slice(2));
