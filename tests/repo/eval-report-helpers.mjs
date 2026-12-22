// In-memory suite for the report rules, built from the contracts.md examples.
import { join } from 'node:path';
import { LIB, exampleLines, examplePlan } from './eval-suite-helpers.mjs';

export const { assess } = await import(join(LIB, 'assess.mjs'));
const { digestOf } = await import(join(LIB, 'canonical.mjs'));
export const JUDGE = 'note-contradicts-sql';

export const suite = (edit = () => {}) => {
  const plan = examplePlan();
  const rubrics = new Map(plan.failureModes.map((m) => [m.id, { version: '0.1', problems: [] }]));
  const data = { plan, rubrics, cases: exampleLines('cases'), run: 'r1', results: exampleLines('results'),
    traces: { replay: exampleLines('recordings'), live: [] }, labels: [], judges: new Map(), traceCount: null };
  trust(data);
  edit(data);
  // Approval covers the plan as the test built it, unless the test says otherwise.
  return { approved: digestOf(data.plan), ...data };
};

// 100 labelled test traces and a judge that agrees with all of them.
export const trust = (data, { pass = 50, fail = 50, split = 'test', judged = (label) => label } = {}) => {
  const rows = Array.from({ length: pass + fail }, (_, i) => ({ trace: `lab-${i}`, label: i < pass ? 'PASS' : 'FAIL' }));
  data.labels = rows.map((r, i) => ({ id: `l-${i}`, trace: r.trace, failureMode: JUDGE, labeler: 'owner', label: r.label, note: 'n',
    rubricVersion: '0.1', split, at: '2026-12-22T10:00:00Z' }));
  data.judges = new Map([[JUDGE, rows.map((r) => ({ trace: r.trace, split, verdict: judged(r.label), reasoning: 'r',
    model: 'judge-model-2026-10-01', promptVersion: '1', rubricVersion: '0.1', at: '2026-12-22T11:00:00Z' }))]]);
  return data;
};

export const kinds = (report) => [...new Set(report.gaps.map((g) => g.kind))].sort();
export const label = (extra) => ({ id: 'h1', trace: 'rec-revenue-1', failureMode: JUDGE, labeler: 'owner', label: 'PASS',
  note: 'n', rubricVersion: '0.1', at: '2026-12-22T10:00:00Z', ...extra });
