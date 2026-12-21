// Pilot controls: the advertised `make gate` needs an explicit reviewed base and cannot be skipped by a colliding file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DECODE_VARIANTS, DEFAULT_LAYOUT } from './fixtures/python-orders-app.mjs';
import { commitRepo, createPythonOrdersRepo, writeRepoFiles } from './fixtures/python-orders.mjs';
import { makeIn, withSandbox } from './fixtures/pilot-harness.mjs';

const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const TARGETS = ['gate', 'verify', 'check-fast', ...Object.values(DEFAULT_LAYOUT.commands)];

// Broken candidate committed directly on main: the old default base (main) equals HEAD, so the comparison was vacuous.
const brokenOnMain = (repo) => {
  const { layout } = createPythonOrdersRepo(repo);
  writeRepoFiles(repo, { [layout.decodePath]: DECODE_VARIANTS.allowsOverlongKey });
  commitRepo(repo, 'broken candidate');
};

test('make gate with no BASE refuses with a clear message and a nonzero exit', () => withSandbox('py-pilot-nobase-', ({ home, repo }) => {
  brokenOnMain(repo);
  const res = makeIn(repo, home, 'gate');
  assert.notEqual(res.status, 0, res.stdout);
  assert.match(res.stdout + res.stderr, /BASE is required/);
  assert.doesNotMatch(res.stdout, /"attempts"/, 'no run may start without a base');
}));

test('make gate with BASE equal to HEAD refuses as an indeterminate comparison', () => withSandbox('py-pilot-headbase-', ({ home, repo }) => {
  brokenOnMain(repo);
  const res = makeIn(repo, home, 'gate', 'BASE=HEAD');
  assert.notEqual(res.status, 0);
  assert.match(res.stdout + res.stderr, /resolves to HEAD/);
}));

test('make gate with an unresolvable BASE refuses', () => withSandbox('py-pilot-badbase-', ({ home, repo }) => {
  brokenOnMain(repo);
  const res = makeIn(repo, home, 'gate', 'BASE=no-such-ref');
  assert.notEqual(res.status, 0);
  assert.match(res.stdout + res.stderr, /cannot resolve BASE/);
}));

test('the generated Makefile declares every native target phony', () => withSandbox('py-pilot-phony-', ({ home, repo }) => {
  createPythonOrdersRepo(repo);
  TARGETS.forEach((t) => writeFileSync(join(repo, t), 'collides with the target name\n'));
  TARGETS.forEach((t) => {
    const res = makeIn(repo, home, '-n', t, 'BASE=main');
    assert.match(res.stdout, /python3 scripts\//, `${t} must run its recipe despite a file named ${t}: ${res.stdout}`);
  });
}));

test('make gate still reaches the runner when a file named gate exists', () => withSandbox('py-pilot-collide-', ({ root, home, repo }) => {
  const { layout } = createPythonOrdersRepo(repo);
  git(repo, 'checkout', '-q', '-b', 'work');
  writeRepoFiles(repo, { [layout.decodePath]: `${DECODE_VARIANTS.ok}# c\n` });
  commitRepo(repo, 'change');
  const clone = join(root, 'checkout');
  git(root, 'clone', '-q', '--branch', 'work', repo, clone);
  appendFileSync(join(clone, '.git/info/exclude'), 'gate\n');
  writeFileSync(join(clone, 'gate'), 'collides\n');
  const res = makeIn(clone, home, 'gate', 'BASE=origin/main');
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.match(res.stdout, /"overall": "PASS"/);
}));
