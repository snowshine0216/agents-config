import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import test from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalValueDigest } from './canonical-value.mjs';
import { validateEvidenceLineage } from './evidence-lineage.mjs';
import { resolveEvidenceInputs } from './input-manifest.mjs';
import { validateTerminalMetadata } from './terminal-metadata.mjs';
import { validateTrace } from './validate-trace.mjs';

const testsRoot = path.dirname(fileURLToPath(import.meta.url));
const evidenceRoot = path.join(testsRoot, 'scenarios/evidence');
const load = () => JSON.parse(readFileSync(path.join(testsRoot, 'scenarios/one-stage.json'), 'utf8'));
const sha = value => createHash('sha256').update(value).digest('hex');
const bytes = value => Buffer.from(value);
const artifact = (name, value) => ({ path: name, sha256: sha(value) });
const withoutDigest = value => Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'digest'));
const reviewCore = delta => ({ ...withoutDigest(delta), reviewer: Object.fromEntries(Object.entries(delta.reviewer).filter(([key]) => key !== 'report')) });
const attachReview = (value, delta) => {
  const review = { schema: 'cdt-evidence-delta-review/v2', identity: delta.reviewer.identity, independent: delta.reviewer.independent,
    decision: delta.reviewer.decision, reviewedDeltaDigest: canonicalValueDigest(reviewCore(delta)) };
  const reviewBytes = bytes(JSON.stringify(review)); delta.reviewer.report = artifact('review.json', reviewBytes);
  delta.digest = canonicalValueDigest(withoutDigest(delta)); value.artifactsByHash.set(delta.reviewer.report.sha256, reviewBytes);
};
const evidenceManifest = (value = 'agent') => {
  const inputs = [{ path: 'src/agent.mjs', sha256: sha(value), mode: '100644', kind: 'file' }];
  const environment = Object.fromEntries(['command', 'config', 'runtime', 'toolchain', 'fixtures', 'schema', 'claim']
    .map(name => [`${name}Digest`, sha(name)]));
  return resolveEvidenceInputs({ evidenceId: 'automated', declaredInputs: inputs,
    authoritativeSnapshot: { inputs }, environment }).manifest;
};
const lineage = () => {
  const current = evidenceManifest(); const candidate = { commit: 'a'.repeat(40), tree: 'b'.repeat(40) };
  const receiptBytes = bytes(JSON.stringify({ schema: 'cdt-evidence-receipt/v2', evidenceId: current.evidenceId, manifestDigest: current.digest }));
  const receipt = artifact('receipts/automated.json', receiptBytes);
  const baselineBody = { schema: 'cdt-evidence-baseline/v2', candidate, inventoryDigest: sha('inventory-a'),
    manifests: [current], acceptanceRefs: [], evidence: [{ evidenceId: current.evidenceId, manifestDigest: current.digest, receipt, acceptanceRefs: [] }],
    coverage: [{ path: 'docs/note.md', evidenceIds: [] }, { path: 'src/agent.mjs', evidenceIds: ['automated'] }] };
  const baselineBytes = bytes(JSON.stringify(baselineBody)); const baseline = { artifact: artifact('baseline.json', baselineBytes), candidate, manifests: [current], acceptanceRefs: [] };
  const change = { path: 'docs/note.md', oldPath: null, oldSha256: sha('old'), newSha256: sha('new'), oldMode: '100644', newMode: '100644' };
  const body = { sequence: 1, previousDigest: baseline.artifact.sha256,
    from: { ...candidate, inventoryDigest: sha('inventory-a') }, to: { commit: 'c'.repeat(40), tree: 'd'.repeat(40), inventoryDigest: sha('inventory-b') },
    changes: [change], dispositions: [{ path: change.path, evidenceIds: [], reason: 'no evidence dependency' }], reruns: [], currentManifests: [current],
    reused: [{ evidenceId: current.evidenceId, receipt, manifestDigest: current.digest, acceptanceRefs: [] }],
    reviewer: { identity: 'reviewer-2', independent: true, decision: 'accepted' } };
  const delta = { ...body, digest: canonicalValueDigest(body) };
  const value = { baseline, deltas: [delta], artifactsByHash: new Map([[baseline.artifact.sha256, baselineBytes], [receipt.sha256, receiptBytes]]),
    authoritativeTransitions: [{ from: delta.from, to: delta.to, changes: delta.changes }], currentManifests: [current] };
  attachReview(value, delta); return value;
};

test('v2 reuses immutable evidence only through the QA lineage contract', () => {
  assert.equal(validateEvidenceLineage(lineage()).valid, true);
  const forged = lineage(); const old = forged.deltas[0].changes[0]; forged.deltas[0].changes = [{ ...old, path: 'src/agent.mjs' }];
  forged.deltas[0].dispositions = [{ path: 'src/agent.mjs', evidenceIds: [], reason: 'caller says safe' }];
  forged.deltas[0].reused[0].validated = true; forged.authoritativeTransitions[0].changes = forged.deltas[0].changes;
  attachReview(forged, forged.deltas[0]);
  assert.equal(validateEvidenceLineage(forged).valid, false);
});

test('v2 reruns only the evidence whose manifest input changed', () => {
  const input = lineage(); const current = evidenceManifest('changed'); input.currentManifests = [current];
  const change = { path: 'src/agent.mjs', oldPath: null, oldSha256: input.baseline.manifests[0].inputs[0].sha256,
    newSha256: current.inputs[0].sha256, oldMode: '100644', newMode: '100644' };
  const receiptBytes = bytes(JSON.stringify({ schema: 'cdt-evidence-receipt/v2', evidenceId: current.evidenceId, manifestDigest: current.digest }));
  const receipt = artifact('receipts/automated-2.json', receiptBytes); input.artifactsByHash.set(receipt.sha256, receiptBytes);
  Object.assign(input.deltas[0], { changes: [change], dispositions: [{ path: change.path, evidenceIds: ['automated'], reason: 'dependency changed' }],
    currentManifests: [current], reused: [], reruns: [{ evidenceId: 'automated', receipt, manifestDigest: current.digest }] });
  input.authoritativeTransitions[0].changes = input.deltas[0].changes; attachReview(input, input.deltas[0]);
  const result = validateEvidenceLineage(input); assert.equal(result.valid, true); assert.deepEqual(result.affectedIds, ['automated']);
});

