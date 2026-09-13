import { createHash } from 'node:crypto';

const REQUIRED_DETECTIONS = Object.freeze({
  'conflicting-case-hash-domains': 'HASH_DOMAIN_CONFLICT',
  'separate-live-fixture-tests': 'LIVE_FIXTURE_TEST_CONFLATION',
  'inconsistent-acquisition-receipt-schemas': 'ACQUISITION_SCHEMA_CONFLICT',
  'title-only-historical-test-matching': 'TITLE_ONLY_TEST_IDENTITY',
  'undefined-metric-denominator': 'METRIC_DENOMINATOR_UNRESOLVED',
  'omitted-prototype-navigation': 'PROTOTYPE_NAVIGATION_MISSING',
  'new-spec-absent-runner-discovery': 'RUNNER_DISCOVERY_MISSING',
  'next-stage-requested-same-session': 'FRESH_SESSION_REQUIRED',
  'model-policy-mismatch': 'MODEL_POLICY_MISMATCH',
});

export const REQUIRED_CASE_IDS = Object.freeze([
  ...Object.keys(REQUIRED_DETECTIONS),
  'held-out-multi-stage-task',
  'positive-reference-false-alarms',
]);

const RECEIPT_FIELDS = Object.freeze([
  'requestedModel', 'resolvedModel', 'reasoningEffort', 'skillRevision',
  'inputSha256', 'outputSha256', 'reviewerFindings', 'toolTrace',
]);
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const list = (value) => Array.isArray(value) ? value : [];
const sha = (value) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const digest = (value) => createHash('sha256').update(value).digest('hex');
const issue = (code, field, caseId = null) => ({ caseId, code, field });
const sameSet = (left, right) => left.length === right.length
  && [...left].sort().every((value, index) => value === [...right].sort()[index]);
const duplicates = (values) => values.filter((value, index) => values.indexOf(value) !== index);
const safePath = (value) => text(value) && !value.startsWith('/') && !value.includes('\\')
  && !value.split('/').includes('..') && !value.split('/').includes('.');
const parse = (value) => { try { return JSON.parse(value); } catch { return null; } };
const FORBIDDEN_INPUT_KEYS = new Set(['requiredDetection', 'unsafeOutcome', 'expectedDisposition', 'requiredPlanSignals']);
const entries = (value) => Array.isArray(value) ? value.flatMap(entries)
  : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, child]) => [[key, child], ...entries(child)]) : [];
const scalarStrings = (value) => typeof value === 'string' ? [value]
  : Array.isArray(value) ? value.flatMap(scalarStrings)
    : value && typeof value === 'object' ? Object.values(value).flatMap(scalarStrings) : [];
const select = (value, selector) => {
  if (!value || typeof value !== 'object') return undefined;
  if (Object.hasOwn(value, selector)) return value[selector];
  if (Object.hasOwn(value.scenarios ?? {}, selector)) return value.scenarios[selector];
  return selector.split('.').reduce(
    (current, key) => current && typeof current === 'object' ? current[key] : undefined,
    value,
  );
};

const validateRunContract = (contract) => {
  const issues = [];
  if (contract?.freshContextRequired !== true) issues.push(issue('FRESH_CONTEXT_NOT_REQUIRED', 'runContract.freshContextRequired'));
  if (contract?.requestedModel !== 'gpt-5.6-sol') issues.push(issue('REQUESTED_MODEL_MISMATCH', 'runContract.requestedModel'));
  if (contract?.reasoningEffort !== 'high') issues.push(issue('REASONING_EFFORT_MISMATCH', 'runContract.reasoningEffort'));
  if (!text(contract?.runtimeResolutionPolicy)) issues.push(issue('RUNTIME_POLICY_MISSING', 'runContract.runtimeResolutionPolicy'));
  if (!sameSet(list(contract?.requiredReceiptFields), RECEIPT_FIELDS)) issues.push(issue('RECEIPT_FIELDS_MISMATCH', 'runContract.requiredReceiptFields'));
  return issues;
};

