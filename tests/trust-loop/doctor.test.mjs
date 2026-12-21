import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { diagnose } from '../../scripts/trust-loop/doctor.mjs';
import { POINTER_BLOCK } from '../../scripts/trust-loop/clients.mjs';

const makeGoodFixture = () => {
  const root = mkdtempSync(join(tmpdir(), 'agents-g03-'));
  const home = join(root, 'home');
  const repo = join(root, 'repo');
  mkdirSync(join(home, '.agents'), { recursive: true });
  mkdirSync(join(home, '.claude'), { recursive: true });
  mkdirSync(join(home, '.codex'), { recursive: true });
  mkdirSync(join(home, '.gemini'), { recursive: true });
  writeFileSync(join(home, '.agents/AGENTS.md'), '# Shared\nPlan before substantive edits.\n');
  writeFileSync(join(home, '.claude/CLAUDE.md'), '<!-- operating-contract:start -->\n@~/.agents/AGENTS.md\n<!-- operating-contract:end -->\n');
  writeFileSync(join(home, '.codex/AGENTS.md'), `${POINTER_BLOCK}\n`);
  writeFileSync(join(home, '.gemini/GEMINI.md'), `${POINTER_BLOCK}\n`);
  mkdirSync(join(repo, '.githooks'), { recursive: true });
  mkdirSync(join(repo, '.claude/skills/verify-app/features'), { recursive: true });
  writeFileSync(join(repo, 'CLAUDE.md'), '# Repo\n');
  writeFileSync(join(repo, 'AGENTS.md'), 'Read CLAUDE.md\n');
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ scripts: { test: 'echo ok', 'check:fast': 'echo ok', verify: 'echo ok', gate: 'node grade.mjs' } }));
  writeFileSync(join(repo, 'grade.mjs'), '// Fixture grader entrypoint; never executed by static doctor.\n');
  mkdirSync(join(repo, 'verification'));
  for (const record of ['feature-map.md', 'corrections.md', 'criteria.json']) writeFileSync(join(repo, 'verification', record), 'fixture record');
  writeFileSync(join(repo, '.claude/skills/verify-app/SKILL.md'), '# Verify app\n');
  writeFileSync(join(repo, '.githooks/pre-push'), '#!/bin/sh\nexit 0\n');
  chmodSync(join(repo, '.githooks/pre-push'), 0o755);
  writeFileSync(join(repo, '.claude/skills/verify-app/features/README.md'), '- [Home](home.md)\n');
  writeFileSync(join(repo, '.claude/skills/verify-app/features/home.md'), '# Home\n');
  execFileSync('git', ['init'], { cwd: repo, stdio: 'ignore' });
  execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: repo, stdio: 'ignore' });
  return { root, home, repo };
};

test('G03: doctor passes on a clean fixture and diagnoses broken pointer, command, hook and recipe precisely', () => {
  const { root, home, repo } = makeGoodFixture();
  try {
    const clean = diagnose({ homeDir: home, repoDir: repo, which: () => true });
    assert.equal(clean.ok, true, JSON.stringify(clean.issues));

    // Break pointer, command, hook, and feature recipe simultaneously
    rmSync(join(repo, 'CLAUDE.md'));
    writeFileSync(join(repo, 'package.json'), JSON.stringify({ scripts: { test: 'echo ok' } }));
    chmodSync(join(repo, '.githooks/pre-push'), 0o644);
    rmSync(join(repo, '.claude/skills/verify-app/features/home.md'));

    const broken = diagnose({ homeDir: home, repoDir: repo, which: () => true });
    assert.equal(broken.ok, false);
    const codes = new Set(broken.issues.map((i) => i.code));
    assert.ok(codes.has('broken-pointer'));
    assert.ok(codes.has('missing-command'));
    assert.ok(codes.has('non-executable-hook'));
    assert.ok(codes.has('missing-recipe'));
    for (const item of broken.issues) {
      assert.ok(item.resource && item.problem && item.remedy);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('G03: doctor ignores non-local CLAUDE.md paths such as ~/.claude/CLAUDE.md while flagging repo-local CLAUDE.md', () => {
  const { root, home, repo } = makeGoodFixture();
  try {
    rmSync(join(repo, 'CLAUDE.md'));
    for (const ref of ['~/.claude/CLAUDE.md', 'docs/CLAUDE.md', '../CLAUDE.md']) {
      writeFileSync(join(repo, 'AGENTS.md'), `Global settings live in \`${ref}\`.\n`);
      const res = diagnose({ homeDir: home, repoDir: repo, which: () => true });
      assert.equal(res.issues.some((i) => i.code === 'broken-pointer'), false, ref);
    }
    for (const ref of ['CLAUDE.md', './CLAUDE.md']) {
      writeFileSync(join(repo, 'AGENTS.md'), `Read ${ref}\n`);
      const res = diagnose({ homeDir: home, repoDir: repo, which: () => true });
      assert.equal(res.issues.some((i) => i.code === 'broken-pointer'), true, ref);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});
