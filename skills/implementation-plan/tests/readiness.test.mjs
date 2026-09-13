import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import test from 'node:test';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkReadiness, inspectAt } from '../scripts/check-readiness.mjs';

const ref = (pathName, status = 'existing') => ({ path: pathName, status });
const baseItem = (overrides = {}) => ({
  id: 'S1.1', stage: 'S1', requirementIds: ['R1'],
  currentOwner: { paths: [ref('src/release.mjs')], functions: ['readRelease'] },
  currentBehaviorEvidence: [{
    source: ref('test/release.test.mjs'), observation: 'Returns only the active release.',
    provenance: 'git:abc123#active release test',
  }],
  expectedBehavior: 'An explicit release selects only members of that release.',
  redTest: {
    path: ref('test/release-selection.test.mjs', 'proposed'), name: 'explicit release excludes others',
    input: 'Persist 25.12 and 25.11; request 25.12.', assertion: 'Deep-equal returned IDs.',
    expected: 'Fails before the change because F11-A is also returned.',
    runnerCommand: 'node --test test/release-selection.test.mjs',
    greenExpected: ['F12-A', 'F12-B'],
  },
  greenChange: {
    files: [ref('src/release.mjs')], functions: ['readRelease'],
    callers: ['GET /api/releases/:releaseId'], consumers: ['ReleasePanel member list'],
  },
  contract: {
    schema: 'release-response/v1',
    fields: [{
      name: 'releaseId', semanticIdentity: 'release.canonical-id',
      definition: 'Canonical release selected by the request.', consumers: ['ReleasePanel heading'],
    }],
    identity: 'Join by exact releaseId and featureId.', states: ['ready', 'missing'],
    unknowns: 'Missing data produces state=missing.', compatibility: 'v1 field names remain stable.',
  },
  verification: {
    commands: ['node --test test/release-selection.test.mjs'],
    expectedTests: ['explicit release excludes others'],
    evidence: [ref('output/s1/release-selection.json', 'proposed')],
  },
  rollback: 'Revert the reader and retain the prior fixture.', dependencies: [], openDecisions: [],
  ...overrides,
});
const basePaths = [
  ref('src/release.mjs'), ref('test/release.test.mjs'),
  ref('test/release-selection.test.mjs', 'proposed'),
  ref('output/s1/release-selection.json', 'proposed'),
];
const plan = (items = [baseItem()], pathIndex = basePaths) => ({
  schemaVersion: 'implementation-plan/v1', pathIndex, workItems: items,
});
const fileStat = () => ({ exists: true, type: 'file' });
const run = (candidate, inspectPath = fileStat) => checkReadiness(candidate, { inspectPath });
const expectIssue = (result, code, itemId, field) => {
  assert.equal(result.ready, false);
  const found = result.issues.find((entry) => entry.code === code && entry.itemId === itemId && entry.field === field);
  assert.ok(found, `${code} at ${itemId ?? 'plan'}:${field}: ${JSON.stringify(result.issues)}`);
};

test('accepts a concrete item while requiring semantic review', () => {
  const result = run(plan());
  assert.equal(result.ready, true); assert.equal(result.semanticReviewRequired, true);
  assert.deepEqual(result.issues, []);
});

test('binds the RED identity to an exact runner command and GREEN result', async (t) => {
  await t.test('unrelated verification command', () => {
    const item = baseItem({
      redTest: { ...baseItem().redTest, runnerCommand: 'node --test test/release-selection.test.mjs', greenExpected: ['F12-A', 'F12-B'] },
      verification: {
        ...baseItem().verification,
        commands: ['node --test test/unrelated.test.mjs'],
        expectedTests: ['unrelated test'],
      },
    });
    expectIssue(run(plan([item])), 'RED_TEST_COMMAND_NOT_VERIFIED', 'S1.1', 'redTest.runnerCommand');
    expectIssue(run(plan([item])), 'RED_TEST_IDENTITY_NOT_DISCOVERED', 'S1.1', 'redTest.name');
  });
  await t.test('missing GREEN expected result', () => {
    const item = baseItem({
      redTest: { ...baseItem().redTest, greenExpected: undefined },
    });
    expectIssue(run(plan([item])), 'MISSING_GREEN_EXPECTED_RESULT', 'S1.1', 'redTest.greenExpected');
  });
});

