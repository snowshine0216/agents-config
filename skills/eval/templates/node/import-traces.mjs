#!/usr/bin/env node
// Import an exported file of Phoenix spans and annotations into recordings and labels. Reads a file, never
// the network. Usage: node evals/import-traces.mjs --export FILE [--labeler NAME]
// The file is { "spans": [...], "annotations": [...] } with every page of both lists.
// Exit 0 all imported, 1 something rejected, 2 bad input.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { planDrift } from './lib/drift.mjs';
import { InputError, isObject, readJson, readJsonl } from './lib/files.mjs';
import { appendLabels, sortTraces, writeTraces } from './lib/import-write.mjs';
import { loadSuite } from './lib/load.mjs';
import { convertSpans } from './lib/phoenix-export.mjs';
import { convertAnnotations, mergeLabels } from './lib/phoenix-labels.mjs';

const ROOT = dirname(fileURLToPath(import.meta.url));
const REVIEW = 'Read the new files and labels before committing: only sanitized content the owner approved belongs in evals/.';

const readExport = () => {
  const { values } = parseArgs({ options: { export: { type: 'string' }, labeler: { type: 'string' } }, strict: true });
  if (!values.export) throw new InputError('usage: node evals/import-traces.mjs --export FILE [--labeler NAME]');
  const data = readJson(values.export);
  const keys = ['spans', 'annotations', 'next_cursor'];
  if (!isObject(data) || !Array.isArray(data.spans) || !Array.isArray(data.annotations) || Object.keys(data).some((k) => !keys.includes(k))) {
    throw new InputError('the export must be { "spans": [...], "annotations": [...] }');
  }
  if (data.next_cursor) throw new InputError('the export has next_cursor: fetch every page first');
  return { ...data, labeler: values.labeler };
};

// A span ID that two spans share points nowhere: which one was labelled is not guessed.
const spanIndex = (spans) => spans.reduce((map, s) => map.set(s?.context?.span_id, map.has(s?.context?.span_id)
  ? { shared: true } : { trace: s?.context?.trace_id, isRoot: (s?.parent_id ?? null) === null }), new Map());

const main = () => {
  const data = readExport();
  const suite = loadSuite(ROOT);
  // The plan names the fields that may be saved, so only the approved plan may name them.
  if (planDrift(suite.plan, suite.approved).length) {
    throw new InputError('plan.json is not the approved plan in evals/approved.json; nothing was written');
  }
  const converted = convertSpans(data.spans, suite.plan.tracing.record);
  const sorted = sortTraces(ROOT, converted.traces, new Set(suite.cases.map((c) => c.id)));
  const usable = new Map([...sorted.fresh, ...sorted.known].map((t) => [t.id, { case: t.root.case }]));
  const labelled = convertAnnotations(data.annotations,
    { spans: spanIndex(data.spans), traces: usable, rubrics: suite.rubrics, labeler: data.labeler });
  const merged = mergeLabels(readJsonl(join(ROOT, 'labels.jsonl')), labelled.entries);
  writeTraces(ROOT, sorted.fresh);
  const labels = appendLabels(ROOT, merged.added.filter((l) => !l.withdrawn));
  const withdrawals = appendLabels(ROOT, merged.added.filter((l) => l.withdrawn));
  const rejected = [...converted.rejected, ...sorted.rejected, ...labelled.rejected, ...merged.rejected];
  return { exit: rejected.length ? 1 : 0, body: { added: { traces: sorted.fresh.length, labels, ...(withdrawals ? { withdrawals } : {}) },
    alreadyImported: sorted.known.length, rejected, review: REVIEW } };
};

const { exit, body } = (() => {
  try { return main(); } catch (e) { return { exit: 2, body: { error: String(e?.message ?? e) } }; }
})();
process.stdout.write(`${JSON.stringify(body, null, 2)}\n`);
process.exitCode = exit;
