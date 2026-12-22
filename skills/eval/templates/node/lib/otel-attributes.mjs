// A recorder event as OpenTelemetry attributes: OpenInference names for Phoenix, `eval.` names for the importer.
const KINDS = { request: 'CHAIN', model: 'LLM', parse: 'CHAIN', tool: 'TOOL', retrieval: 'RETRIEVER',
  guardrail: 'GUARDRAIL', delivery: 'CHAIN' };

const present = (object) => Object.fromEntries(Object.entries(object).filter(([, v]) => v !== undefined && v !== null));
const content = (side, value) => (value === undefined ? {}
  : { [`${side}.value`]: JSON.stringify(value), [`${side}.mime_type`]: 'application/json' });
const notes = (side, event) => ({ [`eval.${side}_dropped`]: event.dropped,
  [`eval.${side}_truncated`]: event.truncated && JSON.stringify(event.truncated) });

export const startAttributes = (event, spanIds) => present({
  'openinference.span.kind': KINDS[event.kind] ?? 'CHAIN', 'eval.kind': event.kind,
  'eval.case': event.case, 'eval.trial': event.trial, 'eval.turn': event.turn, 'session.id': event.session,
  'eval.retry_of': spanIds.get(event.retryOf),
  ...Object.fromEntries(Object.entries(event.versions ?? {}).map(([key, v]) => [`eval.versions.${key}`, v])),
  ...content('input', event.input), ...notes('start', event),
});

// `spans` is set on the root only: it lets the importer see that no span was lost on the way.
export const endAttributes = (event, spans) => present({
  ...content('output', event.output), ...notes('end', event),
  'eval.status': event.status, 'eval.error_type': event.error?.type, 'eval.lost': event.lost, 'eval.spans': spans,
  'eval.end_state': event.endState && JSON.stringify(event.endState),
  'llm.token_count.prompt': event.usage?.inputTokens, 'llm.token_count.completion': event.usage?.outputTokens,
  'eval.latency_ms': event.usage?.latencyMs, 'eval.cost.amount': event.usage?.cost?.amount,
  'eval.cost.currency': event.usage?.cost?.currency,
  ...Object.fromEntries((event.documents ?? []).map((id, i) => [`retrieval.documents.${i}.document.id`, id])),
});
