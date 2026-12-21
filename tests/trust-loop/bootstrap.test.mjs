// Bootstrap layout detection, naming and idempotency.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, realpathSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { bootstrapProject } from '../../scripts/trust-loop/bootstrap.mjs';
import { put, withTmp } from './fixtures/tmp-dirs.mjs';

const noop = (res) => assert.deepEqual([res.created, res.links, res.conflicts], [[], [], []]);
const read = (dir, rel) => readFileSync(join(dir, rel), 'utf8');

test('G06: dry-run writes nothing and preserves an existing CLAUDE.md-canonical layout', () => withTmp('g06', (dir) => {
  put(dir, { 'package.json': { name: 'custom-app', scripts: { test: 'node --test custom.mjs' } }, 'CLAUDE.md': '# Existing Custom Instructions\nKeep me intact.\n' });
  const dry = bootstrapProject({ repoDir: dir, dryRun: true });
  assert.deepEqual([dry.stack, dry.layout, dry.conflicts], ['node', 'claude', []]);
  assert.ok(dry.skipped.includes('CLAUDE.md') && dry.created.includes('AGENTS.md'));
  assert.equal(dry.created.includes('GEMINI.md'), false);
  assert.equal(existsSync(join(dir, 'AGENTS.md')), false);
}));

test('G06: apply keeps CLAUDE.md and dependencies intact, and a second run has zero diff', () => withTmp('g06b', (dir) => {
  put(dir, { 'package.json': { name: 'custom-app' }, 'CLAUDE.md': '# Existing Custom Instructions\nKeep me intact.\n' });
  const first = bootstrapProject({ repoDir: dir, dryRun: false });
  assert.ok(first.created.includes('verification/feature-map.md') && first.created.includes('verification/corrections.md'));
  assert.equal(read(dir, 'CLAUDE.md'), '# Existing Custom Instructions\nKeep me intact.\n');
  assert.equal(read(dir, 'AGENTS.md'), 'Read and follow [CLAUDE.md](CLAUDE.md) for this repository.\n');
  const pkg = JSON.parse(read(dir, 'package.json'));
  assert.deepEqual([pkg.dependencies, pkg.devDependencies], [undefined, undefined]);
  const second = bootstrapProject({ repoDir: dir, dryRun: false });
  noop(second);
  assert.equal(second.skipped.length, first.created.length + first.skipped.length + first.links.length);
}));

test('P03: Python + Makefile uses the AGENTS.md source layout and Makefile targets', () => withTmp('p03', (dir) => {
  put(dir, { 'pyproject.toml': '[project]\nname = "py-pilot"\n', Makefile: 'test:\n\tpython3 -m unittest\ncheck-fast:\n\tpython3 -m unittest\nverify:\n\tpython3 scripts/verify.py\n' });
  const res = bootstrapProject({ repoDir: dir, dryRun: false });
  assert.deepEqual([res.stack, res.projectName, res.layout], ['python', 'py-pilot', 'agents']);
  assert.deepEqual([res.runners.test, res.runners['check-fast']], ['make test', 'make check-fast']);
  const agents = read(dir, 'AGENTS.md');
  assert.match(agents, /`make check-fast`/);
  assert.match(agents, /`make verify`/);
  assert.equal(agents.includes('~/'), false);
  assert.equal(read(dir, 'CLAUDE.md'), '@AGENTS.md\n');
  noop(bootstrapProject({ repoDir: dir, dryRun: true }));
}));

test('P03: the Python pilot skill is written with a relative .claude symlink', () => withTmp('p03b', (dir) => {
  put(dir, { 'pyproject.toml': '[project]\nname = "py-pilot"\n' });
  bootstrapProject({ repoDir: dir, dryRun: false });
  const link = join(dir, '.claude/skills/verify-py-pilot');
  assert.equal(existsSync(join(dir, '.agents/skills/verify-py-pilot/SKILL.md')), true);
  assert.equal(lstatSync(link).isSymbolicLink(), true);
  assert.equal(readlinkSync(link), '../../.agents/skills/verify-py-pilot');
}));

