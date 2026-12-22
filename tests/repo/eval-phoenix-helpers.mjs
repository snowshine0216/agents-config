// A fake @arizeai/phoenix-otel that keeps ended spans in the shape of Phoenix's REST span list
// as captured from Phoenix 23.2.0 (fixtures/eval-phoenix), and a platform project to import into.
import { join } from 'node:path';
import { LIB, node, put } from './eval-suite-helpers.mjs';
import { approve, threeCases } from './eval-tamper-helpers.mjs';

export const TEMPLATE = join(LIB, '..');
export const { createPhoenixSink } = await import(join(TEMPLATE, 'phoenix.mjs')).catch(() => ({}));
export const { createRecorder } = await import(join(TEMPLATE, 'trace.mjs'));

// Span times come with microseconds. Annotation times are whole seconds.
const iso = (date) => date.toISOString().replace('Z', '000+00:00');
const hex = (n, size) => n.toString(16).padStart(size, '0');

const STATUS = ['UNSET', 'OK', 'ERROR'];
// OpenTelemetry keeps 128 attributes per span by default and drops the new ones after that.
const LIMIT = 128;
const limited = (kept, more) => Object.entries(more)
  .reduce((all, [key, value]) => (key in all || Object.keys(all).length < LIMIT ? { ...all, [key]: value } : all), kept);

// One span that lands in `exported` when it ends.
const fakeSpan = ({ name, options, ids, parent }, exported, onEnd) => {
  let attributes = limited({}, options.attributes);
  let code = 0;
  const end = (at) => {
    onEnd?.();
    exported.push({ id: ids.spanId, name, context: { trace_id: ids.traceId, span_id: ids.spanId }, parent_id: parent?.spanContext().spanId ?? null,
      span_kind: attributes['openinference.span.kind'], start_time: iso(options.startTime), end_time: iso(at),
      status_code: STATUS[code], status_message: '', attributes, events: [] });
  };
  return { spanContext: () => ids, end, setStatus: (status) => { code = status.code; },
    setAttributes: (more) => { attributes = limited(attributes, more); } };
};

export const fakeOtel = ({ onEnd, shutdown = async () => {} } = {}) => {
  const exported = [];
  const registered = [];
  let spans = 0;
  let traces = 0;
  const startSpan = (name, options, context) => {
    spans += 1;
    const parent = options.root ? undefined : context?.span;
    if (!parent) traces += 1;
    const ids = { traceId: parent ? parent.spanContext().traceId : hex(traces, 32), spanId: hex(spans, 16) };
    return fakeSpan({ name, options, ids, parent }, exported, onEnd);
  };
  const provider = { getTracer: () => ({ startSpan }), shutdown };
  const module = { register: (options) => { registered.push(options); return provider; }, SpanStatusCode: { OK: 1, ERROR: 2 },
    context: { active: () => ({}) }, trace: { setSpan: (context, span) => ({ ...context, span }) } };
  return { load: async () => module, spans: exported, registered };
};

export const ALLOW = ['question', 'schema', 'sql', 'raw'];
export const PLAN = () => threeCases({ tracing: { mode: 'platform', platform: 'phoenix', instrument: [], record: ALLOW } });
const INPUTS = Object.fromEntries(PLAN().cases.map((c) => [c.id, c.input]));
export const GOOD = 'SELECT region FROM orders';
export const BAD = 'SELECT 1 FROM a JOIN b ON o.id = c.id';

// The application: one request per case, with a model call and a parse under it.
export const appRun = async (write, sqls, extra = {}) => {
  const recorder = createRecorder({ write, allow: ALLOW });
  for (const [id, sql] of Object.entries(sqls)) {
    await recorder.run({ case: id, trial: 1, name: 'ask', input: INPUTS[id], versions: { code: 'c', prompt: 'p' }, ...extra }, async (root) => {
      const raw = await recorder.span({ kind: 'model', name: 'write' }, (s) => {
        s.set({ output: { raw: JSON.stringify({ sql }) }, usage: { inputTokens: 5, outputTokens: 2 } });
        return JSON.stringify({ sql });
      });
      root.set({ output: recorder.parse('read', raw, JSON.parse) });
    });
  }
};
export const SQLS = () => Object.fromEntries(PLAN().cases.map((c) => [c.id, GOOD]));

export const platformProject = (t) => {
  const project = approve(t, PLAN());
  put(project, 'evals/evaluators/wrong-join.mjs', `export const evaluate = ({ output }) => (typeof output?.sql !== 'string'
  ? { verdict: 'UNPROVEN', reason: 'no sql' } : { verdict: output.sql.includes('o.id = c.id') ? 'FAIL' : 'PASS', reason: 'join' });\n`);
  return project;
};

let exports = 0;
export const importFile = (project, data, args = []) => {
  exports += 1;
  const file = join(project, `export-${exports}.json`);
  put(project, `export-${exports}.json`, JSON.stringify(data));
  return node(join(project, 'evals/import-traces.mjs'), ['--export', file, ...args], { cwd: project });
};
export const verdictOf = (project, run = 'r', count = 3) => {
  node(join(project, 'evals/run.mjs'), ['--run', run], { cwd: project });
  return node(join(project, 'evals/report.mjs'), ['--run', run, '--trace-count', String(count)], { cwd: project }).json;
};

export const exportOf = async (sqls = SQLS()) => {
  const otel = fakeOtel();
  const sink = await createPhoenixSink({ projectName: 'app-dev', load: otel.load });
  await appRun(sink.write, sqls);
  return otel.spans;
};
export const rootSpan = (spans, caseId) => spans.find((s) => s.attributes['eval.case'] === caseId);
export const annotation = (span, extra = {}) => ({ id: 'QW5ub3RhdGlvbjox', span_id: span.context.span_id, name: 'wrong-join-v0.1',
  annotator_kind: 'HUMAN', result: { label: 'PASS', score: null, explanation: 'totals match' }, user_id: 'user-1', identifier: '',
  source: 'API', metadata: {},
  created_at: '2026-12-22T10:00:00+00:00', updated_at: '2026-12-22T10:00:00+00:00', ...extra });
