#!/usr/bin/env node
// Run one command and record its exit status as a single named assertion in a trust-loop/check-v1 envelope.
// For checks without a test report: type checkers, linters, architecture scripts (tsc, mypy, ruff, eslint).
// Usage: node exit-check.mjs <class> <assertion name> -- <command> [args...]   (no shell)
import { spawnSync } from 'node:child_process';
import { realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHECK_CLASSES } from './adapter.mjs';
import { toEnvelope } from './node-check.mjs';

export const rowFor = (name, res) => {
  if (res.error) return { name, file: null, ok: false, skipped: false, failure: { kind: 'setup', message: `could not run: ${res.error.message}` } };
  if (res.status === 0) return { name, file: null, ok: true, skipped: false };
  return { name, file: null, ok: false, skipped: false, failure: { kind: 'assertion', message: `command exited ${res.status ?? res.signal}` } };
};

const usage = () => { process.stderr.write(`usage: exit-check.mjs <${CHECK_CLASSES.join('|')}> <assertion name> -- <command> [args...]\n`); return 2; };

export const main = (argv) => {
  const [cls, name] = argv;
  const command = argv.slice(3);
  if (!CHECK_CLASSES.includes(cls) || !name || name === '--' || argv[2] !== '--' || !command.length) return usage();
  const res = spawnSync(command[0], command.slice(1), { stdio: ['ignore', 'inherit', 'inherit'] });
  const status = res.error ? 1 : (res.status ?? 1);
  const context = process.env.TRUST_LOOP_CONTEXT ? JSON.parse(process.env.TRUST_LOOP_CONTEXT) : { task: 'local', runId: 'local', commit: 'local' };
  const stage = process.env.TRUST_LOOP_STAGE ?? 'full';
  const envelope = toEnvelope({ cls, context, stage, rows: [rowFor(name, res)], status });
  if (process.env.TRUST_LOOP_RESULT_DIR) writeFileSync(join(process.env.TRUST_LOOP_RESULT_DIR, `${stage}-${cls}.json`), JSON.stringify(envelope));
  return envelope.status === 'PASS' ? 0 : Math.max(1, status);
};

const invokedDirectly = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (invokedDirectly()) process.exitCode = main(process.argv.slice(2));
