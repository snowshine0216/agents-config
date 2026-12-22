// Convert spans, as listed by Phoenix, into trace events. A trace that cannot be converted exactly is
// rejected with a reason; nothing is guessed.
// The span fields were checked against an export captured from Phoenix 23.2.0. They are documented at:
//   https://arize.com/docs/phoenix/sdk-api-reference/rest-api/api-reference/spans/list-spans-with-simple-filters-no-dsl
//   https://arize.com/docs/ax/concepts/otel-openinference/semantic-conventions
import { attr, contentOf, endFields, notesOf, timeOf } from './phoenix-content.mjs';
import { id } from './results.mjs';
import { traceProblems } from './traces.mjs';

const KINDS = ['request', 'model', 'parse', 'tool', 'retrieval', 'guardrail', 'delivery'];
const PHOENIX_KINDS = { LLM: 'model', TOOL: 'tool', RETRIEVER: 'retrieval', GUARDRAIL: 'guardrail' };

const isRoot = (span) => span.parent_id === null || span.parent_id === undefined;

const kindOf = (span) => {
  const own = attr(span, 'eval.kind');
  if (KINDS.includes(own)) return own;
  if (PHOENIX_KINDS[span.span_kind]) return PHOENIX_KINDS[span.span_kind];
  return isRoot(span) && ['CHAIN', 'AGENT'].includes(span.span_kind) ? 'request' : null;
};

const spanProblem = (span) => {
  const name = `span ${id(span.context?.span_id) ? span.context.span_id : '?'}`;
  if (!id(span.context?.span_id) || !id(span.context?.trace_id)) return `${name} has no usable ID`;
  if (!span.end_time) return `${name} has no end`;
  if (!timeOf(span.start_time) || !timeOf(span.end_time)) return `${name} has a time that is missing or has no zone`;
  if (!kindOf(span)) return `${name} has a span kind that cannot be mapped`;
  return ['OK', 'ERROR', 'UNSET'].includes(span.status_code) ? null : `${name} has an unknown status`;
};

// Failed when either OpenTelemetry or the recorder says so. UNSET means no error was recorded,
// unless the span carries an exception.
const statusOf = (span) => {
  const stated = attr(span, 'eval.status');
  if (stated === 'timeout') return 'timeout';
  const failed = span.status_code === 'ERROR' || (stated !== undefined && stated !== 'ok')
    || (span.status_code === 'UNSET' && (span.events ?? []).some((e) => e?.name === 'exception'));
  return failed ? 'error' : 'ok';
};

const rootFields = (span) => {
  const testCase = attr(span, 'eval.case');
  const versions = Object.fromEntries(['code', 'prompt', 'model', 'settings']
    .map((key) => [key, String(attr(span, `eval.versions.${key}`) || 'unknown')]));
  return { ...(testCase === undefined ? {} : { case: testCase, trial: Number(attr(span, 'eval.trial')) }), versions };
};

const startOf = (span, allow) => {
  const kind = kindOf(span);
  const input = contentOf(span, 'input', { allow, root: 'input' });
  const session = attr(span, 'session.id');
  const turn = Number(attr(span, 'eval.turn'));
  const retryOf = attr(span, 'eval.retry_of');
  return { event: 'start', trace: span.context.trace_id, span: span.context.span_id, parent: span.parent_id ?? null, kind,
    name: String(span.name || kind).slice(0, 200), at: timeOf(span.start_time), ...(isRoot(span) ? rootFields(span) : {}),
    ...(input.content === undefined ? {} : { input: input.content }), ...(id(session) ? { session } : {}),
    ...(Number.isInteger(turn) && turn >= 1 ? { turn } : {}), ...(id(retryOf) ? { retryOf } : {}),
    ...notesOf(span, 'start', [input]) };
};

const endOf = (span, allow) => ({ event: 'end', trace: span.context.trace_id, span: span.context.span_id,
  status: statusOf(span), at: timeOf(span.end_time), ...endFields(span, { allow, kind: kindOf(span), status: statusOf(span) }) });

// Nested order: a span's start, its children by start time, its end.
const ordered = (spans, parent, allow) => spans.filter((s) => (s.parent_id ?? null) === parent)
  .sort((a, b) => Date.parse(a.start_time) - Date.parse(b.start_time))
  .flatMap((s) => [startOf(s, allow), ...ordered(spans, s.context.span_id, allow), endOf(s, allow)]);

const eventsOf = (spans, allow) => {
  const known = new Set(spans.map((s) => s.context.span_id));
  const tops = [...new Set(spans.map((s) => s.parent_id ?? null).filter((p) => p === null || !known.has(p)))];
  return tops.flatMap((parent) => ordered(spans, parent, allow));
};

const rootProblem = (root, spans) => {
  if (Number(attr(root, 'eval.spans')) !== spans.length) {
    return `the root states ${attr(root, 'eval.spans') ?? 'no'} spans and the export has ${spans.length}: a span may be missing`;
  }
  if (!['code', 'prompt', 'model', 'settings'].some((k) => attr(root, `eval.versions.${k}`))) return 'the root has no versions';
  const [testCase, trial] = [attr(root, 'eval.case'), attr(root, 'eval.trial')];
  if (testCase === undefined && trial === undefined) return null;
  return id(testCase) && Number.isInteger(Number(trial)) && Number(trial) >= 1 ? null : 'the root has a case or trial that is not usable';
};

const convertOne = (trace, spans, allow) => {
  const reason = spans.map(spanProblem).find(Boolean);
  if (reason) return { id: trace, reason };
  const ids = spans.map((s) => s.context.span_id);
  if (new Set(ids).size !== ids.length) return { id: trace, reason: 'a span is listed twice' };
  const events = eventsOf(spans, allow);
  const [broken] = traceProblems(events);
  if (broken) return { id: trace, reason: broken };
  const root = spans.find(isRoot);
  const bad = rootProblem(root, spans);
  return bad ? { id: trace, reason: bad } : { id: trace, events, root: events[0] };
};

export const convertSpans = (spans, allow) => {
  const grouped = spans.reduce((map, s) => {
    const trace = String(s?.context?.trace_id);
    return map.set(trace, [...(map.get(trace) ?? []), s ?? {}]);
  }, new Map());
  const all = [...grouped].map(([trace, own]) => convertOne(trace, own, allow));
  return { traces: all.filter((t) => !t.reason), rejected: all.filter((t) => t.reason).map((t) => ({ trace: t.id, reason: t.reason })) };
};
