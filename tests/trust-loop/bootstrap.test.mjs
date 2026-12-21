import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync, mkdirSync, symlinkSync, lstatSync, readlinkSync, realpathSync, renameSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapProject } from '../../scripts/trust-loop/bootstrap.mjs';

const BOOTSTRAP_CLI = fileURLToPath(new URL('../../scripts/trust-loop/bootstrap.mjs', import.meta.url));

test('G06 / Checkpoint 4b: bootstrap dry-run writes nothing, preserves existing CLAUDE.md-canonical layout, and second run has zero diff', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agents-g06-'));
  try {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'custom-app', scripts: { test: 'node --test custom.mjs' } }));
    writeFileSync(join(dir, 'CLAUDE.md'), '# Existing Custom Instructions\nKeep me intact.\n');

    const dry = bootstrapProject({ repoDir: dir, dryRun: true });
    assert.equal(dry.stack, 'node');
    assert.equal(dry.layout, 'claude');
    assert.ok(dry.skipped.includes('CLAUDE.md'));
    assert.ok(dry.created.includes('AGENTS.md'));
    assert.equal(dry.created.includes('GEMINI.md'), false);
    assert.deepEqual(dry.conflicts, []);
    assert.equal(existsSync(join(dir, 'AGENTS.md')), false);

    const first = bootstrapProject({ repoDir: dir, dryRun: false });
    assert.ok(first.created.includes('verification/feature-map.md'));
    assert.ok(first.created.includes('verification/corrections.md'));
    assert.equal(readFileSync(join(dir, 'CLAUDE.md'), 'utf8'), '# Existing Custom Instructions\nKeep me intact.\n');
    assert.equal(readFileSync(join(dir, 'AGENTS.md'), 'utf8'), 'Read and follow [CLAUDE.md](CLAUDE.md) for this repository.\n');
    // No dependencies added
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    assert.equal(pkg.dependencies, undefined);
    assert.equal(pkg.devDependencies, undefined);

    // Second run: zero unintended diff
    const second = bootstrapProject({ repoDir: dir, dryRun: false });
    assert.deepEqual(second.created, []);
    assert.deepEqual(second.links, []);
    assert.deepEqual(second.conflicts, []);
    assert.equal(second.skipped.length, first.created.length + first.skipped.length + first.links.length);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('P03 regression: Python + Makefile project uses AGENTS.md source layout, prefers Makefile targets, and wires check-fast cleanly', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agents-p03-py-'));
  try {
    writeFileSync(join(dir, 'pyproject.toml'), '[project]\nname = "py-pilot"\n');
    writeFileSync(join(dir, 'Makefile'), 'test:\n\tpython3 -m unittest\ncheck-fast:\n\tpython3 -m unittest\nverify:\n\tpython3 scripts/verify.py\n');
    const res = bootstrapProject({ repoDir: dir, dryRun: false });
    assert.equal(res.stack, 'python');
    assert.equal(res.projectName, 'py-pilot');
    assert.equal(res.layout, 'agents');
    assert.equal(res.runners.test, 'make test');
    assert.equal(res.runners['check-fast'], 'make check-fast');
    const agentsMd = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
    assert.match(agentsMd, /`make check-fast`/);
    assert.match(agentsMd, /`make verify`/);
    assert.equal(agentsMd.includes('~/'), false);
    assert.equal(readFileSync(join(dir, 'CLAUDE.md'), 'utf8'), '@AGENTS.md\n');
    assert.equal(existsSync(join(dir, '.agents/skills/verify-py-pilot/SKILL.md')), true);
    assert.equal(lstatSync(join(dir, '.claude/skills/verify-py-pilot')).isSymbolicLink(), true);
    assert.equal(readlinkSync(join(dir, '.claude/skills/verify-py-pilot')), '../../.agents/skills/verify-py-pilot');
    // Re-running must be a no-op
    const second = bootstrapProject({ repoDir: dir, dryRun: true });
    assert.deepEqual(second.created, []);
    assert.deepEqual(second.links, []);
    assert.deepEqual(second.conflicts, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('new empty repo dry-run proposes AGENTS.md canonical layout, .agents skill, and relative .claude symlink without writing', () => {
  const parent = mkdtempSync(join(tmpdir(), 'agents-1b-empty-'));
  const dir = join(parent, 'Orders_App');
  mkdirSync(dir);
  try {
    const dry = bootstrapProject({ repoDir: dir, dryRun: true });
    assert.equal(dry.projectName, 'orders-app');
    assert.equal(dry.layout, 'agents');
    assert.ok(dry.created.includes('AGENTS.md'));
    assert.ok(dry.created.includes('CLAUDE.md'));
    assert.equal(dry.created.includes('GEMINI.md'), false);
    assert.ok(dry.created.includes('.agents/skills/verify-orders-app/SKILL.md'));
    assert.ok(dry.created.includes('.agents/skills/verify-orders-app/features/README.md'));
    assert.deepEqual(dry.links, [{ link: '.claude/skills/verify-orders-app', target: '../../.agents/skills/verify-orders-app' }]);
    assert.deepEqual(dry.conflicts, []);
    assert.equal(existsSync(join(dir, 'AGENTS.md')), false);
    assert.equal(existsSync(join(dir, 'CLAUDE.md')), false);
    assert.equal(existsSync(join(dir, '.agents')), false);
    assert.equal(existsSync(join(dir, '.claude')), false);
  } finally { rmSync(parent, { recursive: true, force: true }); }
});

test('includeGemini writes @./AGENTS.md for new repos and @./CLAUDE.md for legacy CLAUDE.md-canonical repos', () => {
  const fresh = mkdtempSync(join(tmpdir(), 'agents-1b-gemini-new-'));
  const legacy = mkdtempSync(join(tmpdir(), 'agents-1b-gemini-old-'));
  try {
    const dryNew = bootstrapProject({ repoDir: fresh, dryRun: true, includeGemini: true });
    assert.ok(dryNew.created.includes('GEMINI.md'));
    assert.equal(existsSync(join(fresh, 'GEMINI.md')), false);
    bootstrapProject({ repoDir: fresh, dryRun: false, includeGemini: true });
    assert.equal(readFileSync(join(fresh, 'GEMINI.md'), 'utf8'), '@./AGENTS.md\n');

    writeFileSync(join(legacy, 'CLAUDE.md'), '# Legacy rules\n');
    const dryLegacy = bootstrapProject({ repoDir: legacy, dryRun: true, includeGemini: true });
    assert.equal(dryLegacy.layout, 'claude');
    assert.ok(dryLegacy.created.includes('GEMINI.md'));
    bootstrapProject({ repoDir: legacy, dryRun: false, includeGemini: true });
    assert.equal(readFileSync(join(legacy, 'GEMINI.md'), 'utf8'), '@./CLAUDE.md\n');
    assert.equal(readFileSync(join(legacy, 'CLAUDE.md'), 'utf8'), '# Legacy rules\n');
  } finally {
    rmSync(fresh, { recursive: true, force: true });
    rmSync(legacy, { recursive: true, force: true });
  }
});

test('stable project name prefers explicit projectName, then scoped package.json, then pyproject.toml [project].name', () => {
  const pkgDir = mkdtempSync(join(tmpdir(), 'agents-1b-name-pkg-'));
  const pyDir = mkdtempSync(join(tmpdir(), 'agents-1b-name-py-'));
  try {
    writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({ name: '@acme/Order_Service' }));
    assert.equal(bootstrapProject({ repoDir: pkgDir, dryRun: true }).projectName, 'order-service');
    assert.equal(bootstrapProject({ repoDir: pkgDir, dryRun: true, projectName: 'Custom_Billing!' }).projectName, 'custom-billing');

    writeFileSync(join(pyDir, 'pyproject.toml'), '[tool.poetry]\nname = "wrong"\n[project]\nversion = "1.0"\nname = "Py_Orders"\n[tool.ruff]\nname = "also-wrong"\n');
    assert.equal(bootstrapProject({ repoDir: pyDir, dryRun: true }).projectName, 'py-orders');
    assert.equal(bootstrapProject({ repoDir: pyDir, dryRun: true, projectName: 'override-api' }).projectName, 'override-api');
  } finally {
    rmSync(pkgDir, { recursive: true, force: true });
    rmSync(pyDir, { recursive: true, force: true });
  }
});

test('apply creates verified relative symlink and remains a complete no-op after checkout rename', () => {
  const parent = mkdtempSync(join(tmpdir(), 'agents-1b-rename-'));
  const initial = join(parent, 'initial-dir');
  const renamed = join(parent, 'renamed-worktree');
  mkdirSync(initial);
  try {
    writeFileSync(join(initial, 'package.json'), JSON.stringify({ name: 'orders' }));
    const first = bootstrapProject({ repoDir: initial, dryRun: false });
    assert.deepEqual(first.links, [{ link: '.claude/skills/verify-orders', target: '../../.agents/skills/verify-orders' }]);
    assert.deepEqual(first.conflicts, []);
    const linkPath = join(initial, '.claude/skills/verify-orders');
    const srcPath = join(initial, '.agents/skills/verify-orders');
    assert.equal(lstatSync(linkPath).isSymbolicLink(), true);
    assert.equal(readlinkSync(linkPath), '../../.agents/skills/verify-orders');
    assert.equal(realpathSync(linkPath), realpathSync(srcPath));
    assert.equal(realpathSync(linkPath).startsWith(`${realpathSync(initial)}/`), true);

    renameSync(initial, renamed);
    const second = bootstrapProject({ repoDir: renamed, dryRun: false });
    assert.deepEqual(second.created, []);
    assert.deepEqual(second.links, []);
    assert.deepEqual(second.conflicts, []);
  } finally { rmSync(parent, { recursive: true, force: true }); }
});

test('symlink safety refuses symlinked parent directories without modifying anything', () => {
  for (const parentRel of ['.agents', '.agents/skills', '.claude', '.claude/skills']) {
    const root = mkdtempSync(join(tmpdir(), 'agents-1b-sympar-'));
    const repo = join(root, 'repo');
    const outside = join(root, 'outside');
    mkdirSync(repo);
    mkdirSync(outside);
    try {
      const target = join(repo, parentRel);
      mkdirSync(join(target, '..'), { recursive: true });
      symlinkSync(outside, target);

      const dry = bootstrapProject({ repoDir: repo, dryRun: true, projectName: 'orders' });
      assert.ok(dry.conflicts.length > 0, `expected conflict for symlinked ${parentRel}`);
      assert.deepEqual(dry.links, [], `expected no links for symlinked ${parentRel}`);

      const applied = bootstrapProject({ repoDir: repo, dryRun: false, projectName: 'orders' });
      assert.ok(applied.conflicts.length > 0);
      assert.equal(lstatSync(target).isSymbolicLink(), true);
      assert.equal(readlinkSync(target), outside);
      assert.equal(existsSync(join(outside, 'verify-orders')), false);
      assert.equal(existsSync(join(outside, 'skills')), false);
    } finally { rmSync(root, { recursive: true, force: true }); }
  }
});

test('symlink safety refuses occupied destination (file, dir, dangling link, wrong-target link) without overwriting', () => {
  const cases = ['file', 'dir', 'dangling', 'wrong-target-inside', 'wrong-target-outside'];
  for (const kind of cases) {
    const root = mkdtempSync(join(tmpdir(), 'agents-1b-occ-'));
    const repo = join(root, 'repo');
    const outside = join(root, 'outside');
    mkdirSync(join(repo, '.claude/skills'), { recursive: true });
    mkdirSync(outside);
    const dst = join(repo, '.claude/skills/verify-orders');
    try {
      if (kind === 'file') writeFileSync(dst, 'keep-me');
      if (kind === 'dir') mkdirSync(dst);
      if (kind === 'dangling') symlinkSync('../../does-not-exist', dst);
      if (kind === 'wrong-target-inside') {
        mkdirSync(join(repo, 'other'));
        symlinkSync('../../other', dst);
      }
      if (kind === 'wrong-target-outside') {
        writeFileSync(join(outside, 'SKILL.md'), '# external\n');
        symlinkSync(outside, dst);
      }

      const dry = bootstrapProject({ repoDir: repo, dryRun: true, projectName: 'orders' });
      assert.ok(dry.conflicts.length > 0, `expected conflict for ${kind}`);
      assert.deepEqual(dry.links, [], `expected no links for ${kind}`);

      const applied = bootstrapProject({ repoDir: repo, dryRun: false, projectName: 'orders' });
      assert.ok(applied.conflicts.length > 0, `expected conflict on apply for ${kind}`);
      if (kind === 'file') assert.equal(readFileSync(dst, 'utf8'), 'keep-me');
      if (kind === 'dir') assert.equal(lstatSync(dst).isDirectory(), true);
      if (kind === 'dangling') assert.equal(readlinkSync(dst), '../../does-not-exist');
      if (kind === 'wrong-target-inside') assert.equal(readlinkSync(dst), '../../other');
      if (kind === 'wrong-target-outside') assert.equal(readlinkSync(dst), outside);
    } finally { rmSync(root, { recursive: true, force: true }); }
  }
});

test('existing Tutor-like CLAUDE.md-canonical repo preserves rules, skill layout, and link direction with zero conflicts', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agents-1b-tutor-'));
  try {
    writeFileSync(join(dir, 'CLAUDE.md'), '# Tutor rules\n## Non-negotiables\nKeep canonical.\n');
    writeFileSync(join(dir, 'AGENTS.md'), 'Read and follow [CLAUDE.md](CLAUDE.md) for this repository.\n');
    mkdirSync(join(dir, '.claude/skills/verify-tutor/features'), { recursive: true });
    writeFileSync(join(dir, '.claude/skills/verify-tutor/SKILL.md'), '---\nname: verify-tutor\n---\n');
    mkdirSync(join(dir, '.agents/skills'), { recursive: true });
    symlinkSync('../../.claude/skills/verify-tutor', join(dir, '.agents/skills/verify-tutor'));
    mkdirSync(join(dir, '.trust-loop'), { recursive: true });
    writeFileSync(join(dir, '.trust-loop/adapter.json'), '{}');

    const res = bootstrapProject({ repoDir: dir, dryRun: true, projectName: 'other-worktree-name' });
    assert.equal(res.layout, 'claude');
    assert.equal(res.policyWiring.hasAdapter, true);
    assert.equal(res.policyWiring.hasPolicyFile, true);
    assert.equal(res.created.some((p) => p.includes('verify-')), false);
    assert.equal(res.created.includes('CLAUDE.md'), false);
    assert.equal(res.created.includes('AGENTS.md'), false);
    assert.deepEqual(res.links, []);
    assert.deepEqual(res.conflicts, []);
    assert.equal(readlinkSync(join(dir, '.agents/skills/verify-tutor')), '../../.claude/skills/verify-tutor');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('AGENTS.md pointing to CLAUDE.md never triggers reciprocal @AGENTS.md import', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agents-1b-norecip-'));
  try {
    writeFileSync(join(dir, 'AGENTS.md'), 'Read and follow [CLAUDE.md](CLAUDE.md).\n');
    const res = bootstrapProject({ repoDir: dir, dryRun: true });
    assert.equal(res.layout, 'claude');
    assert.equal(res.created.includes('CLAUDE.md'), false);
    assert.equal(res.created.includes('AGENTS.md'), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('existing .agents/skills/verify-<name> gets missing .claude symlink and flags tampered symlink on rerun', () => {
  const parent = mkdtempSync(join(tmpdir(), 'agents-1b-agents-skill-'));
  const dir = join(parent, 'different-dir-name');
  mkdirSync(join(dir, '.agents/skills/verify-orders'), { recursive: true });
  writeFileSync(join(dir, '.agents/skills/verify-orders/SKILL.md'), '---\nname: verify-orders\n---\n');
  try {
    const first = bootstrapProject({ repoDir: dir, dryRun: false });
    assert.equal(first.created.some((p) => p.includes('verify-different-dir-name')), false);
    assert.deepEqual(first.links, [{ link: '.claude/skills/verify-orders', target: '../../.agents/skills/verify-orders' }]);
    assert.deepEqual(first.conflicts, []);
    const linkPath = join(dir, '.claude/skills/verify-orders');
    assert.equal(readlinkSync(linkPath), '../../.agents/skills/verify-orders');

    const cleanRerun = bootstrapProject({ repoDir: dir, dryRun: true });
    assert.deepEqual(cleanRerun.created, []);
    assert.deepEqual(cleanRerun.links, []);
    assert.deepEqual(cleanRerun.conflicts, []);
    assert.ok(cleanRerun.skipped.includes('.claude/skills/verify-orders'));

    rmSync(linkPath);
    symlinkSync('../../does-not-exist', linkPath);
    const tampered = bootstrapProject({ repoDir: dir, dryRun: true });
    assert.ok(tampered.conflicts.length > 0);
    assert.equal(readlinkSync(linkPath), '../../does-not-exist');
  } finally { rmSync(parent, { recursive: true, force: true }); }
});

test('AGENTS.md mentioning non-local CLAUDE.md stays in agents layout and --gemini emits @./AGENTS.md', () => {
  const withoutClaude = mkdtempSync(join(tmpdir(), 'agents-1b-nonlocal-'));
  const withImport = mkdtempSync(join(tmpdir(), 'agents-1b-import-'));
  try {
    writeFileSync(join(withoutClaude, 'AGENTS.md'), '# Rules\nPersonal notes live in ~/.claude/CLAUDE.md and docs/CLAUDE.md.\n');
    const res1 = bootstrapProject({ repoDir: withoutClaude, dryRun: false, includeGemini: true });
    assert.equal(res1.layout, 'agents');
    assert.equal(readFileSync(join(withoutClaude, 'CLAUDE.md'), 'utf8'), '@AGENTS.md\n');
    assert.equal(readFileSync(join(withoutClaude, 'GEMINI.md'), 'utf8'), '@./AGENTS.md\n');

    writeFileSync(join(withImport, 'AGENTS.md'), '# Rules\nCLAUDE.md imports AGENTS.md.\n');
    writeFileSync(join(withImport, 'CLAUDE.md'), '@AGENTS.md\n');
    const res2 = bootstrapProject({ repoDir: withImport, dryRun: false, includeGemini: true });
    assert.equal(res2.layout, 'agents');
    assert.equal(readFileSync(join(withImport, 'GEMINI.md'), 'utf8'), '@./AGENTS.md\n');
  } finally {
    rmSync(withoutClaude, { recursive: true, force: true });
    rmSync(withImport, { recursive: true, force: true });
  }
});

test('dangling symlinks at AGENTS.md or GEMINI.md are reported as conflicts and never written through', () => {
  for (const name of ['AGENTS.md', 'GEMINI.md']) {
    const root = mkdtempSync(join(tmpdir(), 'agents-1b-dangling-file-'));
    const repo = join(root, 'repo');
    const outsideTarget = join(root, 'outside-target.md');
    mkdirSync(repo);
    try {
      symlinkSync(outsideTarget, join(repo, name));
      const res = bootstrapProject({ repoDir: repo, dryRun: false, includeGemini: true });
      assert.ok(res.conflicts.some((c) => c.path === name), `expected conflict for ${name}`);
      assert.equal(existsSync(outsideTarget), false);
      assert.equal(lstatSync(join(repo, name)).isSymbolicLink(), true);
    } finally { rmSync(root, { recursive: true, force: true }); }
  }
});

test('bootstrap CLI exits 0 when clean and exits 1 when conflicts are detected', () => {
  const cleanDir = mkdtempSync(join(tmpdir(), 'agents-1b-cli-clean-'));
  const conflictDir = mkdtempSync(join(tmpdir(), 'agents-1b-cli-conflict-'));
  try {
    const cleanRun = spawnSync(process.execPath, [BOOTSTRAP_CLI, '--repo', cleanDir, '--dry-run'], { encoding: 'utf8' });
    assert.equal(cleanRun.status, 0);
    assert.deepEqual(JSON.parse(cleanRun.stdout).conflicts, []);

    mkdirSync(join(conflictDir, '.claude/skills'), { recursive: true });
    writeFileSync(join(conflictDir, '.claude/skills/verify-orders'), 'occupied');
    const conflictRun = spawnSync(process.execPath, [BOOTSTRAP_CLI, '--repo', conflictDir, '--dry-run', '--name', 'orders'], { encoding: 'utf8' });
    assert.equal(conflictRun.status, 1);
    assert.ok(JSON.parse(conflictRun.stdout).conflicts.length > 0);
  } finally {
    rmSync(cleanDir, { recursive: true, force: true });
    rmSync(conflictDir, { recursive: true, force: true });
  }
});

test('existing task registries and evidence directories do not get a second criteria file', async () => {
  for (const path of ['tasks/plan.md', 'qa/evidence/T103.yaml']) {
    const dir = mkdtempSync(join(tmpdir(), 'native-criteria-'));
    try {
      mkdirSync(join(dir, path, '..'), { recursive: true });
      writeFileSync(join(dir, path), path.endsWith('md') ? '## Acceptance criteria registry\n' : 'task: T103\nacs: []\n');
      const result = bootstrapProject({ repoDir: dir, dryRun: false });
      assert.equal(result.records.criteria, path.endsWith('md') ? path : 'qa/evidence');
      assert.equal(result.created.includes('verification/criteria.json'), false);
      assert.deepEqual(bootstrapProject({repoDir:dir, dryRun:true}).created, []);
    } finally { rmSync(dir, {recursive:true,force:true}); }
  }
});

test('an accepted task registry takes priority over submitted evidence', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'registered-task-'));
  try {
    mkdirSync(join(dir, 'tasks'));
    mkdirSync(join(dir, 'qa/evidence'), { recursive: true });
    writeFileSync(join(dir, 'qa/evidence/T103.yaml'), 'task: T103\nacs: []\n');
    writeFileSync(join(dir, 'tasks/acceptance.yaml'), 'T103: [T1:unit]\n');
    const result = bootstrapProject({ repoDir: dir, dryRun: true });
    assert.equal(result.records.criteria, 'tasks/acceptance.yaml');
    assert.equal(result.created.includes('verification/criteria.json'), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
