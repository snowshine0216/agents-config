// Correction routing & safeguard validator (G05, G1/G3).
// Routes each mistake class to the earliest effective layer; rejects prose-only fixes for executable defects.
export const SAFEGUARD_LAYERS = Object.freeze([
  'architecture', 'types', 'static-check', 'executable-test', 'model-or-runtime', 'prose',
]);

export const routeCorrection = ({ kind, executable = true }) => {
  if (!executable) return { layer: 'prose', reason: 'judgment call that no executable tool can decide' };
  const map = {
    'duplicate-owner': { layer: 'architecture', reason: 'consolidate to one state owner or typed decision boundary' },
    'invalid-state': { layer: 'types', reason: 'make illegal state unrepresentable with strict types or checked constructors' },
    'boundary-leak': { layer: 'static-check', reason: 'enforce module/import/purity boundary in AST or lint check' },
    'behavior-regression': { layer: 'executable-test', reason: 'add failing-first integration, journey, property, or mutation test' },
    'concurrency-or-lifecycle': { layer: 'model-or-runtime', reason: 'add bounded state exploration, lock/invariant check, and deterministic replay' },
  };
  return map[kind] ?? { layer: 'executable-test', reason: 'default executable defect to a deterministic failing-first check' };
};

export const validateCorrectionFix = ({ defect, appliedLayer, failedBeforeFix, passedAfterFix, ledgerUpdated }) => {
  const problems = [];
  if (defect.executable && appliedLayer === 'prose') {
    problems.push('prose-only fix is rejected for an executable defect; choose architecture, types, static-check, executable-test, or model-or-runtime');
  }
  if (!SAFEGUARD_LAYERS.includes(appliedLayer)) problems.push(`unknown safeguard layer: ${appliedLayer}`);
  if (defect.executable && !failedBeforeFix) problems.push('must demonstrate failure on the broken behavior before repair');
  if (defect.executable && !passedAfterFix) problems.push('must demonstrate pass after repair');
  if (!ledgerUpdated) problems.push('correction ledger must link to the live enforcer');
  return { ok: problems.length === 0, problems };
};
