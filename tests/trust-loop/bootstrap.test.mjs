import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bootstrapProject } from '../../scripts/trust-loop/bootstrap.mjs';

test('G06 / Checkpoint 4b: bootstrap dry-run writes nothing, preserves existing files/commands, and second run has zero diff', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agents-g06-'));
  try {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'custom-app', scripts: { test: 'node --test custom.mjs' } }));
    writeFileSync(join(dir, 'CLAUDE.md'), '# Existing Custom Instructions\nKeep me intact.\n');

    const dry = bootstrapProject({ repoDir: dir, dryRun: true });
    assert.equal(dry.stack, 'node');
    assert.ok(dry.skipped.includes('CLAUDE.md'));
    assert.ok(dry.created.includes('AGENTS.md'));
    assert.equal(existsSync(join(dir, 'AGENTS.md')), false);

    const first = bootstrapProject({ repoDir: dir, dryRun: false });
    assert.ok(first.created.includes('verification/feature-map.md'));
    assert.ok(first.created.includes('verification/corrections.md'));
    assert.equal(readFileSync(join(dir, 'CLAUDE.md'), 'utf8'), '# Existing Custom Instructions\nKeep me intact.\n');
    // No dependencies added
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    assert.equal(pkg.dependencies, undefined);
    assert.equal(pkg.devDependencies, undefined);

    // Second run: zero unintended diff
    const second = bootstrapProject({ repoDir: dir, dryRun: false });
    assert.deepEqual(second.created, []);
    assert.equal(second.skipped.length, first.created.length + first.skipped.length);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('P03 regression: Python + Makefile project prefers Makefile targets and wires check-fast cleanly', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agents-p03-py-'));
  try {
    writeFileSync(join(dir, 'pyproject.toml'), '[project]\nname = "py-pilot"\n');
    writeFileSync(join(dir, 'Makefile'), 'test:\n\tpython3 -m unittest\ncheck-fast:\n\tpython3 -m unittest\nverify:\n\tpython3 scripts/verify.py\n');
    const res = bootstrapProject({ repoDir: dir, dryRun: false });
    assert.equal(res.stack, 'python');
    assert.equal(res.runners.test, 'make test');
    assert.equal(res.runners['check-fast'], 'make check-fast');
    const claudeMd = readFileSync(join(dir, 'CLAUDE.md'), 'utf8');
    assert.match(claudeMd, /`make check-fast`/);
    assert.match(claudeMd, /`make verify`/);
    // Re-running under a different folder name (e.g. a worktree) must not create a duplicate verify-* skill
    const second = bootstrapProject({ repoDir: dir, dryRun: true });
    assert.deepEqual(second.created, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('existing task registries and evidence directories do not get a second criteria file', async () => {
  const { mkdirSync } = await import('node:fs');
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
  const { mkdirSync } = await import('node:fs');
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
