// Eval-route skill selection and reassessment. Hidden eval stays named unless registration blocks it.
import { evalStopsBeforeCode, evalWritesAllowed } from './eval-classify.mjs';

const BLOCKED = new Set(['disabled', 'retired', 'invalid', 'ambiguous']);

export const evalSkillChoice = (repo = {}) => {
  const status = repo.skillCatalog?.eval?.status;
  if (status && BLOCKED.has(status)) return { select: false, rejection: { name: 'eval', reason: status } };
  return { select: true, rejection: null };
};

export const nextEvalMode = (initialPlan, approveImplementation) => {
  if (approveImplementation === true && initialPlan.stopBeforeCode === true) return 'implement';
  return initialPlan.evalMode ?? 'run';
};

export const evalCommand = (mode) => {
  const suiteMode = mode === 'implement' || mode === 'run' ? mode : 'plan';
  return `node ~/.agents/scripts/eval/suite.mjs --mode ${suiteMode} --project .`;
};

export const evalPlanState = (mode) => ({
  evalMode: mode,
  writesAllowed: evalWritesAllowed(mode),
  stopBeforeCode: evalStopsBeforeCode(mode),
  commands: [evalCommand(mode)],
});
