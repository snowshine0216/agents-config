// Grade one case and trial: one result line for each failure mode the case lists.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { currentLabels, isBlocked, labelCounts } from './labels.mjs';
import { VERDICTS } from './results.mjs';

const unproven = (reason) => ({ verdict: 'UNPROVEN', reason });

const sum = (values) => (values.length && values.every((v) => Number.isFinite(v) && v >= 0)
  ? values.reduce((a, b) => a + b, 0) : null);

// A cost in another currency is passed through, never converted or added.
export const sumCost = (costs, currency) => {
  if (costs.some((c) => !Number.isFinite(c?.amount) || c.amount < 0 || !/^[A-Z]{3}$/.test(c.currency))) return null;
  return costs.find((c) => c.currency !== currency) ?? { amount: sum(costs.map((c) => c.amount)) ?? 0, currency };
};

export const sumTokens = (usages) => ({
  inputTokens: sum(usages.map((u) => u?.inputTokens)),
  outputTokens: sum(usages.map((u) => u?.outputTokens)),
});

// An evaluator that saw a failed request has no sound verdict, whatever it returns.
const watched = (call) => {
  let failed = false;
  const watch = async (request) => {
    try { return await call(request); } catch (error) {
      failed = true;
      throw error;
    }
  };
  return { call: watch, failed: () => failed };
};

const evaluateWith = async (root, mode, args) => {
  const requests = watched(args.call);
  try {
    const { evaluate } = await import(pathToFileURL(join(root, 'evaluators', `${mode.id}.mjs`)));
    const out = await evaluate({ ...args, call: requests.call });
    if (requests.failed()) return unproven('a request of the evaluator failed or was refused');
    if (!VERDICTS.includes(out?.verdict)) return unproven('the evaluator returned no valid verdict');
    const judge = mode.evaluator.type === 'judge' && out.judge ? { judge: out.judge } : {};
    return { verdict: out.verdict, reason: String(out.reason || 'no reason given'), ...judge };
  } catch (error) {
    return unproven(`the evaluator failed: ${error?.name ?? 'Error'}`);
  }
};

const gradeMode = (suite, mode, run) => {
  if (run.failure) return unproven(run.failure);
  if (mode.evaluator.type === 'human') return unproven('awaiting label');
  if (mode.evaluator.type === 'judge') {
    const version = suite.rubrics.get(mode.id)?.version;
    const counts = labelCounts(currentLabels(suite.labels, mode.id, version));
    if (isBlocked(counts)) return unproven(`blocked: ${counts.pass} PASS and ${counts.fail} FAIL labels, needs 20 of each`);
  }
  const { testCase, output, events, call } = run;
  return evaluateWith(suite.root, mode, { ...structuredClone({ testCase, output, trace: events }), call });
};

const line = (suite, mode, run, graded) => ({
  run: suite.run, case: run.testCase.id, failureMode: mode.id, trial: run.trial, ...graded,
  evaluator: mode.evaluator.type, rubricVersion: suite.rubrics.get(mode.id)?.version ?? 'unknown',
  trace: run.trace, mode: run.mode, versions: run.versions, usage: run.usage, at: new Date().toISOString(),
});

export const gradeCase = (suite, run) => suite.plan.failureModes
  .filter((m) => run.testCase.failureModes.includes(m.id))
  .reduce(async (done, mode) => {
    const lines = await done;
    return [...lines, line(suite, mode, run, await gradeMode(suite, mode, run))];
  }, Promise.resolve([]));

export const pairs = (suite) => suite.cases.flatMap((testCase) =>
  Array.from({ length: suite.plan.trials }, (_, i) => ({ testCase, trial: i + 1 })));
