// The verdict rules of contracts.md as a pure function of the loaded suite.
import { caseDrift, planDrift, rubricDrift } from './drift.mjs';
import { judgeTrust } from './judge.mjs';
import { latest, staleLabels } from './labels.mjs';
import { score } from './score.mjs';
import { byTrace, rootOf } from './traces.mjs';

// Result lines are untrusted: never convert one of their objects to text.
const show = (v) => (typeof v === 'string' || typeof v === 'number' ? v : '[not text]');
const keyOf = (testCase, failureMode, trial) => JSON.stringify([testCase, failureMode, trial].map(show));
const trials = (plan) => Array.from({ length: plan.trials }, (_, i) => i + 1);

export const expectedSet = (plan, cases) => cases.flatMap((c) => c.failureModes
  .filter((id) => plan.failureModes.some((m) => m.id === id))
  .flatMap((failureMode) => trials(plan).map((trial) => ({ case: c.id, failureMode, trial }))));

const assessOne = (suite, grouped, want) => {
  const own = grouped.get(keyOf(want.case, want.failureMode, want.trial)) ?? [];
  const mode = suite.plan.failureModes.find((m) => m.id === want.failureMode);
  const found = own.length === 1 ? score(suite, mode, own[0]) : { verdict: 'UNPROVEN',
    gaps: [{ kind: own.length ? 'duplicate' : 'missing', detail: `${own.length} results` }] };
  return { verdict: found.verdict, gaps: found.gaps.map((g) => ({ ...g, ...want })) };
};

const unknownGaps = (suite, keys) => [
  ...suite.results.filter((r) => !keys.has(keyOf(r.case, r.failureMode, r.trial))).map((r) => ({ kind: 'unknown-id',
    case: show(r.case), failureMode: show(r.failureMode), trial: show(r.trial), detail: 'no such case, failure mode and trial' })),
  ...suite.cases.flatMap((c) => c.failureModes.filter((id) => !suite.plan.failureModes.some((m) => m.id === id))
    .map((failureMode) => ({ kind: 'unknown-id', case: c.id, failureMode, detail: 'the case names an unknown failure mode' }))),
  ...suite.results.filter((r) => !['PASS', 'FAIL', 'UNPROVEN'].includes(r.verdict))
    .map((r) => ({ kind: 'unknown-verdict', case: show(r.case), detail: `verdict ${show(r.verdict)}` })),
];

const driftGaps = ({ plan, approved, cases, rubrics }) =>
  [...planDrift(plan, approved), ...caseDrift(plan, cases), ...rubricDrift(plan, rubrics)];

const suiteGaps = (suite) => [
  ...suite.plan.failureModes.filter((m) => !suite.cases.some((c) => c.failureModes.includes(m.id)))
    .map((m) => ({ kind: 'no-case', failureMode: m.id, detail: 'no case covers this failure mode' })),
  ...suite.plan.failureModes.flatMap((m) => (suite.rubrics.get(m.id)?.problems ?? ['the rubric file is missing'])
    .map((detail) => ({ kind: 'rubric-incomplete', failureMode: m.id, detail }))),
  ...staleLabels(suite.labels, suite.rubrics).map((l) => ({ kind: 'stale-label', failureMode: l.failureMode,
    detail: `label ${l.id} by ${l.labeler} uses version ${l.rubricVersion}` })),
];

const usageGaps = (suite) => suite.results.flatMap((r) => {
  const cost = r.usage?.cost;
  const unknown = r.mode === 'live' ? ['cost', 'latencyMs'].filter((k) => r.usage?.[k] === null) : [];
  const currency = cost && cost.currency !== suite.plan.ceilings.spend.currency ? cost.currency : null;
  return [
    ...unknown.map((k) => ({ kind: 'usage-unknown', case: show(r.case), detail: `${k} is null in a live run` })),
    ...(currency ? [{ kind: 'currency', case: show(r.case), detail: `cost in ${show(currency)} is not converted` }] : []),
  ];
});

const countProblem = (suite, mode) => {
  const want = suite.cases.flatMap((c) => trials(suite.plan).map((t) => `${c.id} ${t}`));
  const roots = [...suite.indexed[mode].values()].map(rootOf);
  const pairs = new Set(roots.map((r) => `${r?.case} ${r?.trial}`));
  if (roots.length !== want.length || !want.every((p) => pairs.has(p))) {
    return `${mode}: ${roots.length} traces for ${want.length} case and trial pairs`;
  }
  if (suite.plan.tracing.mode !== 'platform') return null;
  if (suite.traceCount === null) return 'platform mode needs --trace-count from an independent source';
  return suite.traceCount === roots.length ? null : `the independent count is ${suite.traceCount}, traces: ${roots.length}`;
};

const traceCountGaps = (suite) => [...new Set(suite.results.map((r) => r.mode))]
  .filter((mode) => mode === 'live' || mode === 'replay')
  .map((mode) => countProblem(suite, mode)).filter(Boolean)
  .map((detail) => ({ kind: 'trace-count', detail }));

// The judge settings named by results, with the trust computed for each.
const judges = (suite) => latest(suite.results.filter((r) => r.evaluator === 'judge'),
  (r) => JSON.stringify([r.failureMode, r.judge?.model, r.judge?.promptVersion])).map((r) => ({
  failureMode: r.failureMode, model: r.judge?.model, promptVersion: r.judge?.promptVersion,
  ...judgeTrust(suite.labels, suite.judges.get(r.failureMode) ?? [], { failureMode: r.failureMode,
    version: suite.rubrics.get(r.failureMode)?.version, model: r.judge?.model, promptVersion: r.judge?.promptVersion }),
}));

const verdictOf = (cases, counts, gaps) => {
  if (cases === 0) return { verdict: 'UNPROVEN', exit: 2 };
  if (counts.fail > 0) return { verdict: 'FAIL', exit: 1 };
  return gaps.length === 0 && counts.pass === counts.expected ? { verdict: 'PASS', exit: 0 } : { verdict: 'UNPROVEN', exit: 2 };
};

export const assess = (input) => {
  const suite = { ...input, indexed: { replay: byTrace(input.traces.replay), live: byTrace(input.traces.live) } };
  const expected = expectedSet(suite.plan, suite.cases);
  const grouped = suite.results.reduce((map, r) => {
    const key = keyOf(r.case, r.failureMode, r.trial);
    return map.set(key, [...(map.get(key) ?? []), r]);
  }, new Map());
  const scored = expected.map((want) => assessOne(suite, grouped, want));
  const keys = new Set(expected.map((w) => keyOf(w.case, w.failureMode, w.trial)));
  const gaps = [...scored.flatMap((s) => s.gaps), ...unknownGaps(suite, keys), ...driftGaps(suite), ...suiteGaps(suite),
    ...usageGaps(suite), ...traceCountGaps(suite)];
  const tally = (verdict) => scored.filter((s) => s.verdict === verdict).length;
  const counts = { expected: expected.length, pass: tally('PASS'), fail: tally('FAIL'), unproven: tally('UNPROVEN') };
  const modes = [...new Set(suite.results.map((r) => r.mode).filter((m) => m === 'live' || m === 'replay'))].sort();
  return { ...verdictOf(suite.cases.length, counts, gaps), run: suite.run, modes, counts, judges: judges(suite), gaps };
};
