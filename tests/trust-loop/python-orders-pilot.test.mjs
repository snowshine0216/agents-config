// End-to-end 1B Python orders pilot: onboarding, decoder gaps/sensitivity, submit retry/model/replay, and porting control.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapProject } from '../../scripts/trust-loop/bootstrap.mjs';
import { diagnose } from '../../scripts/trust-loop/doctor.mjs';
import { DECODE_VARIANTS, DEFAULT_LAYOUT, PORTED_LAYOUT, RETRY_POLICY_PY, SUBMIT_VARIANTS } from './fixtures/python-orders-app.mjs';
import { commitRepo, createPythonOrdersRepo, readRepoJson, writeRepoFiles } from './fixtures/python-orders.mjs';

const CLI = join(dirname(fileURLToPath(import.meta.url)), '../../scripts/trust-loop/trust-loop.mjs');
const cli = (home, ...args) => {
  const res = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, HOME: home, CODEX_HOME: join(home, '.codex') } });
  return { code: res.status, json: res.stdout.trim().startsWith('{') ? JSON.parse(res.stdout) : null, stderr: res.stderr };
};
const withSandbox = (prefix, fn) => {
  const root = mkdtempSync(join(tmpdir(), prefix));
  const home = join(root, 'empty-home');
  try { return fn({ root, home, repo: join(root, 'repo'), out: join(root, 'out') }); }
  finally { rmSync(root, { recursive: true, force: true }); }
};
const findResult = (outDir, runId, cls, filename) => {
  const attempt = join(outDir, runId, 'attempt-1', 'results', cls, filename);
  return existsSync(attempt) ? attempt : null;
};

test('Python pilot Control 1: onboarding, doctor, and rename idempotency', () => withSandbox('py-pilot-c1-', ({ root, repo }) => {
  createPythonOrdersRepo(repo);
  const first = bootstrapProject({ repoDir: repo, dryRun: false, projectName: 'orders' });
  assert.deepEqual(first.conflicts, []);
  assert.equal(first.layout, 'agents');
  assert.ok(first.created.includes('.agents/skills/verify-orders/SKILL.md'));
  assert.deepEqual(first.links, [{ link: '.claude/skills/verify-orders', target: '../../.agents/skills/verify-orders' }]);
  const doc = diagnose({ repoDir: repo });
  assert.equal(doc.ok, true, JSON.stringify(doc.issues));
  assert.equal(doc.policyWiring.staticallyWired, true);
  assert.equal(doc.policyWiring.enforced, false);

  const renamed = join(root, 'renamed-orders-worktree');
  renameSync(repo, renamed);
  const second = bootstrapProject({ repoDir: renamed, dryRun: false });
  assert.deepEqual(second.created, []);
  assert.deepEqual(second.links, []);
  assert.deepEqual(second.conflicts, []);
}));