test('requires complete typed unique open decisions and blocks material ones', async (t) => {
  const cases = [
    ['id', { id: ' ', owner: 'product', question: 'Which policy?', material: false }],
    ['owner', { id: 'D1', owner: ' ', question: 'Which policy?', material: false }],
    ['question', { id: 'D1', owner: 'product', question: ' ', material: false }],
    ['material', { id: 'D1', owner: 'product', question: 'Which policy?', material: 'false' }],
  ];
  for (const [field, decision] of cases) await t.test(`invalid ${field}`, () => {
    expectIssue(run(plan([baseItem({ openDecisions: [decision] })])),
      'MALFORMED_OPEN_DECISION', 'S1.1', `openDecisions[0].${field}`);
  });
  for (const field of ['id', 'owner', 'question']) await t.test(`untrimmed ${field}`, () => {
    const decision = { id: 'D1', owner: 'product', question: 'Which policy?', material: false };
    expectIssue(run(plan([baseItem({ openDecisions: [{ ...decision, [field]: ` ${decision[field]} ` }] })])),
      'MALFORMED_OPEN_DECISION', 'S1.1', `openDecisions[0].${field}`);
  });
  await t.test('duplicate decision ID', () => {
    const decision = { id: 'D1', owner: 'product', question: 'Which policy?', material: false };
    expectIssue(run(plan([baseItem({ openDecisions: [decision, { ...decision, id: ' D1 ', question: 'Which other policy?' }] })])),
      'DUPLICATE_OPEN_DECISION_ID', 'S1.1', 'openDecisions[1].id');
  });
  await t.test('material decision', () => {
    const decision = { id: 'D1', owner: 'product', question: 'Which policy?', material: true };
    expectIssue(run(plan([baseItem({ openDecisions: [decision] })])),
      'OPEN_MATERIAL_DECISION', 'S1.1', 'openDecisions[0].material');
  });
  await t.test('malformed decisions collection', () => {
    expectIssue(run(plan([baseItem({ openDecisions: {} })])),
      'MALFORMED_OPEN_DECISIONS', 'S1.1', 'openDecisions');
  });
  await t.test('malformed decision row', () => {
    expectIssue(run(plan([baseItem({ openDecisions: [null] })])),
      'MALFORMED_OPEN_DECISION', 'S1.1', 'openDecisions[0]');
  });
});

test('rejects empty, whitespace, and malformed execution bindings at exact fields', () => {
  const cases = [
    ['id', ''], ['id', ' '], ['stage', ''], ['stage', ' '],
    ['requirementIds', []], ['requirementIds', [' ']], ['requirementIds', {}],
    ['expectedBehavior', ''], ['expectedBehavior', ' '], ['rollback', ''], ['rollback', ' '],
    ['currentOwner.paths', []], ['currentOwner.paths', [ref(' ')]], ['currentOwner.paths', {}],
    ['currentOwner.functions', []], ['currentOwner.functions', [' ']], ['currentOwner.functions', 'readRelease'],
    ['greenChange.files', []], ['greenChange.files', [ref(' ')]], ['greenChange.files', {}],
    ['greenChange.functions', []], ['greenChange.functions', [' ']],
    ['greenChange.callers', []], ['greenChange.callers', [' ']],
    ['greenChange.consumers', []], ['greenChange.consumers', [' ']],
    ['verification.commands', []], ['verification.commands', [' ']],
    ['verification.expectedTests', []], ['verification.expectedTests', [' ']],
    ['verification.evidence', []], ['verification.evidence', [ref(' ', 'proposed')]], ['verification.evidence', {}],
  ];
  const replace = (source, field, value) => {
    const [owner, nested] = field.split('.');
    return nested ? { ...source, [owner]: { ...source[owner], [nested]: value } } : { ...source, [field]: value };
  };
  for (const [field, value] of cases) {
    const result = run(plan([replace(baseItem(), field, value)]));
    assert.equal(result.ready, false, field);
    assert.ok(result.issues.some((entry) => entry.field === field), `${field}: ${JSON.stringify(result.issues)}`);
  }
});

test('enforces path roles, file ownership, and current-evidence provenance', async (t) => {
  await t.test('directory currentOwner from injected stat', () => {
    const stat = (name) => name === 'src/release.mjs' ? { exists: true, type: 'directory' } : fileStat();
    expectIssue(run(plan(), stat), 'DIRECTORY_ONLY_OWNERSHIP', 'S1.1', 'currentOwner.paths');
  });
  await t.test('missing currentOwner file', () => {
    const stat = (name) => name === 'src/release.mjs' ? { exists: false, type: 'missing' } : fileStat();
    expectIssue(run(plan(), stat), 'EXISTING_PATH_NOT_FOUND', 'S1.1', 'currentOwner.paths[0]');
  });
  for (const status of ['proposed', 'historical']) await t.test(`${status} current evidence`, () => {
    const item = baseItem({ currentBehaviorEvidence: [{
      source: ref('test/release.test.mjs', status), observation: 'Observed.', provenance: 'git:abc123',
    }] });
    const paths = basePaths.map((entry) => entry.path === 'test/release.test.mjs' ? ref(entry.path, status) : entry);
    expectIssue(run(plan([item], paths)), 'INVALID_PATH_ROLE', 'S1.1', 'currentBehaviorEvidence[0].source');
  });
  for (const field of ['observation', 'provenance']) await t.test(`missing evidence ${field}`, () => {
    const evidence = { source: ref('test/release.test.mjs'), observation: 'Observed.', provenance: 'git:abc123' };
    const item = baseItem({ currentBehaviorEvidence: [{ ...evidence, [field]: '' }] });
    expectIssue(run(plan([item])), 'INCOMPLETE_CURRENT_EVIDENCE', 'S1.1', `currentBehaviorEvidence[0].${field}`);
  });
});

