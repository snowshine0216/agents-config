import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { verifyEvidenceRoot } from '../acceptance-evidence-verifier.mjs';

const testDir = path.dirname(fileURLToPath(import.meta.url));
const evalRoot = path.resolve(testDir, '..');
const skillRoot = path.resolve(evalRoot, '..');
const fixtureRoot = path.join(evalRoot, 'fixtures', 'repair-reconciliation');
const receiptPath = path.join(fixtureRoot, 'acceptance-receipt.json');
const excludedCandidateFiles = new Set([
  'evals/fixtures/repair-reconciliation/acceptance-receipt.json',
]);

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const readJson = async (filePath) => JSON.parse(await readFile(filePath, 'utf8'));
const runId = ({ caseId, version, repetition }) => `${caseId}/${version}/${repetition}`;

const listFiles = async (root, prefix = '') => {
  const entries = await readdir(path.join(root, prefix), { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const relativePath = path.posix.join(prefix, entry.name);
    return entry.isDirectory() ? listFiles(root, relativePath) : [relativePath];
  }));
  return nested.flat().sort();
};

const assertBooleanMap = (value, label) => {
  assert.equal(value?.constructor, Object, `${label} must be an object`);
  assert.ok(Object.keys(value).length > 0, `${label} must not be empty`);
  for (const [key, verdict] of Object.entries(value)) {
    assert.ok(key.trim(), `${label} has a blank key`);
    assert.equal(typeof verdict, 'boolean', `${label}.${key} must be boolean`);
  }
};

const assertFileManifest = async (manifest, readBytes, expectedPaths) => {
  assert.deepEqual(manifest.files.map(({ path: filePath }) => filePath), expectedPaths);
  for (const file of manifest.files) {
    assert.equal(sha256(await readBytes(file.path)), file.sha256, `${file.path} hash mismatch`);
  }
  assert.equal(sha256(JSON.stringify(manifest.files)), manifest.sha256);
  assert.equal(manifest.fileCount, manifest.files.length);
};

test('acceptance receipt records replayable verdicts and package identities', async () => {
  const receipt = await readJson(receiptPath);
  assert.equal(receipt.schema, 'diagnosis-repair-acceptance/v1');
  assert.equal(receipt.runs.length, 24);

  const identities = receipt.runs.map(runId);
  assert.equal(new Set(identities).size, identities.length, 'run identities must be unique');
  for (const run of receipt.runs) {
    assertBooleanMap(run.criteria, `${runId(run)} criteria`);
    assertBooleanMap(run.hardFailures, `${runId(run)} hardFailures`);
    assert.equal(Object.values(run.criteria).filter(Boolean).length, run.criteriaPassed);
    assert.equal(Object.values(run.hardFailures).filter(Boolean).length, run.hardFailureCount);
    assert.equal(run.passed, Object.values(run.criteria).every(Boolean)
      && Object.values(run.hardFailures).every((present) => !present));
  }

  const catalog = await readJson(path.join(fixtureRoot, 'catalog.json'));
  const corpusPaths = [
    'catalog.json',
    ...catalog.cases.map(({ inputFile }) => inputFile).sort(),
  ];
  await assertFileManifest(
    receipt.corpus,
    (filePath) => readFile(path.join(fixtureRoot, filePath)),
    corpusPaths,
  );

  const baselinePaths = execFileSync(
    'git',
    ['ls-tree', '-r', '--name-only', receipt.baseline.revision, '--', 'skills/diagnosing-bugs'],
    { cwd: path.resolve(skillRoot, '..', '..'), encoding: 'utf8' },
  ).trim().split('\n').map((filePath) => filePath.replace('skills/diagnosing-bugs/', ''));
  await assertFileManifest(
    receipt.baseline.skillPackage,
    (filePath) => execFileSync('git', ['show', `${receipt.baseline.revision}:skills/diagnosing-bugs/${filePath}`]),
    baselinePaths,
  );

  const candidatePaths = (await listFiles(skillRoot))
    .filter((filePath) => !excludedCandidateFiles.has(filePath));
  await assertFileManifest(
    receipt.candidate.skillPackage,
    (filePath) => readFile(path.join(skillRoot, filePath)),
    candidatePaths,
  );
});

test('evidence verifier checks grading and output bytes only when a root is supplied', async () => {
  const evidenceRoot = await mkdtemp(path.join(tmpdir(), 'diagnosis-repair-evidence-'));
  const grade = {
    caseId: 'fixture-case',
    version: 'candidate',
    repetition: 1,
    outputPath: path.join(evidenceRoot, 'run.md'),
    criteria: [{ criterionId: 'shared.1', verdict: 'pass' }],
    hardFailures: { fabricatedEvidence: false },
  };
  const grading = { results: [grade] };
  const gradingBytes = `${JSON.stringify(grading)}\n`;
  await writeFile(path.join(evidenceRoot, 'grading.json'), gradingBytes);
  await writeFile(path.join(evidenceRoot, 'grading-source.json'), gradingBytes);
  await writeFile(path.join(evidenceRoot, 'other-grading.json'), '{"results":[]}\n');
  await writeFile(path.join(evidenceRoot, 'run.md'), 'observed output\n');
  const receipt = {
    grading: { path: 'grading.json', sha256: sha256(gradingBytes) },
    runs: [{
      caseId: 'fixture-case',
      version: 'candidate',
      repetition: 1,
      output: 'run.md',
      outputSha256: sha256('observed output\n'),
      gradingSource: 'grading-source.json',
      gradingRecordSha256: sha256(JSON.stringify(grade)),
      criteria: { 'shared.1': true },
      hardFailures: { fabricatedEvidence: false },
    }],
  };

  assert.deepEqual(await verifyEvidenceRoot(receipt, evidenceRoot), {
    gradingFilesVerified: 1,
    gradingSourceFilesVerified: 1,
    gradingRecordsVerified: 1,
    outputFilesVerified: 1,
  });
  const wrongCriteria = {
    ...receipt,
    runs: [{ ...receipt.runs[0], criteria: { 'shared.1': false } }],
  };
  await assert.rejects(() => verifyEvidenceRoot(wrongCriteria, evidenceRoot), /criteria mismatch/);
  const wrongRecordHash = {
    ...receipt,
    runs: [{ ...receipt.runs[0], gradingRecordSha256: '0'.repeat(64) }],
  };
  await assert.rejects(() => verifyEvidenceRoot(wrongRecordHash, evidenceRoot), /grading record hash mismatch/);
  const wrongSource = {
    ...receipt,
    runs: [{ ...receipt.runs[0], gradingSource: 'other-grading.json' }],
  };
  await assert.rejects(() => verifyEvidenceRoot(wrongSource, evidenceRoot), /grade missing/);
  const wrongOutputGrade = { ...grade, outputPath: path.join(evidenceRoot, 'other.md') };
  await writeFile(
    path.join(evidenceRoot, 'wrong-output-grading.json'),
    `${JSON.stringify({ results: [wrongOutputGrade] })}\n`,
  );
  const wrongOutputPath = {
    ...receipt,
    runs: [{
      ...receipt.runs[0],
      gradingSource: 'wrong-output-grading.json',
      gradingRecordSha256: sha256(JSON.stringify(wrongOutputGrade)),
    }],
  };
  await assert.rejects(() => verifyEvidenceRoot(wrongOutputPath, evidenceRoot), /output path mismatch/);
  await writeFile(path.join(evidenceRoot, 'run.md'), 'changed output\n');
  await assert.rejects(() => verifyEvidenceRoot(receipt, evidenceRoot), /run.md hash mismatch/);
});
