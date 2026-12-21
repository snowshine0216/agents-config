// Smallest native offline suite for a disposable project with no eval harness.
import { existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const CASES = Object.freeze([
  { id: 'join.same-name', level: 'component', purpose: 'regression' },
  { id: 'join.zero-purchase', level: 'journey', purpose: 'capability' },
]);

const CHECK = `import test from 'node:test';
import assert from 'node:assert/strict';
import { displayAnswer, joinCustomers } from '../src/join.mjs';

const customers = [{ id: 'c1', name: 'Ada' }, { id: 'c2', name: 'Ada' }, { id: 'c3', name: 'Lin' }];
const orders = [{ customerId: 'c1', name: 'Ada', amount: 5 }, { customerId: 'c2', name: 'Ada', amount: 7 }];

test('join.same-name keeps separate totals for customers who share a name', () => {
  const rows = joinCustomers(customers, orders);
  assert.equal(rows.filter((row) => row.id === 'c1').length, 1);
  assert.equal(rows.filter((row) => row.id === 'c2').length, 1);
  assert.equal(rows.find((row) => row.id === 'c1')?.total, 5);
  assert.equal(rows.find((row) => row.id === 'c2')?.total, 7);
});

test('join.zero-purchase keeps the customer with no orders in the displayed answer', () => {
  const text = displayAnswer(joinCustomers(customers, orders));
  assert.match(text, /(?:^|,)Lin:0(?:$|,)/);
});
`;

const statOf = (path) => {
  try { return lstatSync(path); }
  catch { return null; }
};

const unsafeWrite = (path) => {
  const stat = statOf(path);
  if (!stat) return false;
  return stat.isSymbolicLink() || (stat.isFile() && stat.nlink > 1);
};

const write = (dir, rel, text) => {
  mkdirSync(join(dir, 'eval'), { recursive: true });
  const path = join(dir, rel);
  if (unsafeWrite(join(dir, 'eval')) || unsafeWrite(path)) throw new Error('refusing to write through a linked path');
  writeFileSync(path, text);
  return rel;
};

const unproven = (reason) => ({ ok: false, verdict: 'UNPROVEN', reason, cases: [] });

const readJson = (path) => {
  if (!existsSync(path)) return null;
  try { return JSON.parse(readFileSync(path, 'utf8')); }
  catch { return null; }
};

const expectedCases = (projectDir) => {
  const body = readJson(join(projectDir, 'eval/cases.json'));
  if (!Array.isArray(body?.cases)) return [];
  if (body.cases.some((row) => !row || typeof row !== 'object' || typeof row.id !== 'string' || !row.id)) return [];
  const ids = body.cases.map((row) => row.id);
  if (!ids.length || ids.length !== new Set(ids).size) return [];
  if (CASES.some((row) => !ids.includes(row.id))) return [];
  return ids;
};

const escapeId = (id) => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const caseLines = (output, id) => output.split('\n').map((line) => line.trim())
  .filter((line) => new RegExp(`^(?:not )?ok \\d+ - ${escapeId(id)}(?:\\s|$)`).test(line));

const skippedLine = (line) => /#\s*(?:SKIP|TODO)\b/i.test(line);

const observeCases = (output, ids) => {
  const matched = ids.map((id) => ({ id, lines: caseLines(output, id) }));
  const claimed = matched.flatMap((row) => row.lines);
  const collision = claimed.length !== new Set(claimed).size;
  return matched.map((row) => {
    if (collision || row.lines.length !== 1 || skippedLine(row.lines[0])) return { id: row.id, ok: false, missing: true };
    return { id: row.id, ok: row.lines[0].startsWith('ok '), missing: false };
  });
};

const nativeFailed = (ran, output) => ran.status !== 0 || /(?:^|\n)not ok\b/.test(output);

const evidenceOf = (ids, observed, nativeOk = true) => {
  if (!ids.length) return unproven('missing expected cases');
  if (observed.some((row) => row.missing)) return unproven('missing case evidence');
  const failed = observed.filter((row) => row.ok !== true);
  if (failed.length || nativeOk !== true) {
    return { ok: false, verdict: 'FAIL', reason: failed.map((row) => row.id).join(',') || 'native run failed', cases: observed };
  }
  return { ok: true, verdict: 'PASS', reason: 'checks passed', cases: observed };
};

export function planEval({ capability }) {
  return {
    capability,
    cases: CASES.map((row) => ({ ...row })),
    rubric: { id: 'join.correctness.v1', pass: 'separate totals and zero-purchase row visible', fail: 'name join or dropped zero row' },
    writes: [],
  };
}

export function implementEval({ projectDir, capability }) {
  try {
    const files = [
      write(projectDir, 'eval/cases.json', `${JSON.stringify({ capability, cases: CASES }, null, 2)}\n`),
      write(projectDir, 'eval/check.test.mjs', CHECK),
    ];
    return { ok: true, files, modelCalls: 0 };
  } catch (error) {
    return { ok: false, verdict: 'FAIL', reason: error.message, files: [], modelCalls: 0 };
  }
}

const savedCase = (saved, id) => {
  const rows = saved.cases.filter((item) => item && item.id === id);
  if (rows.length !== 1) return { id, ok: false, missing: true };
  const row = rows[0];
  const typed = (row.ok === true || row.ok === false) && (row.missing === undefined || typeof row.missing === 'boolean');
  if (!typed || row.missing === true) return { id, ok: false, missing: true };
  return { id, ok: row.ok === true, missing: false };
};

const savedRowsOk = (cases) => cases.every((item) => item && typeof item === 'object' && typeof item.id === 'string');

const readResult = (projectDir) => {
  const ids = expectedCases(projectDir);
  const saved = readJson(join(projectDir, 'eval/result.json'));
  if (!saved || !Array.isArray(saved.cases) || typeof saved.ok !== 'boolean' || !savedRowsOk(saved.cases)) return unproven('missing evidence');
  if (saved.cases.length !== ids.length) return unproven('saved evidence is not one-to-one');
  const observed = ids.map((id) => savedCase(saved, id));
  const result = evidenceOf(ids, observed, saved.ok === true && saved.verdict === 'PASS');
  if (result.ok && (saved.ok !== true || saved.verdict !== 'PASS')) return unproven('saved evidence is inconsistent');
  return result;
};

export function runEval({ projectDir, requireEvidence = false, skipRun = false, save = false }) {
  if (skipRun) return requireEvidence ? readResult(projectDir) : unproven('run skipped');
  const ids = expectedCases(projectDir);
  if (!ids.length) return unproven('missing expected cases');
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT'));
  const ran = spawnSync(process.execPath, ['--test', '--test-reporter', 'tap', join(projectDir, 'eval/check.test.mjs')], { encoding: 'utf8', env });
  const output = `${ran.stdout}\n${ran.stderr}`;
  const result = evidenceOf(ids, observeCases(output, ids), nativeFailed(ran, output) !== true);
  if (save !== true) return result;
  try { write(projectDir, 'eval/result.json', `${JSON.stringify(result, null, 2)}\n`); }
  catch { return unproven('refusing to write through a linked path'); }
  return result;
}

const arg = (flag) => {
  const i = process.argv.indexOf(flag);
  return i > 0 ? process.argv[i + 1] : null;
};

const dispatch = ({ mode, projectDir, capability }) => {
  if (mode === 'plan') return planEval({ capability });
  if (mode === 'implement') return implementEval({ projectDir, capability });
  if (mode === 'run') {
    return runEval({
      projectDir,
      requireEvidence: process.argv.includes('--require-evidence'),
      skipRun: process.argv.includes('--skip-run'),
      save: process.argv.includes('--save'),
    });
  }
  return unproven('unknown mode');
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const mode = arg('--mode');
  const result = dispatch({ mode, projectDir: arg('--project'), capability: arg('--capability') ?? 'sql-join' });
  process.stdout.write(`${JSON.stringify(result)}\n`);
  process.exitCode = result.ok === false ? 1 : 0;
}
