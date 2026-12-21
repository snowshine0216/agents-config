// Shared sandbox and CLI helpers for the disposable Python orders pilot tests.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commitRepo, createPythonOrdersRepo, writeRepoFiles } from './python-orders.mjs';

export const CLI = join(dirname(fileURLToPath(import.meta.url)), '../../../scripts/trust-loop/trust-loop.mjs');

export const cli = (home, ...args) => {
  const res = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8', env: { ...process.env, HOME: home, CODEX_HOME: join(home, '.codex') } });
  return { code: res.status, json: res.stdout.trim().startsWith('{') ? JSON.parse(res.stdout) : null, stderr: res.stderr };
};

export const withSandbox = (prefix, fn) => {
  const root = mkdtempSync(join(tmpdir(), prefix));
  const home = join(root, 'empty-home');
  try { return fn({ root, home, repo: join(root, 'repo'), out: join(root, 'out') }); }
  finally { rmSync(root, { recursive: true, force: true }); }
};

export const findResult = (outDir, runId, cls, filename) => {
  const attempt = join(outDir, runId, 'attempt-1', 'results', cls, filename);
  return existsSync(attempt) ? attempt : null;
};

export const runArgs = (repo, base, task, runId, out) => ['--repo', repo, '--base', base, '--task', task, '--run-id', runId, '--out', out];

// Creates a disposable repo, commits `files` (or files(layout)) on top of its base and returns { layout, base }.
export const changedRepo = (dir, files, opts = {}) => {
  const { layout, base } = createPythonOrdersRepo(dir, opts);
  writeRepoFiles(dir, typeof files === 'function' ? files(layout) : files);
  commitRepo(dir, 'change');
  return { layout, base };
};

export const runThenVerify = (home, args) => ({ run: cli(home, 'run', ...args), verdict: cli(home, 'verify', ...args) });

export const failedObligations = (verdict) => Object.entries(verdict.json.rules)
  .flatMap(([rule, r]) => (r.obligations ?? []).filter((o) => o.verdict !== 'PASS').map((o) => ({ rule, id: o.id, verdict: o.verdict, detail: o.detail })));

// Runs make in a checkout with an empty HOME and a minimal environment (no BASE unless passed as an argument).
export const makeIn = (dir, home, ...args) => {
  mkdirSync(home, { recursive: true });
  return spawnSync('make', args, { cwd: dir, env: { PATH: process.env.PATH, HOME: home, CODEX_HOME: join(home, '.codex') }, encoding: 'utf8' });
};
