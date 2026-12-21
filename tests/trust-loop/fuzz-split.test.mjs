import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deriveWorkflowPlan } from '../../scripts/trust-loop/routing.mjs';
import { discoverRunners } from '../../scripts/trust-loop/verify-map.mjs';
import { validateArtifactResult } from '../../scripts/trust-loop/artifact-result.mjs';
import { runPolicyChecks } from '../../scripts/trust-loop/run-policy-checks.mjs';

const commit = 'c'.repeat(40);
const typedRunner = 'node typed-runner.mjs';
const scratch = (t, name) => {
  const root = mkdtempSync(join(tmpdir(), `trust-fuzz-${name}-`));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  copyFileSync(new URL('./fixtures/typed-runner.mjs', import.meta.url), join(root, 'typed-runner.mjs'));
  return root;
};
const npmRepo = (root, scripts) => writeFileSync(join(root, 'package.json'), JSON.stringify({ scripts }));
const run = (root, runId, extra = {}) => runPolicyChecks({
  repoDir: root, artifactRoot: join(root, `art-${runId}`), task: 'FZ', commit, runId,
  prompt: 'Accept the uploaded document', risks: ['untrusted-input'], ...extra,
});

test('fuzz.split: untrusted-input derives contract, property and fuzz even with a neutral prompt', () => {
  const plan = deriveWorkflowPlan({ prompt: 'Update the module', changedPaths: ['src/submission.js'], risks: ['untrusted-input'] });
  assert.ok(plan.stages.deep.checks.includes('property'));
  assert.ok(plan.stages.deep.checks.includes('fuzz'));
  assert.ok(plan.stages.full.checks.includes('integration'));
  const prompted = deriveWorkflowPlan({ prompt: 'Decode the untrusted JSON prompt from the webhook' });
  assert.ok(prompted.risks.includes('untrusted-input'));
  assert.ok(prompted.stages.deep.checks.includes('fuzz'));
});

test('fuzz.split: variable-input alone requires property but not fuzz', () => {
  const plan = deriveWorkflowPlan({ prompt: 'Format calendar dates', changedPaths: ['src/dates.js'] });
  assert.ok(plan.requiredCheckClasses.includes('property'));
  assert.equal(plan.requiredCheckClasses.includes('fuzz'), false);
  assert.equal(plan.requiredCheckClasses.includes('integration'), false);
});

test('fuzz.split: verify-map discovers property and fuzz from both Make and npm', (t) => {
  const root = scratch(t, 'discover');
  writeFileSync(join(root, 'Makefile'), 'test:\n\ttrue\nproperty:\n\ttrue\nfuzz:\n\ttrue\nintegration:\n\ttrue\n');
  const make = discoverRunners(root);
  assert.equal(make.property, 'make property');
  assert.equal(make.fuzz, 'make fuzz');
  assert.equal(make.integration, 'make integration');
  npmRepo(root, { property: 'x', fuzz: 'y', contract: 'z' });
  const both = discoverRunners(root);
  assert.equal(both.property, 'npm run property');
  assert.equal(both.fuzz, 'npm run fuzz');
  assert.equal(both.contract, 'npm run contract');
});

test('fuzz.split: fuzz is an accepted typed evidence kind', () => {
  const identity = { task: 'FZ', runId: 'r', commit, stage: 'deep' };
  const bytes = Buffer.from(JSON.stringify({ schema: 'trust-loop/check-v1', ...identity, id: 'fuzz', type: 'fuzz', status: 'PASS', assertions: [{ name: 'decoder survives 1000 inputs', ok: true }] }));
  assert.doesNotThrow(() => validateArtifactResult(bytes, { id: 'fuzz', type: 'fuzz', status: 'PASS' }, identity));
});

test('fuzz.split: both dedicated runners present pass; either absent stays UNPROVEN without fallback', (t) => {
  const root = scratch(t, 'present');
  const all = ['test', 'check', 'integration', 'property', 'fuzz'];
  npmRepo(root, Object.fromEntries(all.map(k => [k, `${typedRunner} valid`])));
  const ok = run(root, 'both');
  assert.equal(ok.report.overall, 'LOCAL_PASS', JSON.stringify(ok.report.missingProof));
  assert.equal(ok.executed.find(e => e.check === 'fuzz').cmd, 'npm run fuzz');
  assert.equal(ok.executed.find(e => e.check === 'property').cmd, 'npm run property');
  for (const absent of ['property', 'fuzz']) {
    npmRepo(root, Object.fromEntries(all.filter(k => k !== absent).map(k => [k, `${typedRunner} valid`])));
    const res = run(root, `no-${absent}`);
    assert.equal(res.report.overall, 'UNPROVEN', absent);
    assert.equal(res.executed.some(e => e.check === absent), false, absent);
    assert.ok(res.report.missingProof.some(m => m.includes(`deep:${absent}`)), absent);
  }
});

test('fuzz.split: swapped results, zero cases and a combined command missing one class cannot pass', (t) => {
  const root = scratch(t, 'negative');
  const base = { test: `${typedRunner} valid`, check: `${typedRunner} valid`, integration: `${typedRunner} valid` };
  npmRepo(root, { ...base, property: `${typedRunner} swap fuzz`, fuzz: `${typedRunner} swap property` });
  const swapped = run(root, 'swapped');
  assert.notEqual(swapped.report.overall, 'LOCAL_PASS');
  assert.equal(swapped.executed.find(e => e.check === 'property').ok, false);
  assert.equal(swapped.executed.find(e => e.check === 'fuzz').ok, false);
  npmRepo(root, { ...base, property: `${typedRunner} valid`, fuzz: `${typedRunner} empty` });
  assert.notEqual(run(root, 'zero').report.overall, 'LOCAL_PASS');
  npmRepo(root, { ...base, verify: `${typedRunner} only property` });
  const combined = run(root, 'combined', { combinedRunners: { property: { cmd: 'npm run verify' }, fuzz: { cmd: 'npm run verify' } } });
  assert.notEqual(combined.report.overall, 'LOCAL_PASS');
  assert.equal(combined.executed.find(e => e.check === 'property').ok, true);
  assert.equal(combined.executed.find(e => e.check === 'fuzz').ok, false);
});

test('fuzz.split: one property receipt cannot be claimed as fuzz by an old adapter', (t) => {
  const root = scratch(t, 'old-adapter');
  // A real property runner emits property evidence whatever check the caller asks for.
  npmRepo(root, { test: `${typedRunner} valid`, check: `${typedRunner} valid`, integration: `${typedRunner} valid`, property: `${typedRunner} swap property` });
  const res = run(root, 'old', { combinedRunners: { fuzz: { cmd: 'npm run property' } } });
  assert.notEqual(res.report.overall, 'LOCAL_PASS');
  assert.equal(res.executed.find(e => e.check === 'property').ok, true);
  assert.equal(res.executed.find(e => e.check === 'fuzz').ok, false);
});
