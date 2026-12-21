#!/usr/bin/env node
// Run node:test files as one trust-loop check class and write a trust-loop/check-v1 envelope.
// Usage: node node-check.mjs <class> <test-file>...  (context from TRUST_LOOP_CONTEXT, output to TRUST_LOOP_RESULT_DIR)
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHECK_CLASSES } from './adapter.mjs';

const REPORTER = join(dirname(fileURLToPath(import.meta.url)), 'node-reporter.mjs');

export const toEnvelope = ({ cls, context, stage, rows, status }) => ({
  schema: 'trust-loop/check-v1', task: context.task, runId: context.runId, commit: context.commit, stage, id: cls, type: cls,
  status: status === 0 && rows.length > 0 && rows.every((r) => r.ok) ? 'PASS' : 'FAIL', assertions: rows,
});

const childEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'NODE_TEST_CONTEXT'));

const runNodeTests = (files) => {
  const tmp = mkdtempSync(join(tmpdir(), 'node-check-'));
  const sink = join(tmp, 'rows.jsonl');
  try {
    const res = spawnSync(process.execPath, ['--test', '--test-reporter=spec', '--test-reporter-destination=stdout', `--test-reporter=${REPORTER}`, `--test-reporter-destination=${sink}`, ...files], { stdio: ['ignore', 'inherit', 'inherit'], env: childEnv() });
    const text = (() => { try { return readFileSync(sink, 'utf8'); } catch { return ''; } })();
    return { status: res.status ?? 1, rows: text.split('\n').filter(Boolean).map((l) => JSON.parse(l)) };
  } finally { rmSync(tmp, { recursive: true, force: true }); }
};

const main = ([cls, ...files]) => {
  if (!CHECK_CLASSES.includes(cls) || files.length === 0) {
    process.stderr.write(`usage: node-check.mjs <${CHECK_CLASSES.join('|')}> <test-file>...\n`);
    return 2;
  }
  const context = process.env.TRUST_LOOP_CONTEXT ? JSON.parse(process.env.TRUST_LOOP_CONTEXT) : { task: 'local', runId: 'local', commit: 'local' };
  const stage = process.env.TRUST_LOOP_STAGE ?? 'full';
  const { status, rows } = runNodeTests(files);
  const envelope = toEnvelope({ cls, context, stage, rows, status });
  if (process.env.TRUST_LOOP_RESULT_DIR) writeFileSync(join(process.env.TRUST_LOOP_RESULT_DIR, `${stage}-${cls}.json`), JSON.stringify(envelope));
  return envelope.status === 'PASS' ? 0 : 1;
};

const invokedDirectly = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (invokedDirectly()) process.exitCode = main(process.argv.slice(2));
