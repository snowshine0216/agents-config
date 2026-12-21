// Pilot decoder controls: capability gaps, sensitivity to broken decoders, and a clean decoder change.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { DECODE_VARIANTS } from './fixtures/python-orders-app.mjs';
import { commitRepo, createPythonOrdersRepo, writeRepoFiles } from './fixtures/python-orders.mjs';
import { changedRepo, cli, runArgs, runThenVerify, withSandbox } from './fixtures/pilot-harness.mjs';

test('decoder change without property or fuzz commands is an UNPROVEN planning gap', () => withSandbox('py-pilot-gap-', ({ home, repo }) => {
  const { layout, base } = createPythonOrdersRepo(repo, { withPropertyFuzz: false });
  writeRepoFiles(repo, { [layout.decodePath]: `${DECODE_VARIANTS.ok}# changed\n` });
  commitRepo(repo, 'touch decoder');
  const plan = cli(home, 'plan', '--repo', repo, '--base', base);
  assert.equal(plan.code, 2);
  assert.ok(['property', 'fuzz'].every((id) => plan.json.requiredClasses.includes(id)));
  assert.ok(['property', 'fuzz'].every((id) => plan.json.gaps.some((g) => g.rule === 'check.classes' && g.id === id)));
  assert.ok(plan.json.obligations.some((o) => o.rule === 'impact.coverage'));
}));

for (const [name, variant] of [['truncates the key', DECODE_VARIANTS.truncatesKey], ['allows an overlong key', DECODE_VARIANTS.allowsOverlongKey]]) {
  test(`decoder that ${name} fails behavior.proof`, () => withSandbox('py-pilot-sens-', ({ home, repo, out }) => {
    const { base } = changedRepo(repo, (layout) => ({ [layout.decodePath]: variant }));
    const { run, verdict } = runThenVerify(home, runArgs(repo, base, 'P2', 's1', out));
    assert.equal(run.code, 1);
    assert.equal(verdict.json.rules['behavior.proof'].verdict, 'FAIL');
  }));
}

test('clean decoder change proves with separate property and fuzz results', () => withSandbox('py-pilot-clean-', ({ home, repo, out }) => {
  const { base } = changedRepo(repo, (layout) => ({ [layout.decodePath]: `${DECODE_VARIANTS.ok}# clean change\n` }));
  const { run, verdict } = runThenVerify(home, runArgs(repo, base, 'P2', 'ok1', out));
  assert.equal(run.code, 0);
  assert.equal(verdict.code, 0);
  const classes = run.json.attempts.map((a) => a.class);
  assert.ok(classes.includes('property') && classes.includes('fuzz'));
  assert.notEqual(join(run.json.attemptDir, 'results/property'), join(run.json.attemptDir, 'results/fuzz'));
}));
