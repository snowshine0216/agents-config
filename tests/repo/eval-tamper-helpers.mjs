// A code-only suite with three cases whose clean replay is PASS.
import { join } from 'node:path';
import { addRecordings, examplePlan, jsonl, node, put, scaffolded, script } from './eval-suite-helpers.mjs';
import { read } from './eval-skill-helpers.mjs';

const CHECK = `export const evaluate = ({ output }) => {
  const sql = output?.sql ?? output?.raw;
  if (typeof sql !== 'string') return { verdict: 'UNPROVEN', reason: 'no sql' };
  return { verdict: sql.includes('o.id = c.id') ? 'FAIL' : 'PASS', reason: 'join condition' };
};
`;
const INPUT = { question: 'Revenue per region' };

export const threeCases = (edit = {}) => {
  const plan = examplePlan();
  const id = plan.failureModes[0].id;
  const hard = { id: 'hard-case', failureModes: [id], level: 'outcome', type: 'single-turn', source: 'real', input: INPUT, expected: { rows: [] } };
  return { ...plan, failureModes: [plan.failureModes[0]], controls: plan.controls.filter((c) => c.failureMode === id),
    cases: [...plan.cases.map((c) => ({ ...c, failureModes: [id] })), hard], ...edit };
};

const recording = (sql) => [
  { event: 'start', trace: 'rec-hard', span: 's1', parent: null, kind: 'request', name: 'generate-sql', case: 'hard-case', trial: 1,
    at: '2026-12-22T08:00:00Z', input: INPUT, versions: { code: 'c', prompt: 'p', model: 'm', settings: 's' } },
  { event: 'end', trace: 'rec-hard', span: 's1', status: 'ok', at: '2026-12-22T08:00:01Z', output: { sql } },
];

export const approve = (t, plan) => scaffolded(t, plan, script('check-plan.mjs', [], { input: JSON.stringify(plan) }).json.digest);

export const passing = (t, { hardSql = 'SELECT region FROM orders', plan = threeCases() } = {}) => {
  const project = approve(t, plan);
  addRecordings(project);
  const path = 'evals/recordings/base.jsonl';
  put(project, path, read(join(project, path)) + jsonl(recording(hardSql)));
  put(project, 'evals/evaluators/wrong-join.mjs', CHECK);
  return project;
};

export const editLines = (project, path, edit) =>
  put(project, path, jsonl(edit(read(join(project, path)).trim().split('\n').map((l) => JSON.parse(l)))));
export const editJson = (project, path, edit) => put(project, path, JSON.stringify(edit(JSON.parse(read(join(project, path))))));

let runs = 0;
export const replayReport = (project) => {
  runs += 1;
  const run = `replay-${runs}`;
  node(join(project, 'evals/run.mjs'), ['--run', run], { cwd: project });
  return node(join(project, 'evals/report.mjs'), ['--run', run], { cwd: project });
};
