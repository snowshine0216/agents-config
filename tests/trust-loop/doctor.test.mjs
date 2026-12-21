import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { diagnose } from '../../scripts/trust-loop/doctor.mjs';

const makeGoodFixture = () => {
  const root = mkdtempSync(join(tmpdir(), 'agents-g03-'));
  const home = join(root, 'home');
  const repo = join(root, 'repo');
  mkdirSync(join(home, '.agents'), { recursive: true });
  mkdirSync(join(home, '.claude'), { recursive: true });
  mkdirSync(join(home, '.codex'), { recursive: true });
  mkdirSync(join(home, '.gemini'), { recursive: true });
  writeFileSync(join(home, '.agents/OPERATING-CONTRACT.md'), '# Contract\n');
  for (const p of ['.claude/CLAUDE.md', '.codex/AGENTS.md', '.gemini/GEMINI.md']) {
    writeFileSync(join(home, p), 'Read ~/.agents/OPERATING-CONTRACT.md\n');
  }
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

const makeNew1BFixture = () => {
  const root = mkdtempSync(join(tmpdir(), 'agents-1b-doc-'));
  const home = join(root, 'home');
  const repo = join(root, 'repo');
  mkdirSync(join(home, '.agents'), { recursive: true });
  mkdirSync(join(home, '.claude'), { recursive: true });
  mkdirSync(join(home, '.codex'), { recursive: true });
  mkdirSync(join(home, '.gemini'), { recursive: true });
  writeFileSync(join(home, '.agents/OPERATING-CONTRACT.md'), '# Contract\n');
  for (const p of ['.claude/CLAUDE.md', '.codex/AGENTS.md', '.gemini/GEMINI.md']) {
    writeFileSync(join(home, p), 'Read ~/.agents/OPERATING-CONTRACT.md\n');
  }
  mkdirSync(join(repo, '.agents/skills/verify-app/features'), { recursive: true });
  mkdirSync(join(repo, '.claude/skills'), { recursive: true });
  writeFileSync(join(repo, 'AGENTS.md'), '# App\n');
  writeFileSync(join(repo, 'CLAUDE.md'), '@AGENTS.md\n');
  writeFileSync(join(repo, 'GEMINI.md'), '@./AGENTS.md\n');
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ scripts: { test: 'echo ok', 'check:fast': 'echo ok', verify: 'echo ok', gate: 'node grade.mjs' } }));
  writeFileSync(join(repo, 'grade.mjs'), '// grader\n');
  mkdirSync(join(repo, 'verification'));
  for (const r of ['feature-map.md', 'corrections.md', 'criteria.json']) writeFileSync(join(repo, 'verification', r), 'ok');
  writeFileSync(join(repo, '.agents/skills/verify-app/SKILL.md'), '# Verify app\n');
  writeFileSync(join(repo, '.agents/skills/verify-app/features/README.md'), '- [Home](home.md)\n');
  writeFileSync(join(repo, '.agents/skills/verify-app/features/home.md'), '# Home\n');
  symlinkSync('../../.agents/skills/verify-app', join(repo, '.claude/skills/verify-app'));
  return { root, home, repo };
};

const VALID_ADAPTER = {
  schema: 'trust-loop/adapter-v1',
  capabilities: [{ id: 'core', paths: ['src/**'] }],
  commands: { unit: 'test' },
  cases: {},
};

test('1B: doctor passes on new AGENTS.md-canonical layout and Tutor-like CLAUDE.md-canonical layout', () => {
  const fresh = makeNew1BFixture();
  const tutor = makeGoodFixture();
  try {
    const freshRes = diagnose({ homeDir: fresh.home, repoDir: fresh.repo, which: () => true });
    assert.equal(freshRes.ok, true, JSON.stringify(freshRes.issues));

    mkdirSync(join(tutor.repo, '.agents/skills'), { recursive: true });
    symlinkSync('../../.claude/skills/verify-app', join(tutor.repo, '.agents/skills/verify-app'));
    const tutorRes = diagnose({ homeDir: tutor.home, repoDir: tutor.repo, which: () => true });
    assert.equal(tutorRes.ok, true, JSON.stringify(tutorRes.issues));
  } finally {
    rmSync(fresh.root, { recursive: true, force: true });
    rmSync(tutor.root, { recursive: true, force: true });
  }
});