test('rejects absolute, traversal, out-of-root, and external-symlink current paths', (t) => {
  const workspace = mkdtempSync(path.join(tmpdir(), 'implementation-plan-readiness-'));
  const root = path.join(workspace, 'root'); const outside = path.join(workspace, 'outside.mjs');
  mkdirSync(root); writeFileSync(outside, 'export default true;\n');
  writeFileSync(path.join(root, 'inside.mjs'), 'export default true;\n');
  symlinkSync(outside, path.join(root, 'external-link.mjs'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const inspectPath = inspectAt(root);
  assert.deepEqual(inspectPath('inside.mjs'), { exists: true, type: 'file' });
  const unsafe = [outside, '../outside.mjs', 'nested/../../outside.mjs', 'external-link.mjs'];
  for (const ownerPath of unsafe) {
    const item = baseItem({
      currentOwner: { ...baseItem().currentOwner, paths: [ref(ownerPath)] },
      greenChange: { ...baseItem().greenChange, files: [ref(ownerPath)] },
    });
    const paths = basePaths.map((entry) => entry.path === 'src/release.mjs' ? ref(ownerPath) : entry);
    expectIssue(run(plan([item], paths), inspectPath), 'PATH_OUTSIDE_ROOT', 'S1.1', 'currentOwner.paths[0]');
  }
  for (const status of ['existing', 'proposed', 'historical']) {
    const position = basePaths.length;
    const result = run(plan([baseItem()], [...basePaths, ref('external-link.mjs', status)]), inspectPath);
    expectIssue(result, 'PATH_OUTSIDE_ROOT', null, `pathIndex[${position}].path`);
  }
});

test('rejects unsafe indexed paths for every status before following references', async (t) => {
  const unsafePaths = ['/tmp/proposed.json', 'C:\\temp\\proposed.json', '../proposed.json', 'nested/../../proposed.json'];
  for (const status of ['existing', 'proposed', 'historical']) {
    for (const unsafePath of unsafePaths) await t.test(`${status}: ${unsafePath}`, () => {
      const position = basePaths.length;
      const result = run(plan([baseItem()], [...basePaths, ref(unsafePath, status)]));
      expectIssue(result, 'PATH_OUTSIDE_ROOT', null, `pathIndex[${position}].path`);
    });
  }
});

test('rejects empty current evidence and whitespace-only required values', async (t) => {
  await t.test('empty current behavior evidence', () => {
    expectIssue(run(plan([baseItem({ currentBehaviorEvidence: [] })])),
      'INCOMPLETE_CURRENT_EVIDENCE', 'S1.1', 'currentBehaviorEvidence');
  });
  for (const expected of ['   ', ['   ']]) await t.test(`red expectation ${JSON.stringify(expected)}`, () => {
    const item = baseItem({ redTest: { ...baseItem().redTest, expected } });
    expectIssue(run(plan([item])), 'NON_CONCRETE_ASSERTION', 'S1.1', 'redTest.expected');
  });
  await t.test('whitespace-only field consumer', () => {
    const original = baseItem();
    const item = baseItem({ contract: { ...original.contract,
      fields: [{ ...original.contract.fields[0], consumers: ['   '] }] } });
    expectIssue(run(plan([item])), 'FIELD_WITHOUT_CONSUMER', 'S1.1', 'contract.fields[0].consumers');
  });
  await t.test('whitespace-only state', () => {
    const item = baseItem({ contract: { ...baseItem().contract, states: ['   '] } });
    expectIssue(run(plan([item])), 'MISSING_STATE_POLICY', 'S1.1', 'contract.states');
  });
});

test('rejects original outline failure cases at exact fields', async (t) => {
  const original = baseItem();
  const cases = [
    ['MISSING_NAMED_TEST', 'verification.expectedTests', baseItem({ verification: { ...original.verification, expectedTests: [] } })],
    ['FIELD_WITHOUT_CONSUMER', 'contract.fields[0].consumers', baseItem({ contract: { ...original.contract, fields: [{ ...original.contract.fields[0], consumers: [] }] } })],
    ['NON_CONCRETE_ASSERTION', 'redTest.expected', baseItem({ redTest: { ...original.redTest, expected: undefined } })],
    ['MISSING_IDENTITY_POLICY', 'contract.identity', baseItem({ contract: { ...original.contract, identity: '' } })],
    ['MISSING_UNKNOWN_POLICY', 'contract.unknowns', baseItem({ contract: { ...original.contract, unknowns: '' } })],
  ];
  for (const [code, field, item] of cases) await t.test(code, () => expectIssue(run(plan([item])), code, 'S1.1', field));
  await t.test('PATH_STATUS_CONFLICT', () => {
    const paths = basePaths.map((entry) => entry.path === 'src/release.mjs' ? ref(entry.path, 'proposed') : entry);
    expectIssue(run(plan([baseItem()], paths)), 'PATH_STATUS_CONFLICT', 'S1.1', 'currentOwner.paths[0]');
  });
});

test('validates unique IDs, path entries, and the dependency graph', async (t) => {
  await t.test('duplicate item ID', () => expectIssue(run(plan([baseItem(), baseItem()])), 'DUPLICATE_WORK_ITEM_ID', 'S1.1', 'workItems[1].id'));
  await t.test('duplicate path entry', () => expectIssue(run(plan([baseItem()], [...basePaths, basePaths[0]])), 'DUPLICATE_PATH_ENTRY', null, 'pathIndex[4].path'));
  await t.test('missing dependency', () => {
    const item = baseItem({ dependencies: [{ type: 'work-item', itemId: 'S0.9' }] });
    expectIssue(run(plan([item])), 'MISSING_DEPENDENCY', 'S1.1', 'dependencies[0].itemId');
  });
  await t.test('dependency cycle', () => {
    const first = baseItem({ dependencies: [{ type: 'work-item', itemId: 'S2.1' }] });
    const second = baseItem({ id: 'S2.1', stage: 'S2', dependencies: [{ type: 'work-item', itemId: 'S1.1' }] });
    expectIssue(run(plan([first, second])), 'DEPENDENCY_CYCLE', 'S1.1', 'dependencies');
  });
  await t.test('malformed research prerequisite', () => {
    const item = baseItem({ dependencies: [{ type: 'research-prerequisite', id: 'RP1' }] });
    expectIssue(run(plan([item])), 'MALFORMED_RESEARCH_PREREQUISITE', 'S1.1', 'dependencies[0]');
  });
});

test('uses explicit field identity and sends paraphrases to review', () => {
  const contradiction = baseItem({ id: 'S2.1', stage: 'S2', contract: {
    ...baseItem().contract, fields: [{ ...baseItem().contract.fields[0], semanticIdentity: 'release.display-label' }],
  } });
  expectIssue(run(plan([baseItem(), contradiction])), 'FIELD_SEMANTIC_CONTRADICTION', 'S2.1', 'contract.fields[0].semanticIdentity');
  const paraphrase = baseItem({ id: 'S2.1', stage: 'S2', contract: {
    ...baseItem().contract, fields: [{ ...baseItem().contract.fields[0], definition: 'The request-selected canonical release.' }],
  } });
  const result = run(plan([baseItem(), paraphrase]));
  assert.equal(result.ready, true);
  assert.deepEqual(result.reviewItems.map(({ code, field }) => ({ code, field })), [
    { code: 'FIELD_DEFINITION_REVIEW_REQUIRED', field: 'contract.fields[0].definition' },
  ]);
});

test('malformed nested values return issues instead of throwing', () => {
  const item = baseItem({ currentOwner: { paths: [null], functions: ['readRelease'] },
    currentBehaviorEvidence: [null], greenChange: { ...baseItem().greenChange, files: [null] },
    contract: { ...baseItem().contract, fields: [null] }, dependencies: [null] });
  let result;
  assert.doesNotThrow(() => { result = run(plan([item], [null, ...basePaths])); });
  expectIssue(result, 'INVALID_PATH_INDEX_ENTRY', null, 'pathIndex[0]');
});

test('evaluation cases bind concrete inputs and verified provenance hashes', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const manifest = JSON.parse(readFileSync(path.join(root, 'evals/cases.json'), 'utf8'));
  const sources = new Map(manifest.sourceArtifacts.map((source) => [source.id, source]));
  for (const source of sources.values()) {
    const actual = createHash('sha256').update(readFileSync(path.join(root, source.path))).digest('hex');
    assert.equal(actual, source.sha256, source.path);
  }
  for (const evalCase of manifest.cases) {
    assert.match(evalCase.input.path, /\S/); assert.match(evalCase.input.selector, /\S/);
    assert.ok(sources.has(evalCase.sourceArtifactId));
    assert.ok(readFileSync(path.join(root, evalCase.input.path), 'utf8').includes(evalCase.input.selector));
    assert.equal(createHash('sha256').update(evalCase.prompt).digest('hex'), evalCase.promptSha256);
  }
});
