// check-plan as a pure function: text in, verdict, problems, digest and summary out.
import { digestOf } from '../../templates/node/lib/canonical.mjs';
import { blockedJudges, ruleProblems } from './plan-rules.mjs';
import { planSpec } from './plan-schema.mjs';
import { planSummary } from './plan-summary.mjs';
import { isObject, problem } from './shape.mjs';

const MAX_DEPTH = 64;
const tooDeep = (value, left) => value !== null && typeof value === 'object'
  && (left === 0 || Object.values(value).some((v) => tooDeep(v, left - 1)));

const parse = (input) => {
  try { return { value: JSON.parse(input) }; } catch { return { error: 'is empty or not valid JSON' }; }
};

const unreadable = ({ value, error }) => {
  if (error) return error;
  if (!isObject(value) || value.schema !== 'eval-plan-v1') return 'has no known schema: expected eval-plan-v1';
  return tooDeep(value, MAX_DEPTH) ? `is nested more than ${MAX_DEPTH} levels` : null;
};

const result = (exit, problems, extra = {}) => ({ exit, problems, digest: null, blockedJudges: [], summary: '', plan: null, ...extra });

export const checkPlan = (input) => {
  const parsed = parse(input);
  const reason = unreadable(parsed);
  if (reason) return result(2, problem('', `the plan ${reason}`), { summary: `Plan not read: ${reason}` });
  const plan = parsed.value;
  const problems = [...planSpec(plan, ''), ...ruleProblems(plan)];
  if (problems.length) return result(1, problems, { summary: `Plan rejected: ${problems.length} problem(s)` });
  const blocked = blockedJudges(plan);
  return result(0, [], { digest: digestOf(plan), blockedJudges: blocked, summary: planSummary(plan, blocked), plan });
};
