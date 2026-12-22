// The content of an exported span, through the same allowlist as the recorder.
import { sanitize } from './content.mjs';
import { typeName, usageOf } from './event.mjs';
import { isObject } from './files.mjs';
import { id } from './results.mjs';

const ZONED = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;
const FIELD = /^(input|output|endState)\.[\w.-]{1,200}$/;
// Attributes may arrive as dotted keys or as nested objects.
export const attr = (span, key) => span.attributes?.[key] ?? key.split('.').reduce((v, part) => v?.[part], span.attributes);
export const timeOf = (value) => (ZONED.test(value) && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : null);
const SHA = /^[0-9a-f]{64}$/;
const json = (value) => { try { return JSON.parse(value); } catch { return value; } };

// A model reply that is not stated to be JSON stays one raw text.
const valueOf = (span, side) => {
  const value = attr(span, `${side}.value`);
  if (typeof value !== 'string') return value;
  const parsed = attr(span, `${side}.mime_type`) === 'application/json' ? json(value) : value;
  return !isObject(parsed) && side === 'output' && span.span_kind === 'LLM' ? { raw: value } : parsed;
};

export const contentOf = (span, side, settings) => sanitize(valueOf(span, side), settings);

// What was already left out or cut in the application, plus what this import did.
export const notesOf = (span, side, results) => {
  const stated = json(attr(span, `eval.${side}_truncated`) ?? '[]');
  const kept = (Array.isArray(stated) ? stated : []).filter((t) => FIELD.test(t?.field) && Number.isInteger(t.originalLength))
    .map(({ field, originalLength, sha256 }) => ({ field, originalLength, ...(SHA.test(sha256) ? { sha256 } : {}) }));
  const truncated = [...kept, ...results.flatMap((r) => r.truncated)];
  // A stated count can only add to what this import left out.
  const dropped = results.reduce((n, r) => n + r.dropped, Math.max(0, Number(attr(span, `eval.${side}_dropped`)) || 0));
  return { ...(dropped ? { dropped } : {}), ...(truncated.length ? { truncated } : {}) };
};

// Retrieved document IDs: the full list, or for other senders the flat keys or a nested list.
// A list that cannot be read is null: the per-document attributes may hold only a part.
const documentsOf = (span) => {
  const stated = attr(span, 'eval.documents');
  if (stated !== undefined) {
    const list = json(stated);
    return Array.isArray(list) ? list : null;
  }
  const flat = Object.entries(span.attributes ?? {}).filter(([k]) => /^retrieval\.documents\.\d+\.document\.id$/.test(k))
    .map(([, v]) => v);
  const nested = span.attributes?.retrieval?.documents;
  return flat.length || !Array.isArray(nested) ? flat : nested.map((d) => d?.document?.id);
};

const documentFields = (span) => {
  const listed = documentsOf(span);
  const ids = (listed ?? []).filter((v) => id(v));
  return { fields: ids.length ? { documents: ids } : {}, dropped: listed === null ? 1 : listed.length - ids.length };
};

const usageFields = (span, kind) => {
  const cost = { amount: attr(span, 'eval.cost.amount'), currency: attr(span, 'eval.cost.currency') };
  const usage = { inputTokens: attr(span, 'llm.token_count.prompt'), outputTokens: attr(span, 'llm.token_count.completion'),
    latencyMs: attr(span, 'eval.latency_ms'), cost };
  const stated = usage.inputTokens !== undefined || usage.latencyMs !== undefined;
  return kind === 'model' || stated
    ? { usage: usageOf(usage, Date.parse(timeOf(span.end_time)) - Date.parse(timeOf(span.start_time))) } : {};
};

const errorFields = (span, status) => {
  if (status === 'ok') return {};
  const type = attr(span, 'eval.error_type')
    ?? (span.events ?? []).find((e) => e?.name === 'exception')?.attributes?.['exception.type'];
  return { error: { type: typeName(type), message: 'message not recorded' } };
};

export const endFields = (span, { allow, kind, status }) => {
  const output = contentOf(span, 'output', { allow, root: 'output' });
  const state = sanitize(json(attr(span, 'eval.end_state')), { allow, root: 'endState' });
  const documents = documentFields(span);
  const lost = Number(attr(span, 'eval.lost'));
  return { ...(output.content === undefined ? {} : { output: output.content }),
    ...(state.content === undefined ? {} : { endState: state.content }), ...documents.fields,
    ...usageFields(span, kind), ...errorFields(span, status), ...(lost > 0 ? { lost } : {}),
    ...notesOf(span, 'end', [output, state, { dropped: documents.dropped, truncated: [] }]) };
};
