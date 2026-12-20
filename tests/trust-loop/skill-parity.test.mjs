import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { folderHash, parityReport } from '../../scripts/trust-loop/skill-parity.mjs';

const git = (cwd, ...a) => spawnSync('git', a, { cwd, encoding: 'utf8' }).stdout.trim();
// Independent oracle: the tree hash git records for skills/<name> in a real repository.
const upstreamHash = (dir) => {
  const repo = mkdtempSync(join(tmpdir(), 'parity-oracle-'));
  try { cpSync(dir, join(repo, 'skills/x'), { recursive: true }); git(repo, 'init', '-q'); git(repo, 'add', '-A'); git(repo, 'write-tree'); return git(repo, 'rev-parse', `${git(repo, 'write-tree')}:skills/x`); }
  finally { rmSync(repo, { recursive: true, force: true }); }
};
const skill = (root, name, body, extra = {}) => {
  mkdirSync(join(root, name, 'references'), { recursive: true });
  writeFileSync(join(root, name, 'SKILL.md'), `---\nname: ${name}\ndescription: d\n---\n${body}\n`);
  writeFileSync(join(root, name, 'references/a.md'), 'ref\n');
  for (const [f, t] of Object.entries(extra)) writeFileSync(join(root, name, f), t);
};
const setup = () => {
  const root = mkdtempSync(join(tmpdir(), 'parity-'));
  const skills = join(root, 'skills');
  skill(skills, 'router', 'Route:\n    ├── UI? ──→ helper\n    └── A11y? ──→ absent-skill');
  skill(skills, 'helper', 'Help.');
  const lock = { skills: Object.fromEntries(['router', 'helper'].map((n) => [n, { source: 'owner/repo', skillFolderHash: upstreamHash(join(skills, n)) }])) };
  return { root, skills, lock };
};

test('parity: folderHash equals the git tree hash upstream records and ignores .DS_Store', () => {
  const { root, skills, lock } = setup();
  writeFileSync(join(skills, 'helper/.DS_Store'), 'junk');
  assert.equal(folderHash(join(skills, 'helper')), lock.skills.helper.skillFolderHash);
  rmSync(root, { recursive: true, force: true });
});

test('parity: matching managed skills pass, but a router arrow to an absent skill is flagged', () => {
  const { root, skills, lock } = setup();
  const r = parityReport({ skillsDir: skills, lock, extraRoots: [] });
  assert.deepEqual(r.modified, []);
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.missingReferences, [{ from: 'router', name: 'absent-skill' }]);
  assert.equal(r.ok, false);
  rmSync(root, { recursive: true, force: true });
});

test('parity: a one-byte local override and a missing managed folder fail', () => {
  const { root, skills, lock } = setup();
  writeFileSync(join(skills, 'helper/references/a.md'), 'ref!\n');
  rmSync(join(skills, 'router'), { recursive: true });
  const r = parityReport({ skillsDir: skills, lock, extraRoots: [] });
  assert.deepEqual(r.modified, ['helper']);
  assert.deepEqual(r.missing, ['router']);
  assert.equal(r.ok, false);
  rmSync(root, { recursive: true, force: true });
});

test('parity: a same-name duplicate from another root makes a managed skill ambiguous', () => {
  const { root, skills, lock } = setup();
  const other = join(root, 'other');
  skill(other, 'helper', 'Shadow copy.');
  skill(skills, 'absent-skill', 'Now installed.');
  const r = parityReport({ skillsDir: skills, lock, extraRoots: [other] });
  assert.deepEqual(r.ambiguous, ['helper']);
  assert.deepEqual(r.missingReferences, []);
  assert.equal(r.ok, false);
  rmSync(root, { recursive: true, force: true });
});

test('parity: a link to the same folder from another root is not a duplicate', () => {
  const { root, skills, lock } = setup();
  skill(skills, 'absent-skill', 'Now installed.');
  const links = join(root, 'links');
  mkdirSync(links);
  symlinkSync(join(skills, 'helper'), join(links, 'helper'));
  const r = parityReport({ skillsDir: skills, lock, extraRoots: [links] });
  assert.deepEqual(r.ambiguous, []);
  assert.equal(r.ok, true);
  rmSync(root, { recursive: true, force: true });
});
