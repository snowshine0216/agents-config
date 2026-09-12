#!/usr/bin/env node
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const STATUSES = new Set(['existing', 'proposed', 'historical']);
const REQUIRED = ['id', 'stage', 'requirementIds', 'currentOwner', 'currentBehaviorEvidence',
  'expectedBehavior', 'redTest', 'greenChange', 'contract', 'verification', 'rollback', 'dependencies', 'openDecisions'];
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const trimmedText = (value) => text(value) && value === value.trim();
const list = (value) => Array.isArray(value) ? value : [];
const hasList = (value) => Array.isArray(value) && value.length > 0;
const textList = (value) => hasList(value) && value.every(text);
const refList = (value) => hasList(value) && value.every((ref) => ref && text(ref.path) && STATUSES.has(ref.status));
const unsafePath = (value) => path.isAbsolute(value) || path.win32.isAbsolute(value) || value.split(/[\\/]+/).includes('..');
const concrete = (value) => Array.isArray(value) ? textList(value) : typeof value === 'string' ? text(value) : value !== undefined && value !== null;
const issue = (itemId, code, field, message) => ({ itemId, code, field, message });
const indexPaths = (entries, inspectPath) => {
  const index = new Map(); const issues = [];
  list(entries).forEach((entry, position) => {
    if (!entry || !text(entry.path) || !STATUSES.has(entry.status))
      return issues.push(issue(null, 'INVALID_PATH_INDEX_ENTRY', `pathIndex[${position}]`, 'Path index entries require path and status.'));
    if (unsafePath(entry.path) || inspectPath?.(entry.path)?.outsideRoot) issues.push(issue(null, 'PATH_OUTSIDE_ROOT', `pathIndex[${position}].path`, `${entry.path} leaves the checkout.`));
    if (index.has(entry.path))
      return issues.push(issue(null, 'DUPLICATE_PATH_ENTRY', `pathIndex[${position}].path`, `${entry.path} is duplicated.`));
    index.set(entry.path, entry.status);
  });
  return { index, issues };
};
const pathReferences = (item) => [
  ...list(item.currentOwner?.paths).map((ref, i) => ({ field: `currentOwner.paths[${i}]`, ref, allowed: ['existing'] })),
  ...list(item.currentBehaviorEvidence).map((row, i) => ({ field: `currentBehaviorEvidence[${i}].source`, ref: row?.source, allowed: ['existing'] })),
  { field: 'redTest.path', ref: item.redTest?.path, allowed: ['existing', 'proposed'] },
  ...list(item.greenChange?.files).map((ref, i) => ({ field: `greenChange.files[${i}]`, ref, allowed: ['existing', 'proposed'] })),
  ...list(item.verification?.evidence).map((ref, i) => ({ field: `verification.evidence[${i}]`, ref, allowed: ['existing', 'proposed'] })),
];
const referenceIssues = (item, pathIndex, inspectPath) => pathReferences(item).flatMap(({ field, ref, allowed }) => {
  if (!ref || !text(ref.path) || !STATUSES.has(ref.status)) {
    return [issue(item.id ?? null, 'INVALID_PATH_REFERENCE', field, 'Path references require path and status.')];
  }
  const issues = [];
  if (unsafePath(ref.path)) issues.push(issue(item.id, 'PATH_OUTSIDE_ROOT', field, `${ref.path} leaves the checkout.`));
  if (!allowed.includes(ref.status)) issues.push(issue(item.id, 'INVALID_PATH_ROLE', field, `${ref.status} is invalid for this role.`));
  const indexed = pathIndex.get(ref.path);
  if (!indexed) issues.push(issue(item.id, 'PATH_NOT_INDEXED', field, `${ref.path} is absent from pathIndex.`));
  else if (indexed !== ref.status) issues.push(issue(item.id, 'PATH_STATUS_CONFLICT', field, `${ref.path} is ${indexed}, not ${ref.status}.`));
  if (!unsafePath(ref.path) && ref.status === 'existing' && inspectPath) {
    const inspected = inspectPath(ref.path);
    if (inspected?.outsideRoot) issues.push(issue(item.id, 'PATH_OUTSIDE_ROOT', field, `${ref.path} leaves the checkout.`));
    else if (!inspected?.exists) issues.push(issue(item.id, 'EXISTING_PATH_NOT_FOUND', field, `${ref.path} does not resolve.`));
    else if (inspected.type !== 'file') issues.push(issue(item.id, 'PATH_NOT_FILE', field, `${ref.path} is not a file.`));
  }
  return issues;
});
const ownerIssues = (item, inspectPath) => {
  const paths = list(item.currentOwner?.paths); const issues = [];
  if (!refList(item.currentOwner?.paths)) issues.push(issue(item.id ?? null, 'MISSING_OWNER_PATH', 'currentOwner.paths', 'Name an owner file.'));
  if (!textList(item.currentOwner?.functions)) issues.push(issue(item.id ?? null, 'MISSING_OWNER_FUNCTION', 'currentOwner.functions', 'Name an owner function.'));
  if (inspectPath && paths.length > 0) {
    const types = paths.filter((ref) => text(ref?.path)).map((ref) => inspectPath(ref.path)?.type);
    if (types.includes('directory') && !types.includes('file'))
      issues.push(issue(item.id, 'DIRECTORY_ONLY_OWNERSHIP', 'currentOwner.paths', 'Name at least one owner file.'));
  }
  return issues;
};
const evidenceIssues = (item) => !hasList(item.currentBehaviorEvidence) ? [
  issue(item.id ?? null, 'INCOMPLETE_CURRENT_EVIDENCE', 'currentBehaviorEvidence', 'Name current behavior evidence.'),
] : item.currentBehaviorEvidence.flatMap((row, position) => {
  if (!row) return [issue(item.id ?? null, 'INVALID_CURRENT_EVIDENCE', `currentBehaviorEvidence[${position}]`, 'Evidence must be an object.')];
  return ['observation', 'provenance'].flatMap((field) => text(row[field]) ? [] : [
    issue(item.id, 'INCOMPLETE_CURRENT_EVIDENCE', `currentBehaviorEvidence[${position}].${field}`, `Evidence needs ${field}.`),
  ]);
});
const redIssues = (item) => {
  const issues = ['name', 'input', 'assertion'].flatMap((field) => text(item.redTest?.[field]) ? [] : [
    issue(item.id ?? null, 'INCOMPLETE_RED_TEST', `redTest.${field}`, `RED test needs ${field}.`),
  ]);
  const red = item.redTest ?? {}; const verification = item.verification ?? {};
  if (!concrete(red.expected)) issues.push(issue(item.id ?? null, 'NON_CONCRETE_ASSERTION', 'redTest.expected', 'State the expected RED failure.'));
  if (!concrete(red.greenExpected)) issues.push(issue(item.id ?? null, 'MISSING_GREEN_EXPECTED_RESULT', 'redTest.greenExpected', 'State the exact GREEN result.'));
  if (!text(red.runnerCommand) || !list(verification.commands).includes(red.runnerCommand))
    issues.push(issue(item.id ?? null, 'RED_TEST_COMMAND_NOT_VERIFIED', 'redTest.runnerCommand', 'Bind RED to one literal verification command.'));
  if (text(red.name) && !list(verification.expectedTests).includes(red.name))
    issues.push(issue(item.id ?? null, 'RED_TEST_IDENTITY_NOT_DISCOVERED', 'redTest.name', 'Bind RED to one exact discovered test identity.'));
  return issues;
};
const greenIssues = (item) => ['files', 'functions', 'callers', 'consumers'].flatMap((field) => (field === 'files' ? refList(item.greenChange?.[field]) : textList(item.greenChange?.[field])) ? [] : [
  issue(item.id ?? null, 'INCOMPLETE_GREEN_CHANGE', `greenChange.${field}`, `GREEN change needs ${field}.`),
]);
const contractIssues = (item) => {
  const contract = item.contract ?? {}; const issues = [];
  if (!text(contract.schema)) issues.push(issue(item.id ?? null, 'MISSING_CONTRACT_SCHEMA', 'contract.schema', 'Name the contract.'));
  if (!hasList(contract.fields)) issues.push(issue(item.id ?? null, 'MISSING_CONTRACT_FIELDS', 'contract.fields', 'Define contract fields.'));
  list(contract.fields).forEach((field, position) => {
    if (!field) return issues.push(issue(item.id ?? null, 'INVALID_CONTRACT_FIELD', `contract.fields[${position}]`, 'Field must be an object.'));
    for (const key of ['name', 'semanticIdentity', 'definition']) if (!text(field[key]))
      issues.push(issue(item.id, 'INCOMPLETE_FIELD_SEMANTICS', `contract.fields[${position}].${key}`, `Field needs ${key}.`));
    if (!textList(field.consumers)) issues.push(issue(item.id, 'FIELD_WITHOUT_CONSUMER', `contract.fields[${position}].consumers`, 'Bind the field to a consumer.'));
  });
  const policies = [['identity', 'MISSING_IDENTITY_POLICY'], ['unknowns', 'MISSING_UNKNOWN_POLICY'], ['compatibility', 'MISSING_COMPATIBILITY_POLICY']];
  for (const [field, code] of policies) if (!text(contract[field])) issues.push(issue(item.id ?? null, code, `contract.${field}`, `Define ${field}.`));
  if (!textList(contract.states)) issues.push(issue(item.id ?? null, 'MISSING_STATE_POLICY', 'contract.states', 'Define states.'));
  return issues;
};
const verificationIssues = (item) => {
  const fields = [['commands', 'MISSING_VERIFICATION_COMMAND'], ['expectedTests', 'MISSING_NAMED_TEST'], ['evidence', 'MISSING_EVIDENCE']];
  return fields.flatMap(([field, code]) => (field === 'evidence' ? refList(item.verification?.[field]) : textList(item.verification?.[field])) ? [] : [issue(item.id ?? null, code, `verification.${field}`, `Verification needs ${field}.`)]);
};
const bindingIssues = (item) => [
  ['id', text(item.id)], ['stage', text(item.stage)], ['requirementIds', textList(item.requirementIds)],
  ['expectedBehavior', text(item.expectedBehavior)], ['rollback', text(item.rollback)],
].flatMap(([field, valid]) => valid ? [] : [issue(item.id ?? null, 'INVALID_EXECUTION_BINDING', field, `${field} must be concrete.`)]);
const dependencyIssues = (items) => {
  const ids = new Set(items.map((item) => item?.id).filter(text));
  return items.flatMap((item) => list(item?.dependencies).flatMap((dependency, position) => {
    const field = `dependencies[${position}]`;
    if (!dependency || !text(dependency.type)) return [issue(item?.id ?? null, 'MALFORMED_DEPENDENCY', field, 'Dependency must be typed.')];
    if (dependency.type === 'work-item') return text(dependency.itemId) && ids.has(dependency.itemId) ? [] : [issue(item.id, 'MISSING_DEPENDENCY', `${field}.itemId`, 'Referenced work item is absent.')];
    if (dependency.type === 'research-prerequisite') return ['id', 'capability', 'evidenceRequired'].every((key) => text(dependency[key]))
      ? [] : [issue(item.id, 'MALFORMED_RESEARCH_PREREQUISITE', field, 'Research needs id, capability, and evidenceRequired.')];
    return [issue(item.id, 'MALFORMED_DEPENDENCY', field, `Unknown dependency type ${dependency.type}.`)];
  }));
};
const cycleIssues = (items) => {
  const graph = new Map(items.filter((item) => text(item?.id)).map((item) => [item.id, list(item.dependencies).filter((d) => d?.type === 'work-item').map((d) => d.itemId)]));
  const visited = new Set(); const active = new Set(); const issues = [];
  const visit = (id) => {
    if (active.has(id)) { issues.push(issue(id, 'DEPENDENCY_CYCLE', 'dependencies', `Cycle includes ${id}.`)); return; }
    if (visited.has(id) || !graph.has(id)) return;
    active.add(id); for (const dependency of graph.get(id)) visit(dependency);
    active.delete(id); visited.add(id);
  };
  for (const id of graph.keys()) visit(id);
  return issues;
};
const identityIssues = (items) => {
  const seen = new Map(); const issues = []; const reviewItems = [];
  items.forEach((item) => list(item.contract?.fields).forEach((field, position) => {
    if (!field || !text(field.name)) return;
    const key = `${item.contract?.schema ?? ''}:${field.name}`; const previous = seen.get(key);
    if (!previous) { seen.set(key, field); return; }
    if (previous.semanticIdentity !== field.semanticIdentity) issues.push(issue(item.id, 'FIELD_SEMANTIC_CONTRADICTION', `contract.fields[${position}].semanticIdentity`, `${key} has conflicting semantic identities.`));
    else if (previous.definition !== field.definition) reviewItems.push(issue(item.id, 'FIELD_DEFINITION_REVIEW_REQUIRED', `contract.fields[${position}].definition`, `${key} definitions require semantic review.`));
  }));
  return { issues, reviewItems };
};
const decisionIssues = (item) => {
  if (!Array.isArray(item.openDecisions)) return [issue(item.id ?? null, 'MALFORMED_OPEN_DECISIONS', 'openDecisions', 'Open decisions must be an array.')];
  const seen = new Set(); const issues = [];
  item.openDecisions.forEach((decision, position) => {
    const field = `openDecisions[${position}]`;
    if (!decision || typeof decision !== 'object' || Array.isArray(decision))
      return issues.push(issue(item.id ?? null, 'MALFORMED_OPEN_DECISION', field, 'Decision must be an object.'));
    for (const key of ['id', 'owner', 'question']) if (!trimmedText(decision[key])) issues.push(issue(item.id ?? null, 'MALFORMED_OPEN_DECISION', `${field}.${key}`, `Decision needs a trimmed ${key}.`));
    if (typeof decision.material !== 'boolean') issues.push(issue(item.id ?? null, 'MALFORMED_OPEN_DECISION', `${field}.material`, 'Decision material must be boolean.'));
    if (text(decision.id)) {
      const id = decision.id.trim(); if (seen.has(id)) issues.push(issue(item.id ?? null, 'DUPLICATE_OPEN_DECISION_ID', `${field}.id`, `${id} is duplicated.`)); seen.add(id);
    }
    if (decision.material === true) issues.push(issue(item.id ?? null, 'OPEN_MATERIAL_DECISION', `${field}.material`, decision.question ?? 'Material decision remains open.'));
  });
  return issues;
};
const itemIssues = (item, pathIndex, inspectPath) => {
  if (!item || typeof item !== 'object') return [issue(null, 'INVALID_WORK_ITEM', 'workItems', 'Work item must be an object.')];
  const missing = REQUIRED.flatMap((field) => item[field] === undefined || item[field] === null ? [issue(item.id ?? null, 'MISSING_FIELD', field, `Missing ${field}.`)] : []);
  return [...missing, ...bindingIssues(item), ...ownerIssues(item, inspectPath), ...evidenceIssues(item), ...redIssues(item), ...greenIssues(item), ...contractIssues(item), ...verificationIssues(item), ...decisionIssues(item), ...referenceIssues(item, pathIndex, inspectPath)];
};
export const checkReadiness = (plan, { inspectPath } = {}) => {
  const items = list(plan?.workItems); const paths = indexPaths(plan?.pathIndex, inspectPath);
  const issues = plan?.schemaVersion === 'implementation-plan/v1' ? [...paths.issues] : [issue(null, 'INVALID_SCHEMA_VERSION', 'schemaVersion', 'Expected implementation-plan/v1.'), ...paths.issues];
  if (items.length === 0) issues.push(issue(null, 'MISSING_WORK_ITEMS', 'workItems', 'Add at least one work item.'));
  const seenIds = new Set(); items.forEach((item, position) => {
    if (text(item?.id) && seenIds.has(item.id)) issues.push(issue(item.id, 'DUPLICATE_WORK_ITEM_ID', `workItems[${position}].id`, `${item.id} is duplicated.`));
    if (text(item?.id)) seenIds.add(item.id);
  });
  issues.push(...items.flatMap((item) => itemIssues(item, paths.index, inspectPath)), ...dependencyIssues(items), ...cycleIssues(items));
  const semantic = identityIssues(items); issues.push(...semantic.issues);
  return { ready: issues.length === 0, semanticReviewRequired: true, issues, reviewItems: semantic.reviewItems };
};
const contained = (root, candidate) => candidate === root || candidate.startsWith(`${root}${path.sep}`);
export const inspectAt = (root, { lstat = lstatSync, realpath = realpathSync } = {}) => (itemPath) => {
  try {
    const rootPath = realpath(root);
    if (!text(itemPath) || unsafePath(itemPath)) return { exists: false, type: 'outside-root', outsideRoot: true };
    const candidate = path.resolve(rootPath, itemPath);
    if (!contained(rootPath, candidate)) return { exists: false, type: 'outside-root', outsideRoot: true };
    const resolved = realpath(candidate);
    if (!contained(rootPath, resolved)) return { exists: false, type: 'outside-root', outsideRoot: true };
    const result = lstat(resolved);
    return { exists: true, type: result.isFile() ? 'file' : result.isDirectory() ? 'directory' : 'other' };
  } catch { return { exists: false, type: 'missing' }; }
};
const runCli = () => {
  const [, , planFile, ...args] = process.argv;
  if (!planFile) throw new Error('Usage: check-readiness.mjs <plan.json> [--root <path>]');
  const rootFlag = args.indexOf('--root'); const root = path.resolve(rootFlag >= 0 ? args[rootFlag + 1] : path.dirname(planFile));
  const result = checkReadiness(JSON.parse(readFileSync(planFile, 'utf8')), { inspectPath: inspectAt(root) });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`); process.exitCode = result.ready ? 0 : 1;
};
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) runCli();
