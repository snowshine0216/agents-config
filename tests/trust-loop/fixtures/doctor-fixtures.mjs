// Disposable repositories and helpers for the doctor tests.
import { chmodSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { diagnose } from '../../../scripts/trust-loop/doctor.mjs';
import { POINTER_BLOCK } from '../../../scripts/trust-loop/clients.mjs';

export const VALID_ADAPTER = {
  schema: 'trust-loop/adapter-v1',
  capabilities: [{ id: 'core', paths: ['src/**'] }],
  commands: { unit: 'test' },
  cases: {},
};

const PACKAGE = { scripts: { test: 'echo ok', 'check:fast': 'echo ok', verify: 'echo ok', gate: 'node grade.mjs' } };

export const put = (base, files) => Object.entries(files).forEach(([rel, content]) => {
  mkdirSync(dirname(join(base, rel)), { recursive: true });
  writeFileSync(join(base, rel), typeof content === 'string' ? content : JSON.stringify(content));
});

const writeHome = (home) => put(home, {
  '.agents/AGENTS.md': '# Shared\nPlan before substantive edits.\n',
  '.claude/CLAUDE.md': '<!-- operating-contract:start -->\n@~/.agents/AGENTS.md\n<!-- operating-contract:end -->\n',
  '.codex/AGENTS.md': `${POINTER_BLOCK}\n`,
  '.gemini/GEMINI.md': `${POINTER_BLOCK}\n`,
});

const writeRecords = (repo) => put(repo, Object.fromEntries(['feature-map.md', 'corrections.md', 'criteria.json'].map((r) => [`verification/${r}`, 'fixture record'])));

const sandbox = (prefix) => {
  const root = mkdtempSync(join(tmpdir(), prefix));
  return { root, home: join(root, 'home'), repo: join(root, 'repo') };
};

// Tutor-like layout: CLAUDE.md canonical, skill under .claude/skills.
export const makeGoodFixture = () => {
  const { root, home, repo } = sandbox('agents-g03-');
  writeHome(home);
  writeRecords(repo);
  put(repo, {
    'CLAUDE.md': '# Repo\n', 'AGENTS.md': 'Read CLAUDE.md\n', 'package.json': PACKAGE, 'grade.mjs': '// grader\n',
    '.githooks/pre-push': '#!/bin/sh\nexit 0\n',
    '.claude/skills/verify-app/SKILL.md': '# Verify app\n',
    '.claude/skills/verify-app/features/README.md': '- [Home](home.md)\n',
    '.claude/skills/verify-app/features/home.md': '# Home\n',
  });
  chmodSync(join(repo, '.githooks/pre-push'), 0o755);
  execFileSync('git', ['init'], { cwd: repo, stdio: 'ignore' });
  execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: repo, stdio: 'ignore' });
  return { root, home, repo };
};

// New layout: AGENTS.md canonical, skill under .agents/skills with a .claude symlink.
export const makeNew1BFixture = () => {
  const { root, home, repo } = sandbox('agents-1b-doc-');
  writeHome(home);
  writeRecords(repo);
  put(repo, {
    'AGENTS.md': '# App\n', 'CLAUDE.md': '@AGENTS.md\n', 'GEMINI.md': '@./AGENTS.md\n', 'package.json': PACKAGE, 'grade.mjs': '// grader\n',
    '.agents/skills/verify-app/SKILL.md': '# Verify app\n',
    '.agents/skills/verify-app/features/README.md': '- [Home](home.md)\n',
    '.agents/skills/verify-app/features/home.md': '# Home\n',
  });
  mkdirSync(join(repo, '.claude/skills'), { recursive: true });
  symlinkSync('../../.agents/skills/verify-app', join(repo, '.claude/skills/verify-app'));
  return { root, home, repo };
};

export const doctorOf = (f) => diagnose({ homeDir: f.home, repoDir: f.repo, which: () => true });

export const withFixture = (make, body) => {
  const fixture = make();
  try { return body(fixture); } finally { rmSync(fixture.root, { recursive: true, force: true }); }
};

export const withOutside = (make, body) => withFixture(make, (f) => {
  const outside = mkdtempSync(join(tmpdir(), 'agents-1b-outside-'));
  try { return body(f, outside); } finally { rmSync(outside, { recursive: true, force: true }); }
});
