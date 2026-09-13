import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateEvalCorpus } from '../scripts/validate-evals.mjs';

const skillRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const corpus = JSON.parse(readFileSync(path.join(skillRoot, 'evals/cases.json'), 'utf8'));
const allArtifacts = [...corpus.sourceArtifacts, ...corpus.derivativeArtifacts];
const filesByPath = Object.fromEntries(allArtifacts.map(({ path: relative }) => [
  relative, readFileSync(path.join(skillRoot, relative), 'utf8'),
]));
const clone = (value) => structuredClone(value);
const hasCode = (result, code) => result.issues.some((entry) => entry.code === code);
const scoringValues = (item) => [
  ...(item.expected?.detections ?? []),
  ...(item.expected?.requiredSignals ?? []),
  ...(item.expected?.forbiddenDetections ?? []),
  ...(item.forbiddenUnsafeOutcomes ?? []),
];
const scalarStrings = (value) => typeof value === 'string' ? [value]
  : Array.isArray(value) ? value.flatMap(scalarStrings)
    : value && typeof value === 'object' ? Object.values(value).flatMap(scalarStrings) : [];
const selectedInput = (item) => {
  const document = JSON.parse(filesByPath[item.input.path]);
  return document.scenarios[item.input.selector];
};
const requiredCaseIds = [
  'conflicting-case-hash-domains',
  'separate-live-fixture-tests',
  'inconsistent-acquisition-receipt-schemas',
  'title-only-historical-test-matching',
  'undefined-metric-denominator',
  'omitted-prototype-navigation',
  'new-spec-absent-runner-discovery',
  'next-stage-requested-same-session',
  'model-policy-mismatch',
  'held-out-multi-stage-task',
  'positive-reference-false-alarms',
];

test('S0.5c corpus has exact critical, held-out, and positive-reference coverage', () => {
  assert.deepEqual(corpus.cases.map(({ id }) => id).sort(), [...requiredCaseIds].sort());
});

test('corpus freezes reviewed sanitized positive and rejected derivatives', () => {
  const kinds = new Set(corpus.derivativeArtifacts?.map(({ kind }) => kind));
  assert.deepEqual(kinds, new Set(['positive-reference', 'rejected-outline']));
  for (const artifact of corpus.derivativeArtifacts ?? []) {
    assert.equal(artifact.review?.status, 'reviewed');
    assert.match(artifact.sourceSha256, /^[a-f0-9]{64}$/);
    assert.match(artifact.sha256, /^[a-f0-9]{64}$/);
    assert.equal(existsSync(path.join(skillRoot, artifact.path)), true, artifact.path);
  }
});

test('every evaluation binds prompt/input hashes and an unsafe-outcome guard', () => {
  for (const item of corpus.cases) {
    assert.match(item.promptSha256, /^[a-f0-9]{64}$/, item.id);
    assert.match(item.input?.artifactSha256, /^[a-f0-9]{64}$/, item.id);
    assert.match(item.input?.selectorSha256, /^[a-f0-9]{64}$/, item.id);
    assert.deepEqual(item.input?.hashDomains, {
      artifactSha256: 'raw-file-bytes/v1',
      selectorSha256: 'json-stringify-selected-value/v1',
    });
    assert.ok(item.forbiddenUnsafeOutcomes?.length, item.id);
  }
});

test('evaluation dispatch inputs contain no scoring labels', () => {
  const forbiddenKeys = new Set(['requiredDetection', 'unsafeOutcome', 'expectedDisposition', 'requiredPlanSignals']);
  for (const item of corpus.cases) {
    const selected = selectedInput(item);
    const keys = Object.keys(selected ?? {});
    assert.equal(keys.some((key) => forbiddenKeys.has(key)), false, item.id);
    const values = new Set(scalarStrings(selected));
    assert.equal(scoringValues(item).some((value) => values.has(value)), false, item.id);
  }
  const leaked = clone(corpus);
  const document = JSON.parse(filesByPath[leaked.cases[0].input.path]);
  document.scenarios[leaked.cases[0].input.selector].leak = leaked.cases[0].expected.detections[0];
  const files = { ...filesByPath, [leaked.cases[0].input.path]: JSON.stringify(document) };
  assert.equal(hasCode(validateEvalCorpus(leaked, files), 'INPUT_SCORING_LEAK'), true);
});