test('1B: doctor flags broken CLAUDE.md and GEMINI.md imports and reciprocal pointers', () => {
  const { root, home, repo } = makeNew1BFixture();
  try {
    rmSync(join(repo, 'AGENTS.md'));
    const missingAgents = diagnose({ homeDir: home, repoDir: repo, which: () => true });
    const brokenResources = missingAgents.issues.filter((i) => i.code === 'broken-pointer').map((i) => i.resource);
    assert.ok(brokenResources.some((r) => r.endsWith('CLAUDE.md')));
    assert.ok(brokenResources.some((r) => r.endsWith('GEMINI.md')));

    writeFileSync(join(repo, 'AGENTS.md'), 'Read CLAUDE.md\n');
    writeFileSync(join(repo, 'GEMINI.md'), '@./CLAUDE.md\n');
    const reciprocal = diagnose({ homeDir: home, repoDir: repo, which: () => true });
    assert.ok(reciprocal.issues.some((i) => i.code === 'reciprocal-pointer'));

    rmSync(join(repo, 'CLAUDE.md'));
    const missingClaude = diagnose({ homeDir: home, repoDir: repo, which: () => true });
    assert.ok(missingClaude.issues.filter((i) => i.code === 'broken-pointer').some((i) => i.resource.endsWith('GEMINI.md')));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('1B: doctor flags symlinked skill parent directories and skill symlinks escaping repo root as unsafe-skill-link', () => {
  const par = makeNew1BFixture();
  const esc = makeNew1BFixture();
  const outside = mkdtempSync(join(tmpdir(), 'agents-1b-outside-'));
  try {
    rmSync(join(par.repo, '.claude/skills'), { recursive: true, force: true });
    symlinkSync(outside, join(par.repo, '.claude/skills'));
    const parRes = diagnose({ homeDir: par.home, repoDir: par.repo, which: () => true });
    assert.ok(parRes.issues.some((i) => i.code === 'unsafe-skill-link'));

    writeFileSync(join(outside, 'SKILL.md'), '# external\n');
    rmSync(join(esc.repo, '.claude/skills/verify-app'));
    symlinkSync(outside, join(esc.repo, '.claude/skills/verify-app'));
    const escRes = diagnose({ homeDir: esc.home, repoDir: esc.repo, which: () => true });
    assert.ok(escRes.issues.some((i) => i.code === 'unsafe-skill-link'));

    rmSync(join(esc.repo, '.claude/skills/verify-app'));
    symlinkSync('../../missing-skill', join(esc.repo, '.claude/skills/verify-app'));
    const dangRes = diagnose({ homeDir: esc.home, repoDir: esc.repo, which: () => true });
    assert.ok(dangRes.issues.some((i) => i.code === 'broken-skill-link'));
  } finally {
    rmSync(par.root, { recursive: true, force: true });
    rmSync(esc.root, { recursive: true, force: true });
    rmSync(outside, { recursive: true, force: true });
  }
});

test('1B: doctor validates .trust-loop/adapter.json and detects wired vs unwired callers without claiming enforcement', () => {
  const { root, home, repo } = makeNew1BFixture();
  try {
    mkdirSync(join(repo, '.trust-loop'), { recursive: true });
    writeFileSync(join(repo, '.trust-loop/adapter.json'), '{"schema":"wrong"}\n');
    const invalid = diagnose({ homeDir: home, repoDir: repo, which: () => true });
    assert.ok(invalid.issues.some((i) => i.code === 'invalid-policy' && i.resource.endsWith('.trust-loop/adapter.json')));

    writeFileSync(join(repo, '.trust-loop/adapter.json'), JSON.stringify(VALID_ADAPTER));
    writeFileSync(join(repo, 'Makefile'), '# node scripts/trust-loop/trust-loop.mjs verify\ntest:\n\techo ok\n');
    const commentOnly = diagnose({ homeDir: home, repoDir: repo, which: () => true });
    assert.ok(commentOnly.issues.some((i) => i.code === 'unwired-policy'));
    assert.equal(commentOnly.policyWiring.detected, true);
    assert.equal(commentOnly.policyWiring.staticallyWired, false);
    assert.equal(commentOnly.policyWiring.enforced, false);
    assert.equal(commentOnly.policyWiring.runtimeExecution, 'UNPROVEN');

    writeFileSync(join(repo, 'Makefile'), 'gate:\n\tnode scripts/trust-loop/trust-loop.mjs verify --repo .\n');
    const viaMakefile = diagnose({ homeDir: home, repoDir: repo, which: () => true });
    assert.equal(viaMakefile.ok, true, JSON.stringify(viaMakefile.issues));
    assert.equal(viaMakefile.policyWiring.staticallyWired, true);
    assert.equal(viaMakefile.policyWiring.enforced, false);
    assert.equal(viaMakefile.policyWiring.runtimeExecution, 'UNPROVEN');
    assert.ok(viaMakefile.policyWiring.callers.includes('Makefile'));

    rmSync(join(repo, 'Makefile'));
    mkdirSync(join(repo, '.github/workflows'), { recursive: true });
    writeFileSync(join(repo, '.github/workflows/verify.yml'), 'steps:\n  - run: node trust-loop.mjs run --adapter .trust-loop/adapter.json\n');
    const viaWorkflow = diagnose({ homeDir: home, repoDir: repo, which: () => true });
    assert.equal(viaWorkflow.ok, true, JSON.stringify(viaWorkflow.issues));
    assert.ok(viaWorkflow.policyWiring.callers.includes('.github/workflows/verify.yml'));

    rmSync(join(repo, '.github/workflows/verify.yml'));
    writeFileSync(join(repo, 'package.json'), JSON.stringify({
      scripts: { test: 'echo ok', 'check:fast': 'echo ok', verify: 'node scripts/trust-loop/trust-loop.mjs verify', gate: 'node grade.mjs' },
    }));
    const viaPkg = diagnose({ homeDir: home, repoDir: repo, which: () => true });
    assert.equal(viaPkg.ok, true, JSON.stringify(viaPkg.issues));
    assert.ok(viaPkg.policyWiring.callers.includes('package.json'));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
