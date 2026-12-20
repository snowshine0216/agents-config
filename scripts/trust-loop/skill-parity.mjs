#!/usr/bin/env node
// Managed third-party skills must equal their pinned upstream folders (.skill-lock.json skillFolderHash),
// be unambiguous across skill roots, and route only to skills that are installed.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classifyRegistrations, scanSkillRoots } from './skill-registry.mjs';

const gitIn = (env, args, cwd) => {
  const res = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, ...env } });
  if (res.status !== 0) throw new Error(`git ${args[0]} failed: ${res.stderr}`);
  return res.stdout.trim();
};

// Git tree hash of a folder's contents, as upstream records it, without touching the folder.
export const folderHash = (dir) => {
  const tmp = mkdtempSync(join(tmpdir(), 'skill-hash-'));
  try {
    writeFileSync(join(tmp, 'exclude'), '.DS_Store\n');
    const env = { GIT_DIR: join(tmp, 'git'), GIT_INDEX_FILE: join(tmp, 'index'), GIT_WORK_TREE: dir };
    gitIn(env, ['init', '-q', join(tmp, 'git')], tmp);
    gitIn(env, ['-c', `core.excludesFile=${join(tmp, 'exclude')}`, 'add', '-A', '.'], dir);
    return gitIn(env, ['write-tree'], dir);
  } finally { rmSync(tmp, { recursive: true, force: true }); }
};

const ARROW = /→\s*([a-z0-9]+(?:-[a-z0-9]+)+)\b/g;
const routedNames = (skillsDir, name) => {
  const file = join(skillsDir, name, 'SKILL.md');
  return existsSync(file) ? [...new Set([...readFileSync(file, 'utf8').matchAll(ARROW)].map((m) => m[1]))] : [];
};

export const parityReport = ({ skillsDir, lock, extraRoots = [] }) => {
  const managed = Object.keys(lock.skills ?? {}).sort();
  const present = managed.filter((n) => existsSync(join(skillsDir, n)));
  const missing = managed.filter((n) => !present.includes(n));
  const modified = present.filter((n) => folderHash(join(skillsDir, n)) !== lock.skills[n].skillFolderHash);
  const catalog = classifyRegistrations(scanSkillRoots([skillsDir, ...extraRoots]));
  const ambiguous = managed.filter((n) => catalog[n]?.status === 'ambiguous');
  const missingReferences = present.flatMap((from) => routedNames(skillsDir, from)
    .filter((name) => !existsSync(join(skillsDir, name, 'SKILL.md'))).map((name) => ({ from, name })));
  return { ok: !missing.length && !modified.length && !ambiguous.length && !missingReferences.length, managed: managed.length, missing, modified, ambiguous, missingReferences };
};

const main = () => {
  const home = process.env.HOME ?? homedir();
  const agents = resolve(process.argv[2] ?? join(home, '.agents'));
  const lockFile = join(agents, '.skill-lock.json');
  if (!existsSync(lockFile)) { console.error(`no ${lockFile}`); return 2; }
  const report = parityReport({ skillsDir: join(agents, 'skills'), lock: JSON.parse(readFileSync(lockFile, 'utf8')), extraRoots: [join(home, '.claude/skills'), join(home, '.codex/skills'), join(home, '.gemini/config/skills')] });
  console.log(JSON.stringify(report, null, 2));
  return report.ok ? 0 : 1;
};

const invokedDirectly = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (invokedDirectly()) process.exitCode = main();
