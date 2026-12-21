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

export const mergeReassessment = (initialPlan, next, { intent, stayStopped, manualOnly, toExpectedStages }) => {
  const stages = mergeStages(initialPlan, next);
  return {
    ...initialPlan,
    intent,
    correctionProof: initialPlan.correctionProof === true || next.correctionProof,
    stopBeforeCode: stayStopped || next.stopBeforeCode,
    risks: uniq([...initialPlan.risks, ...next.risks]),
    autoSkills: uniq([...initialPlan.autoSkills, ...next.autoSkills])
      .filter((s) => !manualOnly.includes(s) && !(next.skillRejections ?? []).some((row) => row.name === s)),
    skillRejections: [...(initialPlan.skillRejections ?? []), ...next.skillRejections]
      .filter((r, i, all) => all.findIndex((o) => o.name === r.name) === i),
    requiredCheckClasses: uniq([...initialPlan.requiredCheckClasses, ...next.requiredCheckClasses]),
    stages,
    expectedStages: toExpectedStages(stages),
    ...(next.evalMode && !stayStopped ? evalPlanState(next.evalMode) : {}),
  };
};

export const reassessEvalPlan = (initialPlan, opts, deriveWorkflowPlan, merge) => {
  const { changedPaths, addedRisks, repoCapabilities, approveImplementation } = opts;
  const stayStopped = initialPlan.stopBeforeCode === true && approveImplementation !== true;
  const evalMode = stayStopped ? (initialPlan.evalMode ?? 'run') : nextEvalMode(initialPlan, approveImplementation);
  const next = deriveWorkflowPlan({
    prompt: '',
    intent: 'eval',
    evalMode,
    changedPaths,
    risks: [...initialPlan.risks, ...addedRisks],
    repoCapabilities,
  });
  return merge(initialPlan, next, { intent: 'eval', stayStopped });
};
