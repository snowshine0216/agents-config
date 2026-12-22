// Feed the project's own report tampered copies of a passing run, in a temporary folder.
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { InputError, readText } from '../../templates/node/lib/files.mjs';
import { runNode } from './sandbox.mjs';
import { synthetic } from './synthetic.mjs';

const first = (data, edit) => ({ ...data, results: [{ ...data.results[0], ...edit }, ...data.results.slice(1)] });

const oneFail = (data) => {
  const { trace, failureMode } = data.results[0];
  const labels = data.labels.map((l) => (l.trace === trace && l.failureMode === failureMode ? { ...l, label: 'FAIL' } : l));
  return { ...first(data, data.results[0].evaluator === 'human' ? {} : { verdict: 'FAIL' }), labels };
};

const withoutApprovedCase = (data) => {
  const gone = new Set(data.results.filter((r) => r.case === data.approvedCase).map((r) => r.trace));
  return { ...data, cases: data.cases.filter((c) => c.id !== data.approvedCase),
    results: data.results.filter((r) => !gone.has(r.trace)), recordings: data.recordings.filter((e) => !gone.has(e.trace)) };
};

const VARIANTS = [
  ['clean run', (d) => d, ['PASS']],
  ['one failing result', oneFail, ['FAIL']],
  ['removed result', (d) => ({ ...d, results: d.results.slice(1) })],
  ['duplicated result', (d) => ({ ...d, results: [...d.results, d.results[0]] })],
  ['skipped result', (d) => first(d, { verdict: 'SKIP' })],
  ['unknown case ID', (d) => ({ ...d, results: [...d.results, { ...d.results[0], case: 'unknown-case' }] })],
  ['unknown verdict', (d) => first(d, { verdict: 'MAYBE' })],
  ['empty results', (d) => ({ ...d, results: [] })],
  ['no cases', (d) => ({ ...d, cases: [], results: [] })],
  ['removed approved case', withoutApprovedCase],
  ['plan without its approval', (d) => ({ ...d, approved: '0'.repeat(64) })],
];

const jsonl = (rows) => rows.map((r) => `${JSON.stringify(r)}\n`).join('');

const writeCopy = (dir, evals, suite, data) => {
  ['rubrics', 'judges', 'recordings', 'results'].forEach((name) => mkdirSync(join(dir, name)));
  copyFileSync(join(evals, 'plan.json'), join(dir, 'plan.json'));
  suite.plan.failureModes.forEach((m) => writeFileSync(join(dir, 'rubrics', `${m.id}.md`), readText(join(evals, 'rubrics', `${m.id}.md`))));
  writeFileSync(join(dir, 'approved.json'), JSON.stringify({ schema: 'eval-approved-v1', digest: data.approved }));
  writeFileSync(join(dir, 'cases.jsonl'), jsonl(data.cases));
  writeFileSync(join(dir, 'labels.jsonl'), jsonl(data.labels));
  writeFileSync(join(dir, 'recordings/synthetic.jsonl'), jsonl(data.recordings));
  writeFileSync(join(dir, 'results/synthetic.jsonl'), jsonl(data.results));
  data.judges.forEach((rows, id) => writeFileSync(join(dir, 'judges', `${id}.jsonl`), jsonl(rows)));
};

const reportOn = (root, dir, suite, data) => {
  const count = suite.plan.tracing.mode === 'platform' ? ['--trace-count', String(data.traceCount)] : [];
  const child = runNode([join(root, 'evals/report.mjs'), '--root', dir, '--run', 'synthetic', ...count], { cwd: root });
  const verdict = (() => { try { return JSON.parse(child.stdout).verdict; } catch { return null; } })();
  return { verdict, status: child.status };
};

const EXIT = { PASS: 0, FAIL: 1, UNPROVEN: 2 };

const variantCheck = (root, temp, suite, base, [title, edit, wanted = ['FAIL', 'UNPROVEN']], i) => {
  const dir = join(temp, String(i));
  mkdirSync(dir);
  const data = edit(base);
  writeCopy(dir, join(root, 'evals'), suite, data);
  const { verdict, status } = reportOn(root, dir, suite, data);
  const ok = wanted.includes(verdict) && status === EXIT[verdict];
  return { name: `report: ${title}`, status: ok ? 'proven' : 'failed',
    detail: ok ? verdict : `expected ${wanted.join(' or ')}, got ${verdict ?? 'no verdict'} with exit ${status}` };
};

const tempOutside = (root) => {
  const temp = realpathSync(mkdtempSync(join(tmpdir(), 'check-suite-')));
  if (relative(root, temp).startsWith('..')) return temp;
  rmSync(temp, { recursive: true, force: true });
  throw new InputError('the temporary folder is inside the project; set TMPDIR elsewhere');
};

export const reportChecks = (root, suite) => {
  const temp = tempOutside(root);
  try {
    const base = synthetic(suite);
    return VARIANTS.map((variant, i) => variantCheck(root, temp, suite, base, variant, i));
  } finally { rmSync(temp, { recursive: true, force: true }); }
};
