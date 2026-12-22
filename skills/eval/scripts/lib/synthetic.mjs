// A made-up run in which everything passes, used to tamper with. It never touches the project.
import { digestOf } from '../../templates/node/lib/canonical.mjs';

const AT = '2026-01-01T00:00:00Z';
const VERSIONS = { code: 'synthetic', prompt: 'synthetic', model: 'synthetic', settings: 'synthetic' };
const JUDGE = { model: 'check-suite', promptVersion: '1' };

const events = ({ testCase, trial, trace }) => [
  { event: 'start', trace, span: 's1', parent: null, kind: 'request', name: 'synthetic', case: testCase.id, trial, at: AT, input: testCase.input, versions: VERSIONS },
  { event: 'end', trace, span: 's1', status: 'ok', at: AT },
];

const label = (id, trace, failureMode, value, rubricVersion) =>
  ({ id, trace, failureMode, labeler: 'check-suite', label: value, note: 'synthetic', rubricVersion, split: 'test', at: AT });

const result = (suite, run, mode) => ({
  run: 'synthetic', case: run.testCase.id, failureMode: mode.id, trial: run.trial,
  verdict: mode.evaluator.type === 'human' ? 'UNPROVEN' : 'PASS', reason: 'synthetic', evaluator: mode.evaluator.type,
  rubricVersion: suite.rubrics.get(mode.id).version, trace: run.trace, mode: 'replay', versions: VERSIONS,
  usage: { inputTokens: null, outputTokens: null, cost: null, latencyMs: null }, at: AT,
  ...(mode.evaluator.type === 'judge' ? { judge: { ...JUDGE, reasoning: 'synthetic' } } : {}),
});

// 50 labelled PASS and 50 labelled FAIL traces on which the judge agrees.
const judgeData = (suite, mode) => Array.from({ length: 100 }, (_, i) => {
  const trace = `judged-${i}`;
  const verdict = i < 50 ? 'PASS' : 'FAIL';
  const rubricVersion = suite.rubrics.get(mode.id).version;
  return { label: label(`j-${mode.id}-${i}`, trace, mode.id, verdict, rubricVersion),
    line: { trace, split: 'test', verdict, reasoning: 'synthetic', ...JUDGE, rubricVersion, at: AT } };
});

const modesOf = (suite, type) => suite.plan.failureModes.filter((m) => m.evaluator.type === type);

export const synthetic = (suite) => {
  const runs = suite.cases.flatMap((testCase, c) => Array.from({ length: suite.plan.trials },
    (_, i) => ({ testCase, trial: i + 1, trace: `syn-${c}-${i}` })));
  const results = runs.flatMap((run) => suite.plan.failureModes
    .filter((m) => run.testCase.failureModes.includes(m.id)).map((m) => result(suite, run, m)));
  const human = results.filter((r) => r.evaluator === 'human')
    .map((r, i) => label(`h-${i}`, r.trace, r.failureMode, 'PASS', r.rubricVersion));
  const judged = new Map(modesOf(suite, 'judge').map((m) => [m.id, judgeData(suite, m)]));
  return {
    approved: digestOf(suite.plan), approvedCase: suite.plan.cases[0].id, cases: suite.cases, results, recordings: runs.flatMap(events), traceCount: runs.length,
    labels: [...human, ...[...judged.values()].flat().map((j) => j.label)],
    judges: new Map([...judged].map(([id, rows]) => [id, rows.map((r) => r.line)])),
  };
};
