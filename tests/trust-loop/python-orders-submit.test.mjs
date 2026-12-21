// Pilot submit controls: retry dedup, forbidden import, stale receipt, and a dropped adapter behavior.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { commitRepo, readRepoJson, writeRepoFiles } from './fixtures/python-orders.mjs';
import { RETRY_POLICY_PY, SUBMIT_VARIANTS } from './fixtures/python-orders-app.mjs';
import { changedRepo, cli, runArgs, runThenVerify, withSandbox } from './fixtures/pilot-harness.mjs';

const retryTouch = (layout) => ({ [layout.retryPolicyPath]: `${RETRY_POLICY_PY}# tuned\n` });
const RULES = ['behavior.proof', 'model.scope', 'model.freshness', 'check.classes'];

test('dropping the dedup guard fails behavior.proof', () => withSandbox('py-pilot-dedup-', ({ home, repo, out }) => {
  const { base } = changedRepo(repo, (layout) => ({ [layout.submitPath]: SUBMIT_VARIANTS.noDedup }));
  const { run, verdict } = runThenVerify(home, runArgs(repo, base, 'P3', 'b1', out));
  assert.equal(run.code, 1);
  assert.equal(verdict.code, 1);
  assert.equal(verdict.json.rules['behavior.proof'].verdict, 'FAIL');
}));

test('a retry policy edit executes every class and proves behavior, model and classes', () => withSandbox('py-pilot-retry-', ({ home, repo, out }) => {
  const { base } = changedRepo(repo, retryTouch);
  const { run, verdict } = runThenVerify(home, runArgs(repo, base, 'P3', 'g1', out));
  assert.equal(run.code, 0);
  const executed = new Set(run.json.attempts.map((a) => a.class));
  ['unit', 'static', 'integration', 'property', 'model', 'mutation', 'replay'].forEach((cls) => assert.ok(executed.has(cls), `expected ${cls} to execute`));
  assert.equal(verdict.code, 0);
  RULES.forEach((rule) => assert.equal(verdict.json.rules[rule].verdict, 'PASS', rule));
}));

test('the static check rejects a forbidden sqlite3 import outside the store module', () => withSandbox('py-pilot-import-', ({ repo }) => {
  changedRepo(repo, retryTouch);
  writeRepoFiles(repo, { 'orders/bypass.py': 'import sqlite3\n' });
  const bypass = spawnSync('python3', ['scripts/check.py'], { cwd: repo, encoding: 'utf8' });
  assert.equal(bypass.status, 1);
  assert.match(bypass.stdout, /forbidden import sqlite3/);
}));

test('advancing HEAD after the run makes the receipt stale', () => withSandbox('py-pilot-stale-', ({ home, repo, out }) => {
  const { base } = changedRepo(repo, retryTouch);
  const args = runArgs(repo, base, 'P3', 's1', out);
  assert.equal(runThenVerify(home, args).verdict.code, 0);
  writeRepoFiles(repo, { 'NOTES.md': 'new commit\n' });
  commitRepo(repo, 'advance HEAD');
  const stale = cli(home, 'verify', ...args);
  assert.equal(stale.code, 2);
  assert.ok(stale.json.mismatches.some((m) => /stale/i.test(m)));
}));

test('dropping the dedup behavior from the adapter still leaves it obligated by the base', () => withSandbox('py-pilot-drop-', ({ home, repo, out }) => {
  const { base } = changedRepo(repo, (layout) => ({ ...retryTouch(layout), 'scripts/fault.txt': 'drop-dedup\n' }));
  const adapter = readRepoJson(repo, '.trust-loop/adapter.json');
  const behaviors = (c) => c.behaviors.filter((b) => b.id !== 'submit.dedup-retry');
  writeRepoFiles(repo, { '.trust-loop/adapter.json': { ...adapter, capabilities: adapter.capabilities.map((c) => (c.id === 'submit' ? { ...c, behaviors: behaviors(c) } : c)) } });
  commitRepo(repo, 'try dropping dedup behavior');
  assert.ok(cli(home, 'plan', '--repo', repo, '--base', base).json.obligations.some((o) => o.id === 'submit.dedup-retry'));
  assert.equal(runThenVerify(home, runArgs(repo, base, 'P3', 'd1', out)).verdict.code, 2);
}));