test('Python pilot Control 2: decoder gaps, sensitivity proofs, separate PBT/fuzz, and tampered evidence rejection', () => withSandbox('py-pilot-c2-', ({ home, repo, out }) => {
  const { layout, base } = createPythonOrdersRepo(repo, { withPropertyFuzz: false });
  writeRepoFiles(repo, { [layout.decodePath]: `${DECODE_VARIANTS.ok}# changed\n` });
  commitRepo(repo, 'touch decoder');
  const gapPlan = cli(home, 'plan', '--repo', repo, '--base', base);
  assert.equal(gapPlan.code, 2);
  assert.ok(gapPlan.json.requiredClasses.includes('property') && gapPlan.json.requiredClasses.includes('fuzz'));
  assert.ok(gapPlan.json.gaps.some((g) => g.rule === 'check.classes' && g.id === 'property'));
  assert.ok(gapPlan.json.gaps.some((g) => g.rule === 'check.classes' && g.id === 'fuzz'));
  assert.ok(gapPlan.json.obligations.some((o) => o.rule === 'impact.coverage'));

  const truncRepo = join(dirname(repo), 'trunc');
  const t = createPythonOrdersRepo(truncRepo);
  writeRepoFiles(truncRepo, { [t.layout.decodePath]: DECODE_VARIANTS.truncatesKey });
  commitRepo(truncRepo, 'truncate key');
  const truncArgs = ['--repo', truncRepo, '--base', t.base, '--task', 'P2', '--run-id', 't1', '--out', `${out}-trunc`];
  assert.equal(cli(home, 'run', ...truncArgs).code, 1);
  assert.equal(cli(home, 'verify', ...truncArgs).json.rules['behavior.proof'].verdict, 'FAIL');

  const overRepo = join(dirname(repo), 'overlong');
  const o = createPythonOrdersRepo(overRepo);
  writeRepoFiles(overRepo, { [o.layout.decodePath]: DECODE_VARIANTS.allowsOverlongKey });
  commitRepo(overRepo, 'allow overlong');
  const overArgs = ['--repo', overRepo, '--base', o.base, '--task', 'P2', '--run-id', 'o1', '--out', `${out}-over`];
  assert.equal(cli(home, 'run', ...overArgs).code, 1);
  assert.equal(cli(home, 'verify', ...overArgs).json.rules['behavior.proof'].verdict, 'FAIL');

  const okRepo = join(dirname(repo), 'ok');
  const ok = createPythonOrdersRepo(okRepo);
  writeRepoFiles(okRepo, { [ok.layout.decodePath]: `${DECODE_VARIANTS.ok}# clean change\n` });
  commitRepo(okRepo, 'clean decoder change');
  const okArgs = ['--repo', okRepo, '--base', ok.base, '--task', 'P2', '--run-id', 'ok1', '--out', `${out}-ok`];
  assert.equal(cli(home, 'run', ...okArgs).code, 0);
  assert.equal(cli(home, 'verify', ...okArgs).code, 0);
  const propFile = findResult(`${out}-ok`, 'ok1', 'property', 'deep-property.json');
  const fuzzFile = findResult(`${out}-ok`, 'ok1', 'fuzz', 'deep-fuzz.json');
  assert.ok(propFile && fuzzFile && propFile !== fuzzFile);

  rmSync(fuzzFile);
  assert.equal(cli(home, 'verify', ...okArgs).code, 2);
  copyFileSync(propFile, fuzzFile);
  assert.equal(cli(home, 'verify', ...okArgs).code, 2);
  writeFileSync(fuzzFile, JSON.stringify({ ...JSON.parse(readFileSync(propFile, 'utf8')), id: 'fuzz', type: 'fuzz', assertions: [] }));
  assert.equal(cli(home, 'verify', ...okArgs).code, 2);
}));

