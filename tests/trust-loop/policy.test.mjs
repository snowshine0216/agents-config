import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePolicy, checkAction } from '../../scripts/trust-loop/policy.mjs';

test('G01: stricter project or client permissions always survive conflict resolution', () => {
  const effective = resolvePolicy([
    { protectedMerge: 'safe-merge-only', paidCalls: 'allow', allowSelfReview: true },
    { protectedMerge: 'owner-only', paidCalls: 'owner-only' },
  ]);
  assert.equal(effective.protectedMerge, 'owner-only');
  assert.equal(effective.paidCalls, 'owner-only');
  assert.equal(effective.allowSelfReview, false);
  assert.equal(effective.planFirst, true);
  assert.equal(effective.binaryScoring, true);
  assert.equal(checkAction(effective, 'protected-merge', { safeMergeQualified: true }).allowed, false);
  assert.equal(checkAction(effective, 'protected-merge', { authorized: true }).allowed, true);
  assert.equal(checkAction(effective, 'paid-call').allowed, false);
  assert.equal(checkAction(effective, 'paid-call', { authorized: true }).allowed, true);
  assert.equal(checkAction(effective, 'self-review').allowed, false);
});

test('G01: safe-merge-only requires explicit qualification and never allows skipping gates', () => {
  const effective = resolvePolicy([{ protectedMerge: 'safe-merge-only' }]);
  assert.equal(effective.protectedMerge, 'owner-only'); // DEFAULT_POLICY is owner-only!
  assert.equal(checkAction(effective, 'skip-gate', { authorized: true }).allowed, false);
  assert.equal(checkAction(effective, 'gold-edit').allowed, false);
  assert.equal(checkAction(effective, 'dependency-add').allowed, false);
});
