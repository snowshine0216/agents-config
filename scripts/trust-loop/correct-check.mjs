// Correction routing & safeguard validator (G05, G1/G3).
// Routes each mistake class to the earliest effective layer; rejects prose-only fixes for executable defects.
export const SAFEGUARD_LAYERS = Object.freeze([
  'architecture', 'types', 'static-check', 'executable-test', 'model-or-runtime', 'prose',
]);

const isExecutable = defect => defect?.executable !== false;

export const routeCorrection = (defect) => {
  const { kind } = defect;
  if (!isExecutable(defect)) return { layer: 'prose', reason: 'judgment call that no executable tool can decide' };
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
  if (isExecutable(defect) && appliedLayer === 'prose') {
    problems.push('prose-only fix is rejected for an executable defect; choose architecture, types, static-check, executable-test, or model-or-runtime');
  }
  if (!SAFEGUARD_LAYERS.includes(appliedLayer)) problems.push(`unknown safeguard layer: ${appliedLayer}`);
  if (isExecutable(defect) && failedBeforeFix !== true) problems.push('must demonstrate failure on the broken behavior before repair');
  if (isExecutable(defect) && passedAfterFix !== true) problems.push('must demonstrate pass after repair');
  if (ledgerUpdated !== true) problems.push('correction ledger must link to the live enforcer');
  return { ok: problems.length === 0, problems };
};

export const validateCorrectionEvidence = ({ expectedIds = [], executed = [] } = {}) => {
  const problems = [];
  if (!Array.isArray(expectedIds) || !expectedIds.length || new Set(expectedIds).size !== expectedIds.length) {
    return { ok: false, problems: ['expectedIds must be a nonempty unique list'] };
  }
  if (!Array.isArray(executed)) return { ok: false, problems: ['executed checks must be an array'] };
  const seen = new Set();
  for (const row of executed) {
    const id = row?.id;
    if (typeof id !== 'string' || !id.trim()) { problems.push('executed check missing id'); continue; }
    if (seen.has(id)) problems.push(`duplicate check result: ${id}`);
    seen.add(id);
    if (row.status !== 'PASS' || row.ok !== true) problems.push(`check ${id}: requires PASS with literal boolean ok: true`);
    if (row.skipped !== false) problems.push(`check ${id}: skipped witness cannot count as passing`);
    if (row.expectedFailureMatch !== true) problems.push(`check ${id}: unrelated failure cannot count as witness kill`);
  }
  for (const id of expectedIds) {
    if (!seen.has(id)) problems.push(`missing required correction check: ${id}`);
  }
  return { ok: problems.length === 0, problems };
};
