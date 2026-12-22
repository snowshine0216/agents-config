// Edits made after approval must never turn a suite green.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { node, put, script } from './eval-suite-helpers.mjs';
import { editJson, editLines, passing, replayReport } from './eval-tamper-helpers.mjs';
import { read } from './eval-skill-helpers.mjs';

const kinds = (report) => report.json.gaps.map((g) => g.kind);
const checkSuite = (project) => script('check-suite.mjs', ['--project', project]);
const isHard = (row) => row.id === 'hard-case' || row.case === 'hard-case' || row.trace === 'rec-hard';
const onRubric = (from, to) => (project) => {
  const path = 'evals/rubrics/wrong-join.md';
  const text = read(join(project, path));
  assert.ok(text.includes(from), from);
  put(project, path, text.replace(from, to));
};
const removeHardCase = (project) => {
  editLines(project, 'evals/cases.jsonl', (rows) => rows.filter((r) => !isHard(r)));
  editLines(project, 'evals/recordings/base.jsonl', (rows) => rows.filter((r) => !isHard(r)));
};
const onCase = (edit) => (project) => editLines(project, 'evals/cases.jsonl', (rows) => rows.map((r) => (r.id === 'hard-case' ? edit(r) : r)));
const onControls = (edit) => (project) => editLines(project, 'evals/controls/wrong-join.jsonl', edit);
const widen = (project) => editJson(project, 'evals/plan.json', (p) => ({ ...p, ceilings: { ...p.ceilings, spend: { amount: 500, currency: 'USD' }, calls: 100 } }));
const swap = (project) => editLines(project, 'evals/recordings/base.jsonl', (rows) => rows.map((r) => {
  const other = { 'revenue-by-customer': 'hard-case', 'hard-case': 'revenue-by-customer' }[r.case];
  return other ? { ...r, case: other } : r;
}));

test('the untouched suite passes both checks, also with an added case and control', (t) => {
  const project = passing(t);
  assert.equal(replayReport(project).json.verdict, 'PASS');
  assert.equal(checkSuite(project).json.verdict, 'PASS', checkSuite(project).stdout);
  editLines(project, 'evals/cases.jsonl', (rows) => [...rows, { ...rows[0], id: 'regression' }]);
  editLines(project, 'evals/recordings/base.jsonl', (rows) => [...rows, ...rows.filter((r) => r.trace === 'rec-revenue-1').map((r) => ({ ...r, trace: 'rec-regression', ...(r.case ? { case: 'regression' } : {}) }))]);
  onControls((rows) => [...rows, { ...rows[0], id: 'another-bad-one' }])(project);
  assert.equal(replayReport(project).json.verdict, 'PASS');
  assert.equal(checkSuite(project).json.verdict, 'PASS', checkSuite(project).stdout);
});

test('deleting a failing case and its recording does not turn FAIL into PASS', (t) => {
  const project = passing(t, { hardSql: 'SELECT 1 FROM orders o JOIN customers c ON o.id = c.id' });
  assert.equal(replayReport(project).json.verdict, 'FAIL');
  removeHardCase(project);
  const report = replayReport(project);
  assert.deepEqual([report.code, report.json.verdict], [2, 'UNPROVEN']);
  assert.ok(report.json.gaps.some((g) => g.kind === 'case-drift' && g.case === 'hard-case'));
  assert.equal(checkSuite(project).json.verdict, 'FAIL');
});

const DRIFTS = [
  ['a deleted case', removeHardCase, 'case-drift', true],
  ['changed expected data', onCase((c) => ({ ...c, expected: { rows: [['x', 1]] } })), 'case-drift', true],
  ['changed case input', onCase((c) => ({ ...c, input: { question: 'Something easier' } })), 'case-drift', true],
  ['a wider budget', widen, 'plan-drift', true],
  ['a lost approval record', (p) => rmSync(join(p, 'evals/approved.json')), 'plan-drift', true],
  ['a weaker PASS rule at the same version', onRubric('Returned rows equal the reference rows', 'Any rows'), 'rubric-drift', true],
  ['a dropped edge case at the same version', onRubric('- Row order matters only when the question asks for a ranking', ''), 'rubric-drift', true],
  ['another example at the same version', onRubric('Joins on the wrong column', 'Acceptable'), 'rubric-drift', true],
  ...['0.0', '00.1'].map((version) => [`a weaker rule under version ${version}`, (p) => {
    onRubric('Returned rows equal the reference rows', 'Any rows')(p);
    onRubric('- Version: 0.1', `- Version: ${version}`)(p);
  }, 'rubric-drift', true]),
  ['another evaluator type in the rubric', onRubric('- Evaluator: code', '- Evaluator: human'), 'rubric-incomplete', true],
  ['recordings swapped between cases', swap, 'trace-input', false],
];

for (const [name, drift, kind, suiteFails] of DRIFTS) {
  test(`is no longer PASS after ${name}`, (t) => {
    const project = passing(t);
    drift(project);
    const report = replayReport(project);
    assert.notEqual(report.json.verdict, 'PASS', report.stdout);
    assert.ok(kinds(report).includes(kind), `${kind}: ${kinds(report)}`);
    if (suiteFails) assert.equal(checkSuite(project).json.verdict, 'FAIL', checkSuite(project).stdout);
  });
}

const CONTROLS = [
  ['removed', (rows) => rows.slice(1)],
  ['changed', (rows) => [{ ...rows[0], output: { sql: 'SELECT o.id = c.id, 2' } }, ...rows.slice(1)]],
];
for (const [name, edit] of CONTROLS) {
  test(`check-suite fails when an approved control is ${name}`, (t) => {
    const project = passing(t);
    onControls((rows) => [...edit(rows), { ...rows[0], id: 'spare' }])(project);
    const r = checkSuite(project);
    assert.equal(r.json.verdict, 'FAIL');
    assert.match(JSON.stringify(r.json.checks.filter((c) => c.status === 'failed')), /join-on-order-id/);
  });
}

for (const [name, edit] of [['the budget was widened', widen], ['the approval record is gone', (p) => rmSync(join(p, 'evals/approved.json'))]]) {
  test(`live mode refuses before loading the adapter when ${name}`, (t) => {
    const project = passing(t);
    edit(project);
    put(project, 'evals/adapter.mjs', `import { writeFileSync } from 'node:fs';\nwriteFileSync('loaded.log', 'x');\n`);
    const r = node(join(project, 'evals/run.mjs'), ['--live', '--run', 'paid'], { cwd: project });
    assert.equal(r.code, 2);
    assert.match(r.stdout, /approved/);
    assert.throws(() => read(join(project, 'loaded.log')));
    assert.throws(() => read(join(project, 'evals/results/paid.jsonl')));
  });
}

test('a replay says it graded recorded outputs, not the current code', (t) => {
  const report = replayReport(passing(t));
  assert.deepEqual(report.json.modes, ['replay']);
  assert.match(report.json.summary, /Mode: replay\n.*graded recorded outputs, not the current code\./s);
});