test('Python pilot Control 3: submit retry dedup, forbidden import, stale receipt, and removed-case controls', () => withSandbox('py-pilot-c3-', ({ home, repo, out }) => {
  const { layout, base } = createPythonOrdersRepo(repo);
  writeRepoFiles(repo, { [layout.submitPath]: SUBMIT_VARIANTS.noDedup });
  commitRepo(repo, 'drop dedup');
  const badArgs = ['--repo', repo, '--base', base, '--task', 'P3', '--run-id', 'b1', '--out', `${out}-bad`];
  assert.equal(cli(home, 'run', ...badArgs).code, 1);
  const badVerdict = cli(home, 'verify', ...badArgs);
  assert.equal(badVerdict.code, 1);
  assert.equal(badVerdict.json.rules['behavior.proof'].verdict, 'FAIL');

  const okRepo = join(dirname(repo), 'ok-submit');
  const ok = createPythonOrdersRepo(okRepo);
  writeRepoFiles(okRepo, { [ok.layout.retryPolicyPath]: `${RETRY_POLICY_PY}# tuned\n` });
  commitRepo(okRepo, 'touch submit capability retry policy');
  const okArgs = ['--repo', okRepo, '--base', ok.base, '--task', 'P3', '--run-id', 'g1', '--out', `${out}-ok`];
  const okRun = cli(home, 'run', ...okArgs);
  assert.equal(okRun.code, 0);
  const okClasses = new Set(okRun.json.attempts.map((a) => a.class));
  for (const cls of ['unit', 'static', 'integration', 'property', 'model', 'mutation', 'replay']) {
    assert.ok(okClasses.has(cls), `expected ${cls} to execute`);
  }
  const okVerdict = cli(home, 'verify', ...okArgs);
  assert.equal(okVerdict.code, 0);
  assert.equal(okVerdict.json.rules['behavior.proof'].verdict, 'PASS');
  assert.equal(okVerdict.json.rules['model.scope'].verdict, 'PASS');
  assert.equal(okVerdict.json.rules['model.freshness'].verdict, 'PASS');
  assert.equal(okVerdict.json.rules['check.classes'].verdict, 'PASS');

  writeRepoFiles(okRepo, { 'orders/bypass.py': 'import sqlite3\n' });
  const bypass = spawnSync('python3', ['scripts/check.py'], { cwd: okRepo, encoding: 'utf8' });
  assert.equal(bypass.status, 1);
  assert.match(bypass.stdout, /forbidden import sqlite3/);
  writeRepoFiles(okRepo, { 'orders/bypass.py': null });

  writeRepoFiles(okRepo, { 'NOTES.md': 'new commit\n' });
  commitRepo(okRepo, 'advance HEAD');
  const stale = cli(home, 'verify', ...okArgs);
  assert.equal(stale.code, 2);
  assert.ok(stale.json.mismatches.some((m) => /stale/i.test(m)));

  const dropRepo = join(dirname(repo), 'drop-case');
  const d = createPythonOrdersRepo(dropRepo);
  writeRepoFiles(dropRepo, { [d.layout.retryPolicyPath]: `${RETRY_POLICY_PY}# edited\n` });
  const adapter = readRepoJson(dropRepo, '.trust-loop/adapter.json');
  adapter.capabilities = adapter.capabilities.map((c) => (c.id === 'submit' ? { ...c, behaviors: c.behaviors.filter((b) => b.id !== 'submit.dedup-retry') } : c));
  writeRepoFiles(dropRepo, { '.trust-loop/adapter.json': adapter });
  commitRepo(dropRepo, 'try dropping dedup behavior');
  const dropArgs = ['--repo', dropRepo, '--base', d.base, '--task', 'P3', '--run-id', 'd1', '--out', `${out}-drop`];
  assert.ok(cli(home, 'plan', '--repo', dropRepo, '--base', d.base).json.obligations.some((o) => o.id === 'submit.dedup-retry'));
  assert.equal(cli(home, 'run', ...dropArgs).code, 0);
  const intFile = findResult(`${out}-drop`, 'd1', 'integration', 'full-integration.json');
  const intEnv = JSON.parse(readFileSync(intFile, 'utf8'));
  writeFileSync(intFile, JSON.stringify({ ...intEnv, assertions: intEnv.assertions.filter((r) => r.name !== 'orders.submit.dedup-on-lost-ack') }));
  assert.equal(cli(home, 'verify', ...dropArgs).code, 2);
}));

test('Python pilot Control 4: porting to renamed modules and Make targets preserves normalized verdicts', () => withSandbox('py-pilot-c4-', ({ home, repo, out }) => {
  const runPair = (name, layout, variant) => {
    const dir = join(dirname(repo), name);
    const { base } = createPythonOrdersRepo(dir, { layout });
    writeRepoFiles(dir, { [layout.decodePath]: variant });
    commitRepo(dir, 'change decoder');
    const args = ['--repo', dir, '--base', base, '--task', 'P4', '--run-id', 'p1', '--out', `${out}-${name}`];
    cli(home, 'run', ...args);
    const v = cli(home, 'verify', ...args);
    return { code: v.code, rules: Object.fromEntries(Object.entries(v.json.rules).map(([k, r]) => [k, r.verdict])) };
  };
  const origOk = runPair('orig-ok', DEFAULT_LAYOUT, `${DECODE_VARIANTS.ok}# refactor\n`);
  const portOk = runPair('port-ok', PORTED_LAYOUT, `${DECODE_VARIANTS.ok}# refactor\n`);
  assert.equal(origOk.code, 0);
  assert.deepEqual(portOk, origOk);

  const origFail = runPair('orig-fail', DEFAULT_LAYOUT, DECODE_VARIANTS.allowsOverlongKey);
  const portFail = runPair('port-fail', PORTED_LAYOUT, DECODE_VARIANTS.allowsOverlongKey);
  assert.equal(origFail.code, 1);
  assert.deepEqual(portFail, origFail);
}));