test('a new empty repo dry-run proposes the AGENTS.md layout and a relative skill link without writing', () => withTmp('empty', (parent) => {
  const dir = join(parent, 'Orders_App');
  mkdirSync(dir);
  const dry = bootstrapProject({ repoDir: dir, dryRun: true });
  assert.deepEqual([dry.projectName, dry.layout, dry.conflicts], ['orders-app', 'agents', []]);
  ['AGENTS.md', 'CLAUDE.md', '.agents/skills/verify-orders-app/SKILL.md', '.agents/skills/verify-orders-app/features/README.md'].forEach((p) => assert.ok(dry.created.includes(p), p));
  assert.equal(dry.created.includes('GEMINI.md'), false);
  assert.deepEqual(dry.links, [{ link: '.claude/skills/verify-orders-app', target: '../../.agents/skills/verify-orders-app' }]);
  ['AGENTS.md', 'CLAUDE.md', '.agents', '.claude'].forEach((p) => assert.equal(existsSync(join(dir, p)), false, p));
}));

test('includeGemini writes @./AGENTS.md for a new repo', () => withTmp('gemini-new', (fresh) => {
  assert.ok(bootstrapProject({ repoDir: fresh, dryRun: true, includeGemini: true }).created.includes('GEMINI.md'));
  assert.equal(existsSync(join(fresh, 'GEMINI.md')), false);
  bootstrapProject({ repoDir: fresh, dryRun: false, includeGemini: true });
  assert.equal(read(fresh, 'GEMINI.md'), '@./AGENTS.md\n');
}));

test('includeGemini writes @./CLAUDE.md for a legacy CLAUDE.md-canonical repo', () => withTmp('gemini-old', (legacy) => {
  put(legacy, { 'CLAUDE.md': '# Legacy rules\n' });
  const dry = bootstrapProject({ repoDir: legacy, dryRun: true, includeGemini: true });
  assert.deepEqual([dry.layout, dry.created.includes('GEMINI.md')], ['claude', true]);
  bootstrapProject({ repoDir: legacy, dryRun: false, includeGemini: true });
  assert.equal(read(legacy, 'GEMINI.md'), '@./CLAUDE.md\n');
  assert.equal(read(legacy, 'CLAUDE.md'), '# Legacy rules\n');
}));

const nameOf = (dir, opts = {}) => bootstrapProject({ repoDir: dir, dryRun: true, ...opts }).projectName;

test('project name prefers explicit projectName, then scoped package.json', () => withTmp('name-pkg', (dir) => {
  put(dir, { 'package.json': { name: '@acme/Order_Service' } });
  assert.equal(nameOf(dir), 'order-service');
  assert.equal(nameOf(dir, { projectName: 'Custom_Billing!' }), 'custom-billing');
}));

test('project name falls back to the pyproject.toml [project].name', () => withTmp('name-py', (dir) => {
  put(dir, { 'pyproject.toml': '[tool.poetry]\nname = "wrong"\n[project]\nversion = "1.0"\nname = "Py_Orders"\n[tool.ruff]\nname = "also-wrong"\n' });
  assert.equal(nameOf(dir), 'py-orders');
  assert.equal(nameOf(dir, { projectName: 'override-api' }), 'override-api');
}));

test('apply creates a verified relative symlink and stays a no-op after a checkout rename', () => withTmp('rename', (parent) => {
  const initial = join(parent, 'initial-dir');
  mkdirSync(initial);
  put(initial, { 'package.json': { name: 'orders' } });
  const first = bootstrapProject({ repoDir: initial, dryRun: false });
  assert.deepEqual(first.links, [{ link: '.claude/skills/verify-orders', target: '../../.agents/skills/verify-orders' }]);
  assert.deepEqual(first.conflicts, []);
  const link = join(initial, '.claude/skills/verify-orders');
  assert.equal(readlinkSync(link), '../../.agents/skills/verify-orders');
  assert.equal(realpathSync(link), realpathSync(join(initial, '.agents/skills/verify-orders')));
  assert.equal(realpathSync(link).startsWith(`${realpathSync(initial)}/`), true);
  renameSync(initial, join(parent, 'renamed-worktree'));
  noop(bootstrapProject({ repoDir: join(parent, 'renamed-worktree'), dryRun: false }));
}));