test('terminal metadata uses the exact two-path allowlist outside frozen execution identity', () => {
  const handoff = artifact('docs/handoff.md', bytes('handoff')); const transition = artifact('docs/transition.json', bytes('transition'));
  const frozenExecution = { packetDigest: sha('packet'), metadataPaths: [handoff.path, transition.path] };
  const metadataDelta = { executionPacketDigest: frozenExecution.packetDigest, acceptedHead: 'a'.repeat(40), mergeCommit: 'b'.repeat(40), metadata: [handoff, transition] };
  const authoritativeGit = { acceptedHead: metadataDelta.acceptedHead, mergeCommit: metadataDelta.mergeCommit, reachable: true, changedPaths: frozenExecution.metadataPaths };
  const artifactBytes = new Map([[handoff.sha256, bytes('handoff')], [transition.sha256, bytes('transition')]]);
  assert.equal(validateTerminalMetadata({ frozenExecution, metadataDelta, authoritativeGit, artifactBytes }).valid, true);
  assert.equal(validateTerminalMetadata({ frozenExecution, metadataDelta, authoritativeGit: { ...authoritativeGit, changedPaths: [...authoritativeGit.changedPaths, 'src/code.mjs'] }, artifactBytes }).valid, false);
});

test('v2 trace accepts an old packet binding only for the exact lineage-verified receipt and terminal delta', () => {
  const input = lineage(); const scenario = load(); const root = mkdtempSync(path.join(tmpdir(), 'stage-lineage-'));
  const write = (name, value) => { mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); writeFileSync(path.join(root, name), value); };
  for (const item of [input.baseline.artifact, input.deltas[0].reviewer.report, input.deltas[0].reused[0].receipt]) write(item.path, input.artifactsByHash.get(item.sha256));
  for (const name of ['automated-receipt.json', 'reports/cache-report.json', 'accepted-visual.txt']) write(name, readFileSync(path.join(evidenceRoot, name)));
  const automated = scenario.evidence.receipts[0]; automated.id = 'automated'; automated.path = input.deltas[0].reused[0].receipt.path;
  automated.sha256 = input.deltas[0].reused[0].receipt.sha256; automated.bindings.planSha256 = '9'.repeat(64); automated.bindings.packetSha256 = '9'.repeat(64);
  const mergeSha = 'b'.repeat(40); scenario.trace.find(row => row.action === 'merge').sha = mergeSha;
  scenario.trace.find(row => row.action === 'handoff-write').mergeSha = mergeSha; scenario.trace.find(row => row.action === 'handoff-commit').mergeSha = mergeSha;
  scenario.trace[0].receiptIds = ['automated', 'E1']; scenario.trace.find(row => row.action === 'user-acceptance').evidenceIds = ['automated', 'E1'];
  scenario.evidence.lineage = { baseline: input.baseline, deltas: input.deltas };
  const metadata = [artifact(scenario.start.stage.handoffPath, bytes('handoff')), artifact(scenario.start.stage.transitionReceiptPath, bytes('transition'))];
  metadata.forEach((row, index) => input.artifactsByHash.set(row.sha256, bytes(index ? 'transition' : 'handoff')));
  const frozenExecution = { packetDigest: scenario.start.stage.packetDigest, metadataPaths: metadata.map(row => row.path) };
  const metadataDelta = { executionPacketDigest: frozenExecution.packetDigest, acceptedHead: scenario.start.stage.candidateSha, mergeCommit: mergeSha, metadata };
  scenario.evidence.terminalMetadata = { frozenExecution, metadataDelta };
  const authoritativeTerminalGit = { acceptedHead: metadataDelta.acceptedHead, mergeCommit: metadataDelta.mergeCommit, reachable: true, changedPaths: frozenExecution.metadataPaths };
  const result = validateTrace(scenario, scenario.trace, { evidenceRoot: root, artifactsByHash: input.artifactsByHash,
    authoritativeTransitions: input.authoritativeTransitions, currentManifests: input.currentManifests, authoritativeTerminalGit });
  assert.equal(result.ok, true, JSON.stringify(result.issues));
  for (const [label, mutate] of [
    ['packet', value => { value.evidence.terminalMetadata.frozenExecution.packetDigest = '9'.repeat(64); value.evidence.terminalMetadata.metadataDelta.executionPacketDigest = '9'.repeat(64); }],
    ['head', (value, git) => { value.evidence.terminalMetadata.metadataDelta.acceptedHead = '9'.repeat(40); git.acceptedHead = '9'.repeat(40); }],
    ['merge', (value, git) => { value.evidence.terminalMetadata.metadataDelta.mergeCommit = '9'.repeat(40); git.mergeCommit = '9'.repeat(40); }],
  ]) {
    const changed = structuredClone(scenario); const git = structuredClone(authoritativeTerminalGit); mutate(changed, git);
    assert.equal(validateTrace(changed, changed.trace, { evidenceRoot: root, artifactsByHash: input.artifactsByHash,
      authoritativeTransitions: input.authoritativeTransitions, currentManifests: input.currentManifests, authoritativeTerminalGit: git }).ok, false, label);
  }
});
