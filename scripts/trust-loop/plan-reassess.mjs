// Widen an accepted workflow plan without dropping earlier requirements.
import { STAGES } from './report.mjs';
import { evalPlanState, nextEvalMode } from './eval-plan.mjs';

const DECISION_RANK = { required: 4, 'pending-authority': 3, optional: 2, excluded: 1 };
const uniq = (list) => [...new Set(list.filter(Boolean))];

const mergeStages = (initialPlan, next) => Object.fromEntries(STAGES.map((s) => {
  const a = initialPlan.stages[s];
  const b = next.stages[s];
  const decision = DECISION_RANK[b.decision] > DECISION_RANK[a.decision] ? b.decision : a.decision;
  const checks = uniq([...(a.checks ?? []), ...(b.checks ?? [])]);
  const reason = decision === b.decision && b.decision !== a.decision ? b.reason : a.reason;
  return [s, { decision, checks, reason }];
}));

const mergedRejections = (initialPlan, next) => [...(initialPlan.skillRejections ?? []), ...(next.skillRejections ?? [])]
  .filter((row, i, all) => all.findIndex((other) => other.name === row.name) === i);

export const mergeReassessment = (initialPlan, next, { intent, stayStopped, manualOnly, toExpectedStages }) => {
  const stages = mergeStages(initialPlan, next);
  const skillRejections = mergedRejections(initialPlan, next);
  return {
    ...initialPlan,
    intent,
    correctionProof: initialPlan.correctionProof === true || next.correctionProof,
    stopBeforeCode: stayStopped || next.stopBeforeCode,
    risks: uniq([...initialPlan.risks, ...next.risks]),
    autoSkills: uniq([...initialPlan.autoSkills, ...next.autoSkills])
      .filter((s) => !manualOnly.includes(s) && !skillRejections.some((row) => row.name === s)),
    skillRejections,
    requiredCheckClasses: uniq([...initialPlan.requiredCheckClasses, ...next.requiredCheckClasses]),
    stages,
    expectedStages: toExpectedStages(stages),
    ...(next.evalMode ? evalPlanState(next.evalMode) : {}),
  };
};

export const reassessEvalPlan = (initialPlan, opts, deriveWorkflowPlan, merge) => {
  const { changedPaths, addedRisks, repoCapabilities, approveImplementation, forceStop = false, forceRun = false } = opts;
  const stayStopped = forceStop || forceRun || (initialPlan.stopBeforeCode === true && approveImplementation !== true);
  const keptMode = stayStopped ? (initialPlan.evalMode ?? 'run') : nextEvalMode(initialPlan, approveImplementation);
  const evalMode = forceStop ? 'plan' : (forceRun ? 'run' : keptMode);
  const next = deriveWorkflowPlan({
    prompt: '',
    intent: 'eval',
    evalMode,
    changedPaths,
    risks: [...initialPlan.risks, ...addedRisks],
    repoCapabilities,
  });
  const merged = merge(initialPlan, next, { intent: 'eval', stayStopped });
  return forceStop || forceRun ? { ...merged, ...evalPlanState(evalMode) } : merged;
};
