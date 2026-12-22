// Add converted traces and labels to the suite. Nothing that exists is overwritten.
import { appendFileSync, lstatSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonical } from './canonical.mjs';
import { InputError, listFiles, readJsonl, readText } from './files.mjs';
import { byTrace, rootOf } from './traces.mjs';

const statOf = (path) => { try { return lstatSync(path); } catch { return null; } };
const jsonl = (rows) => rows.map((r) => `${JSON.stringify(r)}\n`).join('');

// A link could send the write outside the project.
const ensureSafe = (root) => {
  ['recordings', 'labelled'].forEach((name) => {
    const stat = statOf(join(root, name));
    if (stat && !stat.isDirectory()) throw new InputError(`evals/${name} is not a folder of its own`);
  });
  const labels = statOf(join(root, 'labels.jsonl'));
  if (labels && !(labels.isFile() && labels.nlink === 1)) throw new InputError('evals/labels.jsonl is a link');
};

const existing = (root) => byTrace(['recordings', 'labelled']
  .flatMap((name) => listFiles(join(root, name), '.jsonl').flatMap((path) => readJsonl(path))));

const pairOf = (root) => (root?.case === undefined ? null : `case ${root.case} trial ${root.trial}`);

const conflict = (trace, { stored, traces, cases }) => {
  const pair = pairOf(trace.root);
  if (stored.has(trace.id)) return 'this trace exists with other content; it is not overwritten';
  if (!pair) return null;
  if (!cases.has(trace.root.case)) return `${pair}: the case is unknown`;
  if ([...stored.values()].some((events) => pairOf(rootOf(events)) === pair)) return `${pair} is already recorded; it is not overwritten`;
  return traces.filter((t) => pairOf(t.root) === pair).length > 1 ? `${pair} has two traces in the export; neither is chosen` : null;
};

// { fresh: traces to write, known: already imported, rejected }
export const sortTraces = (root, traces, cases) => {
  ensureSafe(root);
  const stored = existing(root);
  const same = (t) => stored.has(t.id) && canonical(stored.get(t.id)) === canonical(t.events);
  const rows = traces.filter((t) => !same(t)).map((t) => ({ t, reason: conflict(t, { stored, traces, cases }) }));
  return { known: traces.filter(same), fresh: rows.filter((r) => !r.reason).map((r) => r.t),
    rejected: rows.filter((r) => r.reason).map((r) => ({ trace: r.t.id, reason: r.reason })) };
};

export const writeTraces = (root, traces) => traces.forEach((t) => {
  const dir = join(root, t.root.case === undefined ? 'labelled' : 'recordings');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `import-${t.id}.jsonl`), jsonl(t.events), { flag: 'wx' });
});

// Appends the labels whose ID is not there yet, and says how many.
export const appendLabels = (root, labels) => {
  const path = join(root, 'labels.jsonl');
  const text = readText(path) ?? '';
  const ids = new Set(readJsonl(path).map((l) => l.id));
  const added = [...new Map(labels.filter((l) => !ids.has(l.id)).map((l) => [l.id, l])).values()];
  if (added.length) appendFileSync(path, `${text && !text.endsWith('\n') ? '\n' : ''}${jsonl(added)}`);
  return added.length;
};
