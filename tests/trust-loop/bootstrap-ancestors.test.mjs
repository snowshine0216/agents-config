import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readdirSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bootstrapProject } from '../../scripts/trust-loop/bootstrap.mjs';

const withRepo = (setup, body) => {
  const root = mkdtempSync(join(tmpdir(), 'agents-1b-anc-'));
  const repo = join(root, 'repo');
  const outside = join(root, 'outside');
  mkdirSync(repo);
  mkdirSync(outside);
  try { setup({ repo, outside }); body({ repo, outside }); } finally { rmSync(root, { recursive: true, force: true }); }
};

const symlinkedAncestor = ({ repo, outside }) => symlinkSync(outside, join(repo, 'verification'));
const nestedAncestor = ({ repo, outside }) => {
  mkdirSync(join(repo, '.agents/skills/verify-orders'), { recursive: true });
  symlinkSync(outside, join(repo, '.agents/skills/verify-orders/features'));
};

const cases = [['symlinked ancestor directory', symlinkedAncestor], ['nested symlinked skill features directory', nestedAncestor]];

for (const [label, setup] of cases) {
  test(`ancestor safety: ${label} is a conflict and the external directory is unchanged`, () => {
    withRepo(setup, ({ repo, outside }) => {
      const dry = bootstrapProject({ repoDir: repo, dryRun: true, projectName: 'orders' });
      assert.ok(dry.conflicts.some((c) => /symlink/.test(c.reason)), 'dry-run reports the symlink conflict');
      const applied = bootstrapProject({ repoDir: repo, dryRun: false, projectName: 'orders' });
      assert.deepEqual(applied.conflicts, dry.conflicts);
      assert.deepEqual(readdirSync(outside), []);
    });
  });
}