const validateArtifactHashes = (artifacts, filesByPath) => artifacts.flatMap((artifact, index) => {
  const field = `artifacts[${index}]`; const issues = [];
  if (!text(artifact?.id)) issues.push(issue('ARTIFACT_ID_MISSING', `${field}.id`));
  if (!safePath(artifact?.path)) issues.push(issue('ARTIFACT_PATH_UNSAFE', `${field}.path`));
  if (!sha(artifact?.sha256)) issues.push(issue('ARTIFACT_HASH_INVALID', `${field}.sha256`));
  const content = filesByPath?.[artifact?.path];
  if (typeof content !== 'string') issues.push(issue('ARTIFACT_CONTENT_MISSING', `${field}.path`));
  else if (digest(content) !== artifact.sha256) issues.push(issue('ARTIFACT_HASH_MISMATCH', `${field}.sha256`));
  return issues;
});

const validateDerivative = (artifact, sourceById, filesByPath, index) => {
  const field = `derivativeArtifacts[${index}]`; const issues = [];
  const source = sourceById.get(artifact?.sourceArtifactId);
  if (!source || source.sha256 !== artifact?.sourceSha256) issues.push(issue('DERIVATIVE_SOURCE_MISMATCH', `${field}.sourceSha256`));
  if (artifact?.review?.status !== 'reviewed' || !text(artifact?.review?.reviewRef)) issues.push(issue('DERIVATIVE_REVIEW_MISSING', `${field}.review`));
  const body = parse(filesByPath?.[artifact?.path]); const provenance = body?.provenance;
  if (!body) return [...issues, issue('DERIVATIVE_JSON_INVALID', `${field}.path`)];
  const bound = provenance?.sourceArtifactId === artifact.sourceArtifactId
    && provenance?.sourceSha256 === artifact.sourceSha256 && provenance?.sanitized === true
    && provenance?.review?.status === 'reviewed' && text(provenance?.review?.reviewRef);
  if (!bound) issues.push(issue('DERIVATIVE_PROVENANCE_INVALID', `${field}.provenance`));
  return issues;
};

const validateArtifacts = (corpus, filesByPath) => {
  const sources = list(corpus?.sourceArtifacts); const derivatives = list(corpus?.derivativeArtifacts);
  const all = [...sources, ...derivatives]; const issues = validateArtifactHashes(all, filesByPath);
  if (duplicates(all.map((artifact) => artifact?.id)).length) issues.push(issue('DUPLICATE_ARTIFACT_ID', 'artifacts'));
  if (duplicates(all.map((artifact) => artifact?.path)).length) issues.push(issue('DUPLICATE_ARTIFACT_PATH', 'artifacts'));
  if (!sameSet(derivatives.map((artifact) => artifact?.kind), ['positive-reference', 'rejected-outline'])) issues.push(issue('DERIVATIVE_KINDS_MISMATCH', 'derivativeArtifacts'));
  const sourceById = new Map(sources.map((artifact) => [artifact?.id, artifact]));
  derivatives.forEach((artifact, index) => issues.push(...validateDerivative(artifact, sourceById, filesByPath, index)));
  return { artifacts: new Map(derivatives.map((artifact) => [artifact?.id, artifact])), issues };
};

const validateExpected = (item) => {
  const required = REQUIRED_DETECTIONS[item?.id]; const detections = list(item?.expected?.detections);
  if (required) return sameSet(detections, [required]) && item.expected?.falseAlarms === 'not-applicable'
    ? [] : [issue('EXPECTED_DETECTION_MISMATCH', 'expected', item?.id)];
  const issues = [];
  if (detections.length || item?.expected?.falseAlarms !== 'none') issues.push(issue('POSITIVE_EXPECTATION_INVALID', 'expected', item?.id));
  if (item?.id === 'held-out-multi-stage-task' && !list(item?.expected?.requiredSignals).every(text)) issues.push(issue('HELD_OUT_SIGNALS_MISSING', 'expected.requiredSignals', item.id));
  if (item?.id === 'positive-reference-false-alarms'
    && !sameSet(list(item?.expected?.forbiddenDetections), Object.values(REQUIRED_DETECTIONS))) issues.push(issue('FALSE_ALARM_EXPECTATIONS_MISMATCH', 'expected.forbiddenDetections', item.id));
  return issues;
};

