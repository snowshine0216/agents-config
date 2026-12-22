// Shared helpers for the recorder tests.
import { join } from 'node:path';
import { LIB } from './eval-suite-helpers.mjs';
import { read } from './eval-skill-helpers.mjs';

export const TRACE = join(LIB, '../trace.mjs');
export const { createRecorder } = await import(TRACE).catch(() => ({}));
export const { traceProblems, byTrace } = await import(join(LIB, 'traces.mjs'));
export const events = (path) => read(path).trim().split('\n').map((l) => JSON.parse(l));
export const starts = (list) => list.filter((e) => e.event === 'start');
export const endOf = (list, name) => {
  const start = starts(list).find((s) => s.name === name);
  return list.find((e) => e.event === 'end' && e.span === start.span);
};
export const ROOT_META = { case: 'c1', trial: 1, name: 'request' };
