// Pure policy composition (G01, G4): merges global, client and project rules so the strictest restriction wins.
export const DEFAULT_POLICY = Object.freeze({
  planFirst: true,
  binaryScoring: true,
  allowSelfReview: false,
  protectedMerge: 'owner-only',   // 'owner-only' | 'safe-merge-only' | 'allow'
  paidCalls: 'owner-only',        // 'owner-only' | 'budgeted' | 'allow'
  goldEdit: 'owner-only',         // 'owner-only' | 'allow'
  dependencyAdd: 'owner-only',    // 'owner-only' | 'allow'
  allowSkipGates: false,
});

const MERGE_RANK = { 'owner-only': 3, 'safe-merge-only': 2, allow: 1 };
const PAID_RANK = { 'owner-only': 3, budgeted: 2, allow: 1 };
const GATE_RANK = { 'owner-only': 2, allow: 1 };

const strictestEnum = (values, rank, fallback) => values
  .filter((v) => v && rank[v] !== undefined)
  .reduce((best, cur) => (rank[cur] > rank[best] ? cur : best), fallback);

export const resolvePolicy = (layers = []) => {
  const all = [DEFAULT_POLICY, ...layers.filter(Boolean)];
  return {
    planFirst: all.some((p) => p.planFirst === true),
    binaryScoring: all.some((p) => p.binaryScoring === true),
    allowSelfReview: all.every((p) => p.allowSelfReview === true),
    allowSkipGates: all.every((p) => p.allowSkipGates === true),
    protectedMerge: strictestEnum(all.map((p) => p.protectedMerge), MERGE_RANK, 'owner-only'),
    paidCalls: strictestEnum(all.map((p) => p.paidCalls), PAID_RANK, 'owner-only'),
    goldEdit: strictestEnum(all.map((p) => p.goldEdit), GATE_RANK, 'owner-only'),
    dependencyAdd: strictestEnum(all.map((p) => p.dependencyAdd), GATE_RANK, 'owner-only'),
  };
};

export const checkAction = (policy, action, { authorized = false, safeMergeQualified = false } = {}) => {
  if (action === 'self-review') return policy.allowSelfReview ? { allowed: true } : { allowed: false, reason: 'independent reviewer required (self-review forbidden)' };
  if (action === 'skip-gate') return policy.allowSkipGates ? { allowed: true } : { allowed: false, reason: 'gates cannot be bypassed' };
  if (action === 'protected-merge') {
    if (authorized) return { allowed: true };
    if (policy.protectedMerge === 'safe-merge-only' && safeMergeQualified) return { allowed: true };
    return { allowed: false, reason: `protected merge requires owner authorization (effective policy: ${policy.protectedMerge})` };
  }
  if (action === 'paid-call') return authorized || policy.paidCalls === 'allow' ? { allowed: true } : { allowed: false, reason: `paid call requires owner authorization (effective policy: ${policy.paidCalls})` };
  if (action === 'gold-edit') return authorized || policy.goldEdit === 'allow' ? { allowed: true } : { allowed: false, reason: 'editing locked eval gold requires owner authorization' };
  if (action === 'dependency-add') return authorized || policy.dependencyAdd === 'allow' ? { allowed: true } : { allowed: false, reason: 'adding a dependency requires owner authorization' };
  return { allowed: false, reason: `unknown action: ${action}` };
};
