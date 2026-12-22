#!/usr/bin/env node
// Run the suite. Default: replay recordings, no calls. --live runs the capability inside the plan's ceilings.
// Usage: node evals/run.mjs [--live] [--run ID]. Exit 0 all results written, 2 stopped early or bad input.
import { appendFileSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { planDrift } from './lib/drift.mjs';
import { ID, InputError, readAllow } from './lib/files.mjs';
import { pairs } from './lib/grade.mjs';
import { live } from './lib/live.mjs';
import { loadSuite } from './lib/load.mjs';
import { replay } from './lib/replay.mjs';
import { createRecorder } from './trace.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));

// A new file in a real folder; never follows a link or reuses a run ID.
const open = (dir, run) => {
  const folder = join(ROOT, dir);
  mkdirSync(folder, { recursive: true });
  if (lstatSync(folder).isSymbolicLink()) throw new InputError(`evals/${dir} is a symbolic link`);
  const path = join(folder, `${run}.jsonl`);
  try { writeFileSync(path, '', { flag: 'wx' }); } catch { throw new InputError(`run ${run} already exists in evals/${dir}`); }
  return (lines) => appendFileSync(path, lines.map((l) => `${JSON.stringify(l)}\n`).join(''));
};

const recorderFor = (run, allow) => {
  const append = open('traces', run);
  return createRecorder({ write: (event) => append([event]), allow });
};

const readArgs = () => {
  const spec = { live: { type: 'boolean', default: false }, run: { type: 'string' } };
  const { values } = parseArgs({ options: spec, strict: true });
  const run = values.run ?? `run-${new Date().toISOString().replace(/\D/g, '')}`;
  if (!ID.test(run)) throw new InputError('--run must match ^[a-z0-9][a-z0-9-]*$');
  return { run, isLive: values.live };
};

const main = async () => {
  const { run, isLive } = readArgs();
  const suite = { ...loadSuite(ROOT), root: ROOT, run };
  const wanted = pairs(suite);
  const expected = wanted.reduce((n, p) => n + p.testCase.failureModes.length, 0);
  // Before the adapter is loaded: a changed plan may carry ceilings nobody approved.
  if (isLive && planDrift(suite.plan, suite.approved).length) {
    throw new InputError('plan.json is not the approved plan in evals/approved.json; no call was made');
  }
  // The allowlist is read before the adapter, so a bad one stops the run before any call.
  const allow = isLive ? readAllow(ROOT) : [];
  const adapter = isLive ? await import('./adapter.mjs') : null;
  const save = open('results', run);
  const outcome = isLive
    ? await live(suite, wanted, save, { adapter, recorder: recorderFor(run, allow) })
    : await replay(suite, wanted, save);
  const exit = outcome.stopped || outcome.written < expected ? 2 : 0;
  return { exit, body: { run, mode: isLive ? 'live' : 'replay', expected, ...outcome } };
};

const { exit, body } = await main().catch((e) => ({ exit: 2, body: { error: String(e?.message ?? e) } }));
// Exit here, so a request that ignored its abort signal cannot keep the process alive.
process.stdout.write(`${JSON.stringify(body)}\n`, () => process.exit(exit));
