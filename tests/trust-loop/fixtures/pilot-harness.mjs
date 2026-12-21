// Shared sandbox and CLI helpers for the disposable Python orders pilot tests.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
