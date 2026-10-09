import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const resolveEvidencePath = (evidenceRoot, relativePath) => {
  if (typeof relativePath !== 'string' || !relativePath.trim()) {
    throw new Error('evidence path must be a non-empty string');
  }
  if (path.isAbsolute(relativePath) || relativePath.includes('..') || relativePath.includes('\\')) {
    throw new Error(`${relativePath} must be a safe relative path`);
  }
  const resolvedRoot = path.resolve(evidenceRoot);
  const resolvedPath = path.resolve(resolvedRoot, relativePath);
  if (!resolvedPath.startsWith(`${resolvedRoot}${path.sep}`)) {
    throw new Error(`${relativePath} escapes the evidence root`);
  }
  return resolvedPath;
};

const verifyFile = async (evidenceRoot, locator) => {
  const bytes = await readFile(resolveEvidencePath(evidenceRoot, locator.path));
  if (sha256(bytes) !== locator.sha256) throw new Error(`${locator.path} hash mismatch`);
  return bytes;
};

const normalizeCriteria = (criteria) => Array.isArray(criteria)
  ? Object.fromEntries(criteria.map(({ criterionId, verdict }) => [criterionId, verdict === 'pass']))
  : Object.fromEntries(Object.entries(criteria).map(([id, value]) => [
    id,
    typeof value === 'boolean' ? value : value.pass,
  ]));

const normalizeHardFailures = (failures) => Object.fromEntries(
  Object.entries(failures).map(([id, value]) => [
    id,
    typeof value === 'boolean' ? value : value.present,
  ]),
);

const identity = ({ caseId, version, repetition }) => `${caseId}/${version}/${repetition}`;
const canonical = (verdicts) => JSON.stringify(Object.entries(verdicts).sort(([a], [b]) => a.localeCompare(b)));

const assertVerdictsMatch = (run, grade) => {
  if (canonical(run.criteria) !== canonical(normalizeCriteria(grade.criteria))) {
    throw new Error(`${identity(run)} criteria mismatch`);
  }
  if (canonical(run.hardFailures) !== canonical(normalizeHardFailures(grade.hardFailures))) {
    throw new Error(`${identity(run)} hardFailures mismatch`);
  }
};

const findGrade = (grades, run, sourceLabel) => {
  const grade = grades.find((candidate) => identity(candidate) === identity(run));
  if (!grade) throw new Error(`${identity(run)} grade missing from ${sourceLabel}`);
  return grade;
};

const evidenceRelativePath = (evidenceRoot, filePath) => {
  const resolvedPath = path.isAbsolute(filePath)
    ? path.resolve(filePath)
    : resolveEvidencePath(evidenceRoot, filePath);
  const relativePath = path.relative(path.resolve(evidenceRoot), resolvedPath);
  if (!relativePath || relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    throw new Error(`${filePath} escapes the evidence root`);
  }
  return relativePath.split(path.sep).join('/');
};

const assertSourceGrade = (run, grade, evidenceRoot) => {
  if (sha256(JSON.stringify(grade)) !== run.gradingRecordSha256) {
    throw new Error(`${identity(run)} grading record hash mismatch`);
  }
  const gradeOutput = grade.outputPath ?? grade.outputFile;
  if (evidenceRelativePath(evidenceRoot, gradeOutput) !== run.output) {
    throw new Error(`${identity(run)} grade output path mismatch`);
  }
  assertVerdictsMatch(run, grade);
};

const loadGradingSources = async (receipt, evidenceRoot) => {
  const paths = [...new Set(receipt.runs.map(({ gradingSource }) => gradingSource))];
  const entries = await Promise.all(paths.map(async (sourcePath) => {
    const bytes = await readFile(resolveEvidencePath(evidenceRoot, sourcePath));
    return [sourcePath, JSON.parse(bytes.toString('utf8'))];
  }));
  return Object.fromEntries(entries);
};

export const verifyEvidenceRoot = async (receipt, evidenceRoot) => {
  if (!evidenceRoot) throw new Error('evidence root is required');
  const gradingBytes = await verifyFile(evidenceRoot, receipt.grading);
  const grading = JSON.parse(gradingBytes.toString('utf8'));
  const gradingSources = await loadGradingSources(receipt, evidenceRoot);
  for (const run of receipt.runs) {
    const grade = findGrade(grading.results, run, receipt.grading.path);
    const sourceGrade = findGrade(gradingSources[run.gradingSource].results, run, run.gradingSource);
    assertVerdictsMatch(run, grade);
    assertSourceGrade(run, sourceGrade, evidenceRoot);
    await verifyFile(evidenceRoot, { path: run.output, sha256: run.outputSha256 });
  }
  return {
    gradingFilesVerified: 1,
    gradingSourceFilesVerified: Object.keys(gradingSources).length,
    gradingRecordsVerified: receipt.runs.length,
    outputFilesVerified: receipt.runs.length,
  };
};

const parseArgs = (args) => {
  const values = Object.fromEntries(args.flatMap((value, index) => (
    value.startsWith('--') ? [[value.slice(2), args[index + 1]]] : []
  )));
  if (!values.receipt || !values['evidence-root']) {
    throw new Error('usage: node acceptance-evidence-verifier.mjs --receipt <path> --evidence-root <path>');
  }
  return { receiptPath: values.receipt, evidenceRoot: values['evidence-root'] };
};

const main = async () => {
  const { receiptPath, evidenceRoot } = parseArgs(process.argv.slice(2));
  const receipt = JSON.parse(await readFile(receiptPath, 'utf8'));
  const result = await verifyEvidenceRoot(receipt, evidenceRoot);
  process.stdout.write(`${JSON.stringify(result)}\n`);
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
