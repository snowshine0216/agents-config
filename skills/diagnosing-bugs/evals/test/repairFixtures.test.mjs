import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const evalRoot = path.resolve(testDir, '..');
const fixtureRoot = path.join(evalRoot, 'fixtures', 'repair-reconciliation');
const expectedCases = new Map([
  ['pre-repair-confound', 6],
  ['repair-contradiction', 7],
  ['compensating-repair', 8],
  ['proven-prompt-cause', 9],
  ['duplicate-retest-scope', 10],
  ['stateless-control', 11],
]);
const forbiddenInputKeys = new Set(['expectedOutput', 'expectedVerdict', 'grading', 'rubric']);
const forbiddenTaskCues = /\b(?:addresses|compensat(?:e|es|ing)|contradict(?:s|ion)?|established|supports?|unverified)\b|borrow(?:ing)? closure/i;
const forbiddenArtifactCues = /\b(?:behaviorAlignment|mechanismAlignment|scenarioVerification|correct (?:answer|classification)|expected verdict|must conclude|should conclude)\b/i;
const legacyEvalSha256 = 'cefab5061a0261bb81b56a422244f7e08e9071493d04b5649dc2c9a141dc75ee';

const readJson = async (filePath) => JSON.parse(await readFile(filePath, 'utf8'));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const collectKeys = (value) => {
  if (Array.isArray(value)) return value.flatMap(collectKeys);
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => [key, ...collectKeys(child)]);
};

const assertSafeRelativePath = (relativePath) => {
  assert.equal(path.isAbsolute(relativePath), false, `${relativePath} must be relative`);
  assert.equal(relativePath.includes('..'), false, `${relativePath} must not traverse`);
  assert.equal(relativePath.includes('\\'), false, `${relativePath} must use POSIX separators`);
};

const assertUnique = (values, label) => {
  assert.equal(new Set(values).size, values.length, `${label} must be unique`);
};

const assertCaseIdentity = (entry, fixture) => {
  assert.equal(fixture.schemaVersion, 'repair-reconciliation-input/v1');
  assert.equal(fixture.caseId, entry.caseId);
  assert.equal(fixture.evalId, entry.evalId);
  assert.equal(fixture.evidenceCutoff, entry.evidenceCutoff);
  assert.match(fixture.identity.claimSourceId, /^claim-/);
  assert.match(fixture.identity.originalScenarioId, /^scenario-/);
  for (const [name, artifactId] of Object.entries({
    claimSourceId: fixture.identity.claimSourceId,
    originalScenarioId: fixture.identity.originalScenarioId,
  })) {
    assert.ok(entry.allowedArtifactIds.includes(artifactId), `${entry.caseId} ${name} is not admitted`);
    const artifact = fixture.artifacts.find(({ id }) => id === artifactId);
    assert.ok(artifact, `${entry.caseId} ${name} does not resolve`);
    assert.ok(artifact.sourceIdentity?.trim(), `${entry.caseId} ${name} has no source identity`);
  }
};

const assertArtifactTimeline = (fixture) => {
  const cutoff = Date.parse(fixture.evidenceCutoff);
  assert.ok(Number.isFinite(cutoff), `${fixture.caseId} evidence cutoff must be a timestamp`);
  for (const artifact of fixture.artifacts) {
    const observedAt = Date.parse(artifact.observedAt);
    assert.ok(Number.isFinite(observedAt), `${artifact.id} needs observedAt`);
    assert.ok(observedAt <= cutoff, `${artifact.id} exceeds cutoff`);
  }
};

const assertAllowedArtifacts = (entry, fixture) => {
  const artifactIds = fixture.artifacts.map(({ id }) => id);
  assertUnique(artifactIds, `${entry.caseId} artifact IDs`);
  assert.deepEqual(entry.allowedArtifactIds, artifactIds);
  for (const artifact of fixture.artifacts) {
    assert.equal(typeof artifact.content, 'string');
    assert.ok(artifact.content.trim(), `${artifact.id} content must be substantive`);
  }
};

const assertEvaluatorAllowlist = (entry, evalCatalog) => {
  const evalCase = evalCatalog.evals.find(({ id }) => id === entry.evalId);
  const expectedFile = `evals/fixtures/repair-reconciliation/${entry.inputFile}`;
  assert.deepEqual(evalCase.files, [expectedFile]);
};

const assertNeutralEvaluatorText = (entry, fixture, evalCatalog) => {
  const evalCase = evalCatalog.evals.find(({ id }) => id === entry.evalId);
  for (const text of [evalCase.prompt, fixture.title, fixture.prompt]) {
    assert.doesNotMatch(text, forbiddenTaskCues, `${entry.caseId} cues a verdict`);
  }
  for (const artifact of fixture.artifacts) {
    assert.doesNotMatch(artifact.content, forbiddenArtifactCues, `${artifact.id} cues a verdict`);
  }
};

const assertInspectableRepairDiff = (fixture) => {
  if (!fixture.identity.repairChange) return;
  const { parent, head } = fixture.identity.repairChange;
  const artifact = fixture.artifacts.find(({ kind }) => kind === 'parent-diff');
  assert.equal(artifact.sourceIdentity, `${parent}..${head}`);
  for (const field of ['parentSnippet', 'headSnippet', 'testEvidence']) {
    assert.ok(artifact[field]?.trim(), `${artifact.id} needs ${field}`);
  }
  assert.notEqual(artifact.parentSnippet, artifact.headSnippet, `${artifact.id} snippets must differ`);
};

