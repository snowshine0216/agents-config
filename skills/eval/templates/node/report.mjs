#!/usr/bin/env node
// Count the results of a run and give the verdict. Reads only.
// Usage: node evals/report.mjs [--run ID] [--trace-count N] [--root DIR]. Exit 0 PASS, 1 FAIL, 2 UNPROVEN.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { assess } from './lib/assess.mjs';
import { InputError } from './lib/files.mjs';
import { loadRun, loadSuite } from './lib/load.mjs';

const readArgs = () => {
  const spec = { run: { type: 'string' }, root: { type: 'string' }, 'trace-count': { type: 'string' } };
  const { values } = parseArgs({ options: spec, strict: true });
  const count = values['trace-count'];
  if (count !== undefined && !/^\d+$/.test(count)) throw new InputError('--trace-count must be a whole number');
  const root = values.root ? resolve(values.root) : dirname(fileURLToPath(import.meta.url));
  return { run: values.run, root, traceCount: count === undefined ? null : Number(count) };
};

const modeLines = (modes = []) => [
  ...(modes.length ? [`Mode: ${modes.join(' and ')}`] : []),
  ...(modes.includes('replay') ? ['Replay graded recorded outputs, not the current code.'] : []),
];

const summarise = ({ verdict, run, modes, counts, gaps = [], error }) => [
  `${verdict}: run ${run ?? 'none'}`,
  ...modeLines(modes),
  ...(counts ? [`${counts.pass} PASS, ${counts.fail} FAIL, ${counts.unproven} UNPROVEN of ${counts.expected} expected`] : []),
  ...(error ? [error] : []),
  ...gaps.slice(0, 20).map((g) => `- ${g.kind}: ${[g.case, g.failureMode].filter(Boolean).join(' / ')} ${g.detail}`),
  ...(gaps.length > 20 ? [`- and ${gaps.length - 20} more`] : []),
].join('\n');

const report = () => {
  const { run, root, traceCount } = readArgs();
  const suite = loadSuite(root);
  const loaded = loadRun(root, run);
  return assess({ ...suite, run: loaded.run, results: loaded.results,
    traces: { replay: suite.recordings, live: loaded.live }, traceCount });
};

const outcome = (() => {
  try { return report(); } catch (e) { return { verdict: 'UNPROVEN', exit: 2, error: String(e?.message ?? e) }; }
})();
const summary = summarise(outcome);
process.stdout.write(`${JSON.stringify({ ...outcome, summary }, null, 2)}\n`);
process.stderr.write(`${summary}\n`);
process.exitCode = outcome.exit;
