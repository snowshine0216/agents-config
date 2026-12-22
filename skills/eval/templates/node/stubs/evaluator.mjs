// Code check for one failure mode. Replace the body; see the rubric with the same name.
// Return { verdict: 'PASS' | 'FAIL' | 'UNPROVEN', reason }. Return UNPROVEN when evidence is missing.
// A recorded span with `dropped` or `truncated` is incomplete: return UNPROVEN if the rule needs what is missing.
// Make any paid call through `call`, never directly. A judge also returns judge: { model, promptVersion, reasoning }.
export const evaluate = ({ testCase, output, trace, call }) => ({
  verdict: 'UNPROVEN',
  reason: 'this evaluator is not written yet',
});
