// Trace completeness, as defined in contracts.md.
import { canonical } from './canonical.mjs';

export const byTrace = (events) => events.reduce((map, e) => map.set(e.trace, [...(map.get(e.trace) ?? []), e]), new Map());

export const rootOf = (events) => events.find((e) => e.event === 'start' && e.parent === null);

export const traceProblems = (events) => {
  const starts = events.filter((e) => e.event === 'start');
  const ends = events.filter((e) => e.event === 'end');
  const count = (list, span) => list.filter((e) => e.span === span).length;
  const spans = new Set(starts.map((s) => s.span));
  const roots = starts.filter((s) => s.parent === null);
  return [
    ...[...spans].filter((span) => count(starts, span) !== 1).map((span) => `span ${span} starts twice`),
    ...[...spans].filter((span) => count(ends, span) !== 1).map((span) => `span ${span} does not have exactly one end`),
    ...ends.filter((e) => !spans.has(e.span)).map((e) => `span ${e.span} ends without a start`),
    ...starts.filter((s) => s.parent !== null && !spans.has(s.parent)).map((s) => `span ${s.span} has a missing parent`),
    ...(roots.length === 1 ? [] : [`has ${roots.length} root spans, not one`]),
    ...ends.filter((e) => e.lost > 0).map((e) => `${e.lost} events could not be recorded`),
    ...(roots.length !== 1 || (roots[0].versions && typeof roots[0].versions === 'object') ? [] : ['the root has no versions']),
  ];
};

// Why this trace cannot serve as evidence for a case and trial, or null.
export const evidenceProblem = (events, testCase, trial) => {
  if (!events?.length) return 'the trace is not found';
  const [first] = traceProblems(events);
  if (first) return first;
  const root = rootOf(events);
  return root.case === testCase && root.trial === trial ? null : 'the trace ran another case or trial';
};

const rootEnd = (events) => {
  const root = rootOf(events ?? []);
  return (events ?? []).find((e) => e.event === 'end' && e.span === root?.span);
};

// Why the run behind this trace did not finish, or null. Its output then proves nothing.
export const unfinished = (events) => {
  const end = rootEnd(events);
  return end && end.status !== 'ok' ? `the capability did not finish: ${end.status === 'timeout' ? 'timeout' : 'error'}` : null;
};

// True when the output a verdict rests on was cut or had fields left out, so a PASS cannot be trusted.
export const shortened = (events) => {
  const end = rootEnd(events);
  const inputOnly = (t) => String(t?.field).startsWith('input.');
  return Boolean(end) && (end.dropped > 0 || (end.truncated ?? []).some((t) => !inputOnly(t)));
};

// A shortened text agrees when it is the start of the case's text and states its length.
const agrees = (recorded, expected, cut) => (cut && typeof expected === 'string' && typeof recorded === 'string'
  ? cut.originalLength === expected.length && expected.startsWith(recorded) : canonical(recorded) === canonical(expected));

// A recorded input field that the case also has must agree with it, so a recording cannot serve another case.
export const inputProblem = (events, testCase) => {
  const root = rootOf(events);
  const recorded = root?.input ?? {};
  const cutOf = (key) => (root?.truncated ?? []).find((t) => t.field === `input.${key}`);
  const differs = Object.keys(testCase.input).filter((key) => Object.hasOwn(recorded, key)
    && !agrees(recorded[key], testCase.input[key], cutOf(key)));
  return differs.length ? `the recorded input differs from the case in ${differs.join(', ')}` : null;
};