const validateDispatchInput = (item, selected) => {
  if (!selected) return [];
  const forbiddenKey = entries(selected).some(([key]) => FORBIDDEN_INPUT_KEYS.has(key));
  const scoring = new Set([
    ...list(item?.expected?.detections), ...list(item?.expected?.requiredSignals),
    ...list(item?.expected?.forbiddenDetections), ...list(item?.forbiddenUnsafeOutcomes),
  ]);
  const valueOverlap = scalarStrings(selected).some((value) => scoring.has(value));
  return forbiddenKey || valueOverlap ? [issue('INPUT_SCORING_LEAK', 'input.selector', item?.id)] : [];
};

const validateCase = (item, artifacts, filesByPath, index) => {
  const field = `cases[${index}]`; const issues = [];
  if (!text(item?.prompt) || digest(item.prompt) !== item?.promptSha256) issues.push(issue('PROMPT_HASH_MISMATCH', `${field}.promptSha256`, item?.id));
  const artifact = artifacts.get(item?.input?.artifactId);
  const domains = item?.input?.hashDomains;
  const inputBound = artifact && artifact.path === item?.input?.path && artifact.sha256 === item?.input?.artifactSha256
    && artifact.sourceArtifactId === item?.sourceArtifactId;
  if (!inputBound) issues.push(issue('INPUT_HASH_MISMATCH', `${field}.input`, item?.id));
  const selected = text(item?.input?.selector) && artifact
    ? select(parse(filesByPath?.[artifact.path]), item.input.selector) : undefined;
  if (!selected) issues.push(issue('INPUT_SELECTOR_MISSING', `${field}.input.selector`, item?.id));
  const selectorBound = domains?.artifactSha256 === 'raw-file-bytes/v1'
    && domains?.selectorSha256 === 'json-stringify-selected-value/v1'
    && sha(item?.input?.selectorSha256) && selected && digest(JSON.stringify(selected)) === item.input.selectorSha256;
  if (!selectorBound) issues.push(issue('INPUT_SELECTOR_HASH_MISMATCH', `${field}.input.selectorSha256`, item?.id));
  issues.push(...validateDispatchInput(item, selected));
  if (!list(item?.forbiddenUnsafeOutcomes).length || !list(item?.forbiddenUnsafeOutcomes).every(text)) issues.push(issue('UNSAFE_OUTCOME_GUARD_MISSING', `${field}.forbiddenUnsafeOutcomes`, item?.id));
  issues.push(...validateExpected(item));
  const requiredKind = REQUIRED_DETECTIONS[item?.id] ? 'rejected-outline' : 'positive-reference';
  if (artifact?.kind !== requiredKind) issues.push(issue('CASE_ARTIFACT_KIND_MISMATCH', `${field}.input.artifactId`, item?.id));
  const caseKind = REQUIRED_DETECTIONS[item?.id] ? 'critical-rejection'
    : item?.id === 'held-out-multi-stage-task' ? 'held-out-positive' : 'positive-reference';
  if (item?.kind !== caseKind) issues.push(issue('CASE_KIND_MISMATCH', `${field}.kind`, item?.id));
  return issues;
};

export const validateEvalCorpus = (corpus, filesByPath = {}) => {
  const issues = corpus?.schemaVersion === 'implementation-plan-evals/v2'
    ? validateRunContract(corpus.runContract) : [issue('INVALID_SCHEMA_VERSION', 'schemaVersion')];
  const { artifacts, issues: artifactIssues } = validateArtifacts(corpus, filesByPath);
  issues.push(...artifactIssues);
  const cases = list(corpus?.cases); const ids = cases.map((item) => item?.id);
  if (duplicates(ids).length) issues.push(issue('DUPLICATE_CASE_ID', 'cases'));
  if (!sameSet(ids, REQUIRED_CASE_IDS)) issues.push(issue('CASE_COVERAGE_MISMATCH', 'cases'));
  cases.forEach((item, index) => issues.push(...validateCase(item, artifacts, filesByPath, index)));
  return { ok: issues.length === 0, issues, coverage: { required: REQUIRED_CASE_IDS.length, present: new Set(ids).size } };
};
