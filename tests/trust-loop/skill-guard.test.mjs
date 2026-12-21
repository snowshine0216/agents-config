import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lostSkills } from '../../scripts/trust-loop/skill-guard.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const ENV = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' };
const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8', env: ENV });
const put = (dir, rel, text) => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), text); };

// main tracks skills/a and skills/keep; branch `untrack` stops tracking skills/a, as PR #16 did.
const fixture = () => {
  const dir = mkdtempSync(join(tmpdir(), 'skill-guard-'));
  git(dir, 'init', '-q', '-b', 'main');
  for (const hook of ['post-checkout', 'post-merge']) copyFileSync(join(ROOT, '.githooks', hook), join(dir, '.git', hook));
  put(dir, 'scripts/trust-loop/skill-guard.mjs', '');
  copyFileSync(join(ROOT, 'scripts/trust-loop/skill-guard.mjs'), join(dir, 'scripts/trust-loop/skill-guard.mjs'));
  put(dir, '.git/info/exclude', 'scripts/\n');
  git(dir, 'config', 'core.hooksPath', '.git');
  put(dir, 'skills/a/SKILL.md', 'a'); put(dir, 'skills/a/references/x.md', 'x'); put(dir, 'skills/keep/SKILL.md', 'k');
  git(dir, 'add', '.'); git(dir, 'commit', '-qm', 'track');
  git(dir, 'checkout', '-q', '-b', 'untrack');
  put(dir, '.gitignore', '/skills/a/\n');
  git(dir, 'rm', '-rq', '--cached', 'skills/a'); git(dir, 'add', '.gitignore'); git(dir, 'commit', '-qm', 'untrack a');
  return dir;
};

test('lostSkills names each skill with a deleted path that is gone from disk, once', () => {
  const deleted = ['skills/a/SKILL.md', 'skills/a/references/x.md', 'skills/b/SKILL.md', 'docs/x.md'];
  assert.deepEqual(lostSkills({ deleted, exists: (p) => p.startsWith('skills/b') }), ['a']);
  assert.deepEqual(lostSkills({ deleted: [], exists: () => false }), []);
});

test('post-checkout warns when switching commits deleted skill files and prints a working restore', () => {
  const dir = fixture();
  git(dir, 'checkout', '-q', 'main');
  const res = git(dir, 'checkout', 'untrack');
  const gone = !existsSync(join(dir, 'skills/a/SKILL.md'));
  const cmd = /git -C .+ restore .*$/m.exec(res.stderr)?.[0];
  const restored = cmd && spawnSync('sh', ['-c', cmd], { encoding: 'utf8' });
  const back = existsSync(join(dir, 'skills/a/SKILL.md')) && existsSync(join(dir, 'skills/a/references/x.md'));
  const clean = git(dir, 'status', '--porcelain').stdout;
  rmSync(dir, { recursive: true, force: true });
  assert.equal(res.status, 0);
  assert.ok(gone, 'the fixture reproduces the deletion');
  assert.match(res.stderr, /skill-guard: .*1 skill.*\n.*\ba\b/);
  assert.doesNotMatch(res.stderr, /\bkeep\b/);
  assert.equal(restored?.status, 0, restored?.stderr);
  assert.ok(back, 'the printed command restores every deleted file');
  assert.equal(clean, '', 'restored files stay untracked and ignored');
});

test('post-merge warns after a fast-forward pull that deleted skill files', () => {
  const dir = fixture();
  git(dir, 'checkout', '-q', 'main');
  const res = git(dir, 'merge', '--ff-only', 'untrack');
  rmSync(dir, { recursive: true, force: true });
  assert.equal(res.status, 0);
  assert.match(res.stderr, /skill-guard: .*\n.*\ba\b/);
});

test('hooks stay silent and write nothing when no skill file was lost', () => {
  const dir = fixture();
  const back = git(dir, 'checkout', 'main');
  const fileCheckout = git(dir, 'checkout', 'main', '--', 'skills/keep/SKILL.md');
  const same = git(dir, 'checkout', '-b', 'other');
  const status = git(dir, 'status', '--porcelain').stdout;
  rmSync(dir, { recursive: true, force: true });
  for (const res of [back, fileCheckout, same]) assert.doesNotMatch(res.stderr, /skill-guard/);
  assert.equal(status, '');
});
