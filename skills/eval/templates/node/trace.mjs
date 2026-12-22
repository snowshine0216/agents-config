// Record what happened, one event per line: `start` before the work, `end` after it (format: contracts.md).
// Used by run.mjs and by an instrumented app. Node standard library only.
//   const recorder = createRecorder({ path: 'logs/traces.jsonl', allow: ['question', 'answer', 'raw'] });
//   await recorder.run({ name: 'ask', input }, async (span) => { ...; span.set({ output }); });
// A recording problem never changes the work: it is counted in stats() and leaves the trace incomplete.
import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { endEvent, startEvent } from './lib/event.mjs';

export const fileWriter = (path) => (event) => {
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, `${JSON.stringify(event)}\n`);
};

const noWriter = () => { throw new Error('the recorder has no path and no write'); };
const statusOf = (error) => (error?.timedOut === true || error?.name === 'TimeoutError' ? 'timeout' : 'error');

const emit = (recorder, state, build) => {
  const lost = () => { state.lost += 1; recorder.stats.failures += 1; };
  try {
    const event = build();
    state.events = [...state.events, event];
    const written = recorder.write(event);
    if (typeof written?.then === 'function') written.then(undefined, lost);
  } catch { lost(); }
};

const handleOf = (state, span) => {
  const box = { set: {}, error: null };
  const handle = { id: span, trace: state.trace, events: () => state.events,
    set: (fields) => { box.set = { ...box.set, ...fields }; },
    fail: (error) => { box.error = error ?? new Error(); } };
  return { box, handle };
};

// Closes a span once: the root also says how many events were lost.
const closer = (recorder, state, { span, kind, parent }, box) => {
  const began = performance.now();
  return (thrown) => emit(recorder, state, () => {
    const error = thrown ? thrown.error : box.error;
    const event = endEvent({ trace: state.trace, span, kind, status: thrown || box.error ? statusOf(error) : 'ok', error,
      set: box.set, latencyMs: Math.round(performance.now() - began), settings: recorder.settings });
    return parent === null && state.lost ? { ...event, lost: state.lost } : event;
  });
};

const record = (recorder, state, parent, options, work) => {
  state.count += 1;
  const span = `s${state.count}`;
  emit(recorder, state, () => startEvent({ trace: state.trace, span, parent, options, settings: recorder.settings }));
  const { box, handle } = handleOf(state, span);
  const close = closer(recorder, state, { span, kind: options.kind, parent }, box);
  const failed = (error) => { close({ error }); throw error; };
  let result;
  try { result = recorder.store.run({ state, span }, work, handle); } catch (error) { return failed(error); }
  if (typeof result?.then !== 'function') { close(); return result; }
  return result.then((value) => { close(); return value; }, failed);
};

const stateOf = (trace) => ({ trace, count: 0, lost: 0, events: [] });

const spanIn = (recorder, options, work) => {
  const here = recorder.store.getStore();
  if (here) return record(recorder, here.state, here.span, options, work);
  // No parent: written with a parent that does not exist, so the trace can never count as complete.
  recorder.stats.orphans += 1;
  return record(recorder, stateOf(`t-orphan-${randomUUID()}`), 'missing', options, work);
};

const unreadable = (span) => (value) => {
  if (value === undefined) span.fail(Object.assign(new Error(), { name: 'UnreadableReply' }));
  return value;
};

// Parsing is its own span, so an unreadable reply is a failed parse, not a successful call.
const parseIn = (span) => (name, raw, parser) => span({ kind: 'parse', name, input: { raw } }, (handle) => {
  const value = parser(raw);
  return typeof value?.then === 'function' ? value.then(unreadable(handle)) : unreadable(handle)(value);
});

export const createRecorder = ({ path, write = path ? fileWriter(path) : noWriter, allow = [], maxChars = 4000, errorMessages = false } = {}) => {
  const recorder = { write, store: new AsyncLocalStorage(), stats: { failures: 0, orphans: 0 },
    settings: { allow, maxChars, errorMessages } };
  const span = (options, work) => spanIn(recorder, options, work);
  const of = (kind) => (name, input, work) => span({ kind, name, input }, work);
  return {
    run: ({ trace = `t-${randomUUID()}`, ...options }, work) =>
      record(recorder, stateOf(trace), null, { kind: 'request', name: 'request', ...options }, work),
    span, parse: parseIn(span), tool: of('tool'), retrieval: of('retrieval'), guardrail: of('guardrail'), delivery: of('delivery'),
    stats: () => ({ ...recorder.stats }),
  };
};
