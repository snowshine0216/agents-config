// Bootstrap behavior on existing repositories: preserved layouts, skills and acceptance-criteria records.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readlinkSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { bootstrapProject } from '../../scripts/trust-loop/bootstrap.mjs';
import { put, withTmp } from './fixtures/tmp-dirs.mjs';

const dry = (dir, opts = {}) => bootstrapProject({ repoDir: dir, dryRun: true, ...opts });
const LINK = { link: '.claude/skills/verify-orders', target: '../../.agents/skills/verify-orders' };

test('a Tutor-like CLAUDE.md-canonical repo keeps rules, skill layout and link direction', () => withTmp('tutor', (dir) => {
  put(dir, {
    'CLAUDE.md': '# Tutor rules\n## Non-negotiables\nKeep canonical.\n',
    'AGENTS.md': 'Read and follow [CLAUDE.md](CLAUDE.md) for this repository.\n',
    '.claude/skills/verify-tutor/SKILL.md': '---\nname: verify-tutor\n---\n', '.trust-loop/adapter.json': '{}',
  });
  mkdirSync(join(dir, '.claude/skills/verify-tutor/features'), { recursive: true });
  mkdirSync(join(dir, '.agents/skills'), { recursive: true });
  symlinkSync('../../.claude/skills/verify-tutor', join(dir, '.agents/skills/verify-tutor'));
  const res = dry(dir, { projectName: 'other-worktree-name' });
  assert.equal(res.layout, 'claude');
  assert.deepEqual([res.policyWiring.hasAdapter, res.policyWiring.hasPolicyFile], [true, true]);
  assert.equal(res.created.some((p) => p.includes('verify-') || p === 'CLAUDE.md' || p === 'AGENTS.md'), false);
  assert.deepEqual([res.links, res.conflicts], [[], []]);
  assert.equal(readlinkSync(join(dir, '.agents/skills/verify-tutor')), '../../.claude/skills/verify-tutor');
}));

test('an AGENTS.md pointing to CLAUDE.md never triggers a reciprocal @AGENTS.md import', () => withTmp('norecip', (dir) => {
  put(dir, { 'AGENTS.md': 'Read and follow [CLAUDE.md](CLAUDE.md).\n' });
  const res = dry(dir);
  assert.equal(res.layout, 'claude');
  assert.equal(res.created.includes('CLAUDE.md') || res.created.includes('AGENTS.md'), false);
}));

test('an existing .agents skill gets its missing .claude symlink', () => withTmp('agents-skill', (parent) => {
  const dir = join(parent, 'different-dir-name');
  put(dir, { '.agents/skills/verify-orders/SKILL.md': '---\nname: verify-orders\n---\n' });
  const first = bootstrapProject({ repoDir: dir, dryRun: false });
  assert.equal(first.created.some((p) => p.includes('verify-different-dir-name')), false);
  assert.deepEqual([first.links, first.conflicts], [[LINK], []]);
  assert.equal(readlinkSync(join(dir, '.claude/skills/verify-orders')), LINK.target);
  const rerun = dry(dir);
  assert.deepEqual([rerun.created, rerun.links, rerun.conflicts], [[], [], []]);
  assert.ok(rerun.skipped.includes('.claude/skills/verify-orders'));
}));

test('a tampered skill symlink is flagged on rerun and left alone', () => withTmp('tamper', (parent) => {
  const dir = join(parent, 'repo');
  put(dir, { '.agents/skills/verify-orders/SKILL.md': '---\nname: verify-orders\n---\n' });
  bootstrapProject({ repoDir: dir, dryRun: false });
  const link = join(dir, '.claude/skills/verify-orders');
  rmSync(link);
  symlinkSync('../../does-not-exist', link);
  assert.ok(dry(dir).conflicts.length > 0);
  assert.equal(readlinkSync(link), '../../does-not-exist');
}));

test('an AGENTS.md mentioning non-local CLAUDE.md paths stays in the agents layout', () => withTmp('nonlocal', (dir) => {
  put(dir, { 'AGENTS.md': '# Rules\nPersonal notes live in ~/.claude/CLAUDE.md and docs/CLAUDE.md.\n' });
  const res = bootstrapProject({ repoDir: dir, dryRun: false, includeGemini: true });
  assert.equal(res.layout, 'agents');
  assert.equal(readFileSync(join(dir, 'CLAUDE.md'), 'utf8'), '@AGENTS.md\n');
  assert.equal(readFileSync(join(dir, 'GEMINI.md'), 'utf8'), '@./AGENTS.md\n');
}));

test('a CLAUDE.md that imports AGENTS.md stays in the agents layout with --gemini', () => withTmp('import', (dir) => {
  put(dir, { 'AGENTS.md': '# Rules\nCLAUDE.md imports AGENTS.md.\n', 'CLAUDE.md': '@AGENTS.md\n' });
  const res = bootstrapProject({ repoDir: dir, dryRun: false, includeGemini: true });
  assert.equal(res.layout, 'agents');
  assert.equal(readFileSync(join(dir, 'GEMINI.md'), 'utf8'), '@./AGENTS.md\n');
}));

for (const [path, body, expected] of [['tasks/plan.md', '## Acceptance criteria registry\n', 'tasks/plan.md'], ['qa/evidence/T103.yaml', 'task: T103\nacs: []\n', 'qa/evidence']]) {
  test(`an existing ${path} does not get a second criteria file`, () => withTmp('criteria', (dir) => {
    put(dir, { [path]: body });
    const result = bootstrapProject({ repoDir: dir, dryRun: false });
    assert.equal(result.records.criteria, expected);
    assert.equal(result.created.includes('verification/criteria.json'), false);
    assert.deepEqual(dry(dir).created, []);
  }));
}

test('an accepted task registry takes priority over submitted evidence', () => withTmp('registered', (dir) => {
  put(dir, { 'qa/evidence/T103.yaml': 'task: T103\nacs: []\n', 'tasks/acceptance.yaml': 'T103: [T1:unit]\n' });
  const result = dry(dir);
  assert.equal(result.records.criteria, 'tasks/acceptance.yaml');
  assert.equal(result.created.includes('verification/criteria.json'), false);
}));
