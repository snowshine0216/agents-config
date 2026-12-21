// 1B Python orders pilot: onboarding idempotency and porting to renamed modules and Make targets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { renameSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { bootstrapProject } from '../../scripts/trust-loop/bootstrap.mjs';
import { diagnose } from '../../scripts/trust-loop/doctor.mjs';
import { DECODE_VARIANTS, DEFAULT_LAYOUT, PORTED_LAYOUT } from './fixtures/python-orders-app.mjs';
import { createPythonOrdersRepo } from './fixtures/python-orders.mjs';
import { changedRepo, runArgs, runThenVerify, withSandbox } from './fixtures/pilot-harness.mjs';

test('Python pilot Control 1: onboarding, doctor, and rename idempotency', () => withSandbox('py-pilot-c1-', ({ root, repo }) => {
  createPythonOrdersRepo(repo);
  const first = bootstrapProject({ repoDir: repo, dryRun: false, projectName: 'orders' });
  assert.deepEqual(first.conflicts, []);
  assert.equal(first.layout, 'agents');
  assert.ok(first.created.includes('.agents/skills/verify-orders/SKILL.md'));
  assert.deepEqual(first.links, [{ link: '.claude/skills/verify-orders', target: '../../.agents/skills/verify-orders' }]);
  const doc = diagnose({ repoDir: repo });
  assert.equal(doc.ok, true, JSON.stringify(doc.issues));
  assert.equal(doc.policyWiring.staticallyWired, true);
  assert.equal(doc.policyWiring.enforced, false);
  const renamed = join(root, 'renamed-orders-worktree');
  renameSync(repo, renamed);
  const second = bootstrapProject({ repoDir: renamed, dryRun: false });
  assert.deepEqual([second.created, second.links, second.conflicts], [[], [], []]);
}));

const portedVerdict = (name, layout, variant) => withSandbox(`py-pilot-c4-${name}-`, ({ home, repo, out }) => {
  const { base } = changedRepo(repo, { [layout.decodePath]: variant }, { layout });
  const { verdict } = runThenVerify(home, runArgs(repo, base, 'P4', 'p1', out));
  return { code: verdict.code, rules: Object.fromEntries(Object.entries(verdict.json.rules).map(([k, r]) => [k, r.verdict])) };
});

test('Python pilot Control 4: porting to renamed modules and Make targets preserves normalized verdicts', () => {
  const ok = `${DECODE_VARIANTS.ok}# refactor\n`;
  const origOk = portedVerdict('orig-ok', DEFAULT_LAYOUT, ok);
  assert.equal(origOk.code, 0);
  assert.deepEqual(portedVerdict('port-ok', PORTED_LAYOUT, ok), origOk);
  const origFail = portedVerdict('orig-fail', DEFAULT_LAYOUT, DECODE_VARIANTS.allowsOverlongKey);
  assert.equal(origFail.code, 1);
  assert.deepEqual(portedVerdict('port-fail', PORTED_LAYOUT, DECODE_VARIANTS.allowsOverlongKey), origFail);
});
