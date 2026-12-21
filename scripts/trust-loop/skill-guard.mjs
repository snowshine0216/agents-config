#!/usr/bin/env node
// Warns after a checkout or merge that deleted skill files the new commit no longer tracks.
// Third-party skills live on disk only (see .gitignore), so crossing the commit that untracked
// them deletes them. Read-only: prints the loss and a restore command, never writes, exits 0.
import { spawnSync } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SKILL_PATH = /^skills\/([^/]+)\//;

export const lostSkills = ({ deleted, exists }) =>
  [...new Set(deleted.filter((p) => SKILL_PATH.test(p) && !exists(p)).map((p) => SKILL_PATH.exec(p)[1]))].sort();

export const warning = ({ names, repo, prev }) => [
  `skill-guard: this checkout removed ${names.length} skill${names.length === 1 ? '' : 's'} that the new commit no longer tracks:`,
  `  ${names.join(' ')}`,
  'If you still use them, restore the files from the previous commit (they stay untracked), then run `make parity`:',
  `git -C '${repo}' restore --source=${prev} --worktree -- ${names.map((n) => `skills/${n}`).join(' ')}`,
].join('\n');

const gitOut = (repo, args) => {
  const res = spawnSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
  return res.status === 0 ? res.stdout : null;
};

const deletedPaths = (repo, prev, next) =>
  (gitOut(repo, ['diff', '--name-only', '--no-renames', '--diff-filter=D', '-z', prev, next, '--', 'skills/']) ?? '')
    .split('\0').filter(Boolean);

export const main = ([prevRef, nextRef]) => {
  const repo = gitOut(process.cwd(), ['rev-parse', '--show-toplevel'])?.trim();
  const prev = repo && gitOut(repo, ['rev-parse', '--verify', '--quiet', `${prevRef}^{commit}`])?.trim();
  if (!prev || /^0+$/.test(prev) || !nextRef) return 0;
  const names = lostSkills({ deleted: deletedPaths(repo, prev, nextRef), exists: (p) => existsSync(join(repo, p)) });
  if (names.length) console.error(warning({ names, repo, prev }));
  return 0;
};

const invokedDirectly = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (invokedDirectly()) process.exitCode = main(process.argv.slice(2));
