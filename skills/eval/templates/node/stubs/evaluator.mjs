// Code check for one failure mode. Replace the body; see the rubric with the same name.
// Return { verdict: 'PASS' | 'FAIL' | 'UNPROVEN', reason }. Return UNPROVEN when evidence is missing.
// Add trace only if needed. Reading it makes PASS become UNPROVEN when any span dropped or truncated data.
// If omissions cannot affect this check, export const incompleteTraceReason = 'why'. The result shows it.
// Make any paid call through `call`, never directly. A judge also returns judge: { model, promptVersion, reasoning }.
export const evaluate = ({ testCase, output, call }) => ({
  verdict: 'UNPROVEN',
  reason: 'this evaluator is not written yet',
});
