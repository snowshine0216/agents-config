// Optional: send the recorder's events to a self-hosted Phoenix through @arizeai/phoenix-otel.
//   const sink = await createPhoenixSink({ projectName: 'my-app-dev' });
//   const recorder = createRecorder({ write: sink.write, allow });   // the allowlist masks before export
//   ... await sink.shutdown() before the process ends.
// The package is optional: without it, or with Phoenix down, the application runs as before.
// status().available means only that the package loaded, not that Phoenix is reachable. A lost batch shows
// as a failure at shutdown at best; one refused before that may never show. So compare the number of traces
// in Phoenix with an independent count, and pass that count to the report as --trace-count.
// URL and key: PHOENIX_COLLECTOR_ENDPOINT and PHOENIX_API_KEY. Never put a key in code.
// On 22 December 2026 the reviewer tried @arizeai/phoenix-otel 3.1.1 with local Phoenix 23.2.0 and made-up
// data, with and without authentication. With authentication on, requests without a key got 401. Sending
// with a missing or wrong key showed one failure at shutdown and left the app running normally. API keys
// worked for sending, export and REST labels. Phoenix filled `user_id`, so `--labeler` was unnecessary.
// With `PHOENIX_TELEMETRY_ENABLED=false` the page loaded neither Scarf nor Reo.dev. Outages were simulated
// with a local fake collector. Still untested are hand labelling in the web page,
// outages of a real server and other Phoenix versions.
//   https://arize.com/docs/phoenix/sdk-api-reference/typescript/packages/phoenix-otel
//   https://arize.com/docs/ax/concepts/otel-openinference/semantic-conventions
import { endAttributes, startAttributes } from './lib/otel-attributes.mjs';

const loadOtel = () => import('@arizeai/phoenix-otel');

// The spans of one trace that are still open, and how many it has started.
const traceOf = (state, id) => state.traces.get(id) ?? state.traces.set(id, { open: new Map(), ids: new Map(), count: 0 }).get(id);

const begin = (state, event) => {
  const { otel, tracer } = state;
  const trace = traceOf(state, event.trace);
  trace.count += 1;
  const parent = trace.open.get(event.parent);
  const context = parent ? otel.trace.setSpan(otel.context.active(), parent) : otel.context.active();
  // A root never takes a parent from the application's own tracing: that parent would not be exported here.
  const span = tracer.startSpan(event.name, { root: !parent, startTime: new Date(event.at),
    attributes: startAttributes(event, trace.ids) }, context);
  trace.open.set(event.span, span);
  trace.ids.set(event.span, span.spanContext().spanId);
  if (event.parent === null) trace.root = event.span;
};

const finish = (state, event) => {
  const trace = state.traces.get(event.trace);
  const span = trace?.open.get(event.span);
  if (!span) throw new Error('a span ended without a start');
  trace.open.delete(event.span);
  if (trace.open.size === 0) state.traces.delete(event.trace);
  span.setAttributes(endAttributes(event, event.span === trace.root ? trace.count : null));
  span.setStatus({ code: state.otel.SpanStatusCode[event.status === 'ok' ? 'OK' : 'ERROR'] });
  span.end(new Date(event.at));
};

const bounded = async (work, ms) => {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timed out')), ms); });
  try { await Promise.race([work(), late]); } finally { clearTimeout(timer); }
};

const connect = async ({ projectName, url, apiKey, load }) => {
  try {
    const otel = await load();
    // Not global, and no instrumentations: only the recorder's masked spans are exported.
    const provider = otel.register({ projectName, url, apiKey, batch: true, global: false });
    return { otel, provider, tracer: provider.getTracer('evals') };
  } catch {
    return null;
  }
};

export const createPhoenixSink = async ({ projectName, url, apiKey, load = loadOtel, shutdownMs = 2000 }) => {
  const connected = await connect({ projectName, url, apiKey, load });
  const state = { ...connected, traces: new Map() };
  let failures = 0;
  return {
    write: (event) => {
      try {
        if (!connected) throw new Error('Phoenix is not available');
        (event.event === 'start' ? begin : finish)(state, event);
      } catch { failures += 1; }
    },
    status: () => ({ available: Boolean(connected), failures }),
    shutdown: async () => {
      try { if (connected) await bounded(() => state.provider.shutdown(), shutdownMs); } catch { failures += 1; }
    },
  };
};
