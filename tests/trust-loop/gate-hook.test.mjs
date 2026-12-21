import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });

const repoWithHook = () => {
  const dir = mkdtempSync(join(tmpdir(), 'gate-hook-'));
  git(dir, 'init', '-q');
  mkdirSync(join(dir, '.githooks'));
  copyFileSync(join(ROOT, '.githooks/pre-push'), join(dir, '.githooks/pre-push'));
  writeFileSync(join(dir, 'Makefile'), 'gate:\n\t@echo gate-ran BASE=$(BASE)\n');
  git(dir, 'add', '.'); git(dir, 'commit', '-qm', 'init');
  return dir;
};
const hook = (dir, env = {}) => spawnSync('sh', ['.githooks/pre-push'], { cwd: dir, encoding: 'utf8', env: { ...process.env, ...env } });

test('pre-push hook blocks a dirty tree with exit 2', () => {
  const dir = repoWithHook();
  writeFileSync(join(dir, 'stray.txt'), 'x');
  const res = hook(dir, { TRUST_LOOP_BASE: 'HEAD' });
  rmSync(dir, { recursive: true, force: true });
  assert.equal(res.status, 2);
  assert.match(res.stderr, /clean tree/);
});

test('pre-push hook blocks an unknown base with exit 2', () => {
  const dir = repoWithHook();
  const res = hook(dir, { TRUST_LOOP_BASE: 'origin/missing' });
  rmSync(dir, { recursive: true, force: true });
  assert.equal(res.status, 2);
  assert.match(res.stderr, /not found/);
});

test('pre-push hook runs make gate against the base on a clean tree', () => {
  const dir = repoWithHook();
  const res = hook(dir, { TRUST_LOOP_BASE: 'HEAD' });
  rmSync(dir, { recursive: true, force: true });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /gate-ran BASE=HEAD/);
});

test('the repository adapter validates and maps unit, static and integration to Make targets', async () => {
  const { validateAdapter } = await import('../../scripts/trust-loop/adapter.mjs');
  const adapter = JSON.parse(readFileSync(join(ROOT, '.trust-loop/adapter.json'), 'utf8'));
  assert.deepEqual(validateAdapter(adapter), { ok: true, problems: [] });
  const make = readFileSync(join(ROOT, 'Makefile'), 'utf8');
  for (const target of Object.values(adapter.commands)) assert.match(make, new RegExp(`^${target}:`, 'm'));
});

test('make gate defaults give run and verify the same output dir and run id', () => {
  const res = spawnSync('make', ['-n', 'gate', 'BASE=HEAD'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(res.status, 0, res.stderr);
  const lines = res.stdout.split('\n').filter((l) => /trust-loop\.mjs (run|verify)/.test(l));
  const pick = (flag) => lines.map((l) => new RegExp(`${flag} (\\S+)`).exec(l)?.[1]);
  assert.equal(lines.length, 2);
  const [outRun, outVerify] = pick('--out'), [idRun, idVerify] = pick('--run-id');
  assert.ok(outRun && idRun);
  assert.equal(outVerify, outRun);
  assert.equal(idVerify, idRun);
});

test('make gate default output dir uses a portable mktemp template (GNU needs XXXXXX)', () => {
  const make = readFileSync(join(ROOT, 'Makefile'), 'utf8');
  const line = make.split('\n').find((l) => /^OUT \?=/.test(l));
  assert.match(line, /mktemp -d [^\n]*XXXXXX/);
  assert.doesNotMatch(line, /mktemp -d -t /);
});