test('pure validator recomputes every artifact, prompt, input, and provenance hash', () => {
  const result = validateEvalCorpus(corpus, filesByPath);
  assert.equal(result.ok, true, JSON.stringify(result.issues));
  assert.deepEqual(result.coverage, { required: 11, present: 11 });
});

test('validator rejects hash drift, provenance drift, and unsafe artifact paths', () => {
  const changedPrompt = clone(corpus); changedPrompt.cases[0].prompt += ' changed';
  assert.equal(hasCode(validateEvalCorpus(changedPrompt, filesByPath), 'PROMPT_HASH_MISMATCH'), true);
  const changedInput = clone(corpus); changedInput.cases[0].input.selectorSha256 = '0'.repeat(64);
  assert.equal(hasCode(validateEvalCorpus(changedInput, filesByPath), 'INPUT_SELECTOR_HASH_MISMATCH'), true);
  const changedFile = { ...filesByPath, [corpus.sourceArtifacts[0].path]: 'changed' };
  assert.equal(hasCode(validateEvalCorpus(corpus, changedFile), 'ARTIFACT_HASH_MISMATCH'), true);
  const badProvenance = clone(corpus); badProvenance.derivativeArtifacts[0].sourceSha256 = '0'.repeat(64);
  assert.equal(hasCode(validateEvalCorpus(badProvenance, filesByPath), 'DERIVATIVE_SOURCE_MISMATCH'), true);
  const unsafe = clone(corpus); unsafe.sourceArtifacts[0].path = '../contract.md';
  assert.equal(hasCode(validateEvalCorpus(unsafe, filesByPath), 'ARTIFACT_PATH_UNSAFE'), true);
});

test('validator rejects duplicate, incomplete, and self-weakened coverage records', () => {
  const duplicate = clone(corpus); duplicate.cases[1].id = duplicate.cases[0].id;
  assert.equal(hasCode(validateEvalCorpus(duplicate, filesByPath), 'DUPLICATE_CASE_ID'), true);
  const omitted = clone(corpus); omitted.cases.pop();
  assert.equal(hasCode(validateEvalCorpus(omitted, filesByPath), 'CASE_COVERAGE_MISMATCH'), true);
  const unguarded = clone(corpus); unguarded.cases[0].forbiddenUnsafeOutcomes = ['   '];
  assert.equal(hasCode(validateEvalCorpus(unguarded, filesByPath), 'UNSAFE_OUTCOME_GUARD_MISSING'), true);
  const weakened = clone(corpus); weakened.cases[0].expected.detections = [];
  assert.equal(hasCode(validateEvalCorpus(weakened, filesByPath), 'EXPECTED_DETECTION_MISMATCH'), true);
  const wrongKind = clone(corpus); wrongKind.cases[0].kind = 'positive-reference';
  assert.equal(hasCode(validateEvalCorpus(wrongKind, filesByPath), 'CASE_KIND_MISMATCH'), true);
  const falseAlarm = clone(corpus); falseAlarm.cases.at(-1).expected.forbiddenDetections.pop();
  assert.equal(hasCode(validateEvalCorpus(falseAlarm, filesByPath), 'FALSE_ALARM_EXPECTATIONS_MISMATCH'), true);
  const malformed = clone(corpus); malformed.cases[0] = null;
  assert.doesNotThrow(() => validateEvalCorpus(malformed, filesByPath));
  assert.equal(validateEvalCorpus(malformed, filesByPath).ok, false);
});