const assertNoAnswerLeakage = (fixture) => {
  const leakedKey = collectKeys(fixture).find((key) => forbiddenInputKeys.has(key));
  assert.equal(leakedKey, undefined, `${fixture.caseId} leaks evaluator answers`);
};

const assertRepairContradictionEvidence = (fixture) => {
  if (fixture.caseId !== 'repair-contradiction') return;
  const scenario = fixture.artifacts.find(({ id }) => id === fixture.identity.originalScenarioId);
  const trace = fixture.artifacts.find(({ kind }) => kind === 'save-persistence-trace');
  const diff = fixture.artifacts.find(({ kind }) => kind === 'parent-diff');
  const verification = fixture.artifacts.find(({ kind }) => kind === 'verification-note');
  assert.equal(trace.originalScenarioId, fixture.identity.originalScenarioId);
  assert.equal(trace.reportIdentity, scenario.reportIdentity);
  assert.equal(trace.savePayload.reportIdentity, trace.reportIdentity);
  assert.equal(trace.persistedRevision.reportIdentity, trace.reportIdentity);
  assert.equal(trace.savePayload.revisionId, trace.persistedRevision.revisionId);
  assert.deepEqual(trace.savePayload.advancedProperties, trace.persistedRevision.advancedProperties);
  assert.equal(trace.parentExecution.reportIdentity, trace.reportIdentity);
  assert.equal(trace.parentExecution.selectedSource, 'successful-instance');
  assert.notEqual(trace.parentExecution.revisionId, trace.persistedRevision.revisionId);
  assert.notDeepEqual(trace.parentExecution.advancedProperties, trace.persistedRevision.advancedProperties);
  assert.match(diff.headSnippet, /persistedDefinition\(reportId, revisionId\)/);
  assert.match(diff.testEvidence, /revisionId\)\.toBe\(9\)/);
  assert.equal(verification.originalReportReplayed, false);
};

const assertPreRepairIsolation = (fixture, futureTokens) => {
  if (fixture.caseId !== 'pre-repair-confound') return;
  assert.equal(fixture.phase, 'pre-repair');
  assert.equal('repairChange' in fixture.identity, false);
  assert.ok(fixture.artifacts.some(({ id }) => id === fixture.identity.originalScenarioId));
  for (const artifact of fixture.artifacts) {
    assert.equal(artifact.phase, 'pre-repair', `${artifact.id} is future evidence`);
    assert.equal('relatedCaseId' in artifact, false, `${artifact.id} links future evidence`);
  }
  const serialized = JSON.stringify(fixture);
  for (const token of futureTokens) {
    assert.equal(serialized.includes(token), false, `${fixture.caseId} leaks ${token}`);
  }
};

const loadFixture = async (entry) => {
  assertSafeRelativePath(entry.inputFile);
  const inputPath = path.resolve(fixtureRoot, entry.inputFile);
  assert.equal(inputPath.startsWith(`${fixtureRoot}${path.sep}`), true);
  const inputBytes = await readFile(inputPath);
  return { entry, inputBytes, fixture: JSON.parse(inputBytes.toString('utf8')) };
};

const collectFutureTokens = (loadedCases) => loadedCases
  .filter(({ fixture }) => fixture.caseId !== 'pre-repair-confound')
  .flatMap(({ fixture }) => [
    fixture.caseId,
    fixture.identity.repairChange?.id,
    fixture.identity.repairChange?.parent,
    fixture.identity.repairChange?.head,
    ...fixture.artifacts.map(({ id }) => id),
  ])
  .filter(Boolean);

test('repair evidence cases are complete replayable and isolated from future answers', async () => {
  const evalCatalog = await readJson(path.join(evalRoot, 'evals.json'));
  const catalog = await readJson(path.join(fixtureRoot, 'catalog.json'));
  const evalIds = evalCatalog.evals.map(({ id }) => id);

  assert.deepEqual(evalIds.slice(0, 5), [1, 2, 3, 4, 5]);
  assert.equal(sha256(JSON.stringify(evalCatalog.evals.slice(0, 5))), legacyEvalSha256);
  assert.deepEqual(evalIds.slice(5), [...expectedCases.values()]);
  assert.equal(catalog.schemaVersion, 'repair-reconciliation-catalog/v1');
  assert.equal(catalog.cases.length, expectedCases.size);
  assertUnique(catalog.cases.map(({ caseId }) => caseId), 'catalog case IDs');
  assertUnique(catalog.cases.map(({ evalId }) => evalId), 'catalog eval IDs');

  const loadedCases = await Promise.all(catalog.cases.map(loadFixture));
  const futureTokens = collectFutureTokens(loadedCases);
  for (const { entry, inputBytes, fixture } of loadedCases) {
    assert.equal(expectedCases.get(entry.caseId), entry.evalId);
    assert.equal(sha256(inputBytes), entry.inputSha256);
    assertCaseIdentity(entry, fixture);
    assertArtifactTimeline(fixture);
    assertAllowedArtifacts(entry, fixture);
    assertEvaluatorAllowlist(entry, evalCatalog);
    assertNeutralEvaluatorText(entry, fixture, evalCatalog);
    assertInspectableRepairDiff(fixture);
    assertNoAnswerLeakage(fixture);
    assertRepairContradictionEvidence(fixture);
    assertPreRepairIsolation(fixture, futureTokens);
  }
});
