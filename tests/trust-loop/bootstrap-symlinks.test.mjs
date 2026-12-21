// Bootstrap symlink safety: parents, occupied destinations, dangling files and CLI exit codes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapProject } from '../../scripts/trust-loop/bootstrap.mjs';
import { withRepoAndOutside, withTmp } from './fixtures/tmp-dirs.mjs';

const BOOTSTRAP_CLI = fileURLToPath(new URL('../../scripts/trust-loop/bootstrap.mjs', import.meta.url));
const boot = (repo, dryRun) => bootstrapProject({ repoDir: repo, dryRun, projectName: 'orders' });

for (const parentRel of ['.agents', '.agents/skills', '.claude', '.claude/skills']) {
  test(`symlinked parent ${parentRel} is refused without modifying anything`, () => withRepoAndOutside('sympar', ({ repo, outside }) => {
    const target = join(repo, parentRel);
    mkdirSync(join(target, '..'), { recursive: true });
    symlinkSync(outside, target);
    const dry = boot(repo, true);
    assert.ok(dry.conflicts.length > 0);
    assert.deepEqual(dry.links, []);
    assert.ok(boot(repo, false).conflicts.length > 0);
    assert.deepEqual([lstatSync(target).isSymbolicLink(), readlinkSync(target)], [true, outside]);
    assert.deepEqual([existsSync(join(outside, 'verify-orders')), existsSync(join(outside, 'skills'))], [false, false]);
  }));
}

const OCCUPIED = {
  file: { make: (dst) => writeFileSync(dst, 'keep-me'), check: (dst) => assert.equal(readFileSync(dst, 'utf8'), 'keep-me') },
  dir: { make: (dst) => mkdirSync(dst), check: (dst) => assert.equal(lstatSync(dst).isDirectory(), true) },
  dangling: { make: (dst) => symlinkSync('../../does-not-exist', dst), check: (dst) => assert.equal(readlinkSync(dst), '../../does-not-exist') },
  'wrong-target-inside': { make: (dst, { repo }) => { mkdirSync(join(repo, 'other')); symlinkSync('../../other', dst); }, check: (dst) => assert.equal(readlinkSync(dst), '../../other') },
  'wrong-target-outside': { make: (dst, { outside }) => { writeFileSync(join(outside, 'SKILL.md'), '# external\n'); symlinkSync(outside, dst); }, check: (dst, { outside }) => assert.equal(readlinkSync(dst), outside) },
};

for (const [kind, { make, check }] of Object.entries(OCCUPIED)) {
  test(`occupied destination (${kind}) is a conflict and is never overwritten`, () => withRepoAndOutside('occ', (ctx) => {
    mkdirSync(join(ctx.repo, '.claude/skills'), { recursive: true });
    const dst = join(ctx.repo, '.claude/skills/verify-orders');
    make(dst, ctx);
    const dry = boot(ctx.repo, true);
    assert.ok(dry.conflicts.length > 0, 'dry-run conflict');
    assert.deepEqual(dry.links, []);
    assert.ok(boot(ctx.repo, false).conflicts.length > 0, 'apply conflict');
    check(dst, ctx);
  }));
}

for (const name of ['AGENTS.md', 'GEMINI.md']) {
  test(`dangling symlink at ${name} is a conflict and never written through`, () => withRepoAndOutside('dangling', ({ repo, outside }) => {
    const outsideTarget = join(outside, 'target.md');
    symlinkSync(outsideTarget, join(repo, name));
    const res = bootstrapProject({ repoDir: repo, dryRun: false, includeGemini: true });
    assert.ok(res.conflicts.some((c) => c.path === name), name);
    assert.equal(existsSync(outsideTarget), false);
    assert.equal(lstatSync(join(repo, name)).isSymbolicLink(), true);
  }));
}

const cli = (...args) => spawnSync(process.execPath, [BOOTSTRAP_CLI, ...args], { encoding: 'utf8' });

test('bootstrap CLI exits 0 when clean', () => withTmp('cli-clean', (dir) => {
  const run = cli('--repo', dir, '--dry-run');
  assert.equal(run.status, 0);
  assert.deepEqual(JSON.parse(run.stdout).conflicts, []);
}));

test('bootstrap CLI exits 1 when conflicts are detected', () => withTmp('cli-conflict', (dir) => {
  mkdirSync(join(dir, '.claude/skills'), { recursive: true });
  writeFileSync(join(dir, '.claude/skills/verify-orders'), 'occupied');
  const run = cli('--repo', dir, '--dry-run', '--name', 'orders');
  assert.equal(run.status, 1);
  assert.ok(JSON.parse(run.stdout).conflicts.length > 0);
}));
