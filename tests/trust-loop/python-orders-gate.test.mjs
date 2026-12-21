// Pilot control: the disposable repo's own `make gate` reaches the pinned runner in an isolated checkout with an empty HOME.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DECODE_VARIANTS } from './fixtures/python-orders-app.mjs';
import { commitRepo, createPythonOrdersRepo, writeRepoFiles } from './fixtures/python-orders.mjs';
import { withSandbox } from './fixtures/pilot-harness.mjs';

const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

const checkoutWithChange = ({ root, repo, decode }) => {
  const { layout } = createPythonOrdersRepo(repo);
  git(repo, 'checkout', '-q', '-b', 'work');
  writeRepoFiles(repo, { [layout.decodePath]: decode });
  commitRepo(repo, 'change decoder');
  const clone = join(root, 'checkout');
  git(root, 'clone', '-q', '--branch', 'work', repo, clone);
  return clone;
};

const makeGate = (clone, home) => {
  mkdirSync(home, { recursive: true });
  const env = { PATH: process.env.PATH, HOME: home, CODEX_HOME: join(home, '.codex'), BASE: 'origin/main' };
  return spawnSync('make', ['gate', 'BASE=origin/main'], { cwd: clone, env, encoding: 'utf8' });
};

test('make gate passes on a clean change through the installed runner', () => withSandbox('py-pilot-gate-ok-', ({ root, home, repo }) => {
  const res = makeGate(checkoutWithChange({ root, repo, decode: `${DECODE_VARIANTS.ok}# clean\n` }), home);
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.match(res.stdout, /"overall": "PASS"/);
}));

test('make gate fails on a broken change through the installed runner', () => withSandbox('py-pilot-gate-bad-', ({ root, home, repo }) => {
  const res = makeGate(checkoutWithChange({ root, repo, decode: DECODE_VARIANTS.allowsOverlongKey }), home);
  assert.notEqual(res.status, 0, "make propagates a failing gate as a nonzero status");
  assert.match(res.stdout, /"overall": "FAIL"/);
}));
