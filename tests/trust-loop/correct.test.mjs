import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { routeCorrection, validateCorrectionFix } from '../../scripts/trust-loop/correct-check.mjs';

test('G05: routes historical corrections to earliest effective layer and rejects prose-only fix for executable defects', () => {
  assert.equal(routeCorrection({ kind: 'duplicate-owner' }).layer, 'architecture');
  assert.equal(routeCorrection({ kind: 'invalid-state' }).layer, 'types');
  assert.equal(routeCorrection({ kind: 'boundary-leak' }).layer, 'static-check');
  assert.equal(routeCorrection({ kind: 'concurrency-or-lifecycle' }).layer, 'model-or-runtime');
  assert.equal(routeCorrection({ kind: 'tone', executable: false }).layer, 'prose');

  const proseOnCode = validateCorrectionFix({
    defect: { id: 'R14', executable: true },
    appliedLayer: 'prose',
    failedBeforeFix: false,
    passedAfterFix: true,
    ledgerUpdated: true,
  });
  assert.equal(proseOnCode.ok, false);
  assert.ok(proseOnCode.problems.some((p) => p.includes('prose-only')));

  const good = validateCorrectionFix({
    defect: { id: 'R14', executable: true },
    appliedLayer: 'executable-test',
    failedBeforeFix: true,
    passedAfterFix: true,
    ledgerUpdated: true,
  });
  assert.equal(good.ok, true);
  const skill = readFileSync(new URL('../../skills/correct/SKILL.md', import.meta.url), 'utf8');
  assert.match(skill, /prose-only update is never sufficient/i);
});
