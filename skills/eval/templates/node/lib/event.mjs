// Build trace events in the contracts.md format. Everything free-form goes through the allowlist.
import { sanitize } from './content.mjs';
import { ID } from './files.mjs';

const safeName = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
export const typeName = (name) => (typeof name === 'string' && safeName.test(name) ? name : 'Error');
const count = (v) => (Number.isFinite(v) && v >= 0 ? v : null);
const money = (c) => (count(c?.amount) !== null && /^[A-Z]{3}$/.test(c?.currency) ? { amount: c.amount, currency: c.currency } : null);
const idOf = (v) => (typeof v === 'string' && ID.test(v) ? v : undefined);

const contentOf = (fields, names, settings) => names.reduce((out, name) => {
  const { content, dropped, truncated } = sanitize(fields[name], { ...settings, root: name });
  return { fields: { ...out.fields, ...(content === undefined ? {} : { [name]: content }) },
    dropped: out.dropped + dropped, truncated: [...out.truncated, ...truncated] };
}, { fields: {}, dropped: 0, truncated: [] });

const noted = ({ dropped, truncated }) => ({ ...(dropped ? { dropped } : {}), ...(truncated.length ? { truncated } : {}) });

const versionsOf = (versions) => Object.fromEntries(['code', 'prompt', 'model', 'settings']
  .map((key) => [key, String(versions?.[key] || 'unknown')]));

const rootFields = (o) => ({
  ...(idOf(o.case) ? { case: o.case, trial: o.trial } : {}), versions: versionsOf(o.versions),
});

export const startEvent = ({ trace, span, parent, options: o, settings }) => {
  const content = contentOf(o, ['input'], settings);
  return { event: 'start', trace, span, parent, kind: o.kind, name: String(o.name ?? o.kind).slice(0, 200),
    at: new Date().toISOString(), ...(parent === null ? rootFields(o) : {}), ...content.fields,
    ...(idOf(o.session) ? { session: o.session } : {}), ...(Number.isInteger(o.turn) && o.turn >= 1 ? { turn: o.turn } : {}),
    ...(idOf(o.retryOf) ? { retryOf: o.retryOf } : {}), ...noted(content) };
};

export const usageOf = (usage, latencyMs) => ({
  inputTokens: count(usage?.inputTokens), outputTokens: count(usage?.outputTokens),
  cost: money(usage?.cost), latencyMs: count(usage?.latencyMs ?? latencyMs),
});

// The message is left out unless the caller asks: it can carry secrets.
export const errorOf = (error, settings) => {
  const type = (() => { try { return typeName(error?.name); } catch { return 'Error'; } })();
  const message = settings.errorMessages
    ? String(error?.message || 'no message').slice(0, settings.maxChars) : 'message not recorded';
  return { type, message };
};

const documentsOf = (documents) => {
  const list = Array.isArray(documents) ? documents : [];
  const kept = list.filter(idOf).slice(0, 1000);
  return { fields: Array.isArray(documents) ? { documents: kept } : {}, dropped: list.length - kept.length };
};

export const endEvent = ({ trace, span, kind, status, error, set, latencyMs, settings }) => {
  const content = contentOf(set, ['output', 'endState'], settings);
  const docs = documentsOf(set.documents);
  return { event: 'end', trace, span, status, at: new Date().toISOString(), ...content.fields, ...docs.fields,
    ...(kind === 'model' || set.usage ? { usage: usageOf(set.usage, latencyMs) } : {}),
    ...(status === 'ok' ? {} : { error: errorOf(error, settings) }),
    ...noted({ dropped: content.dropped + docs.dropped, truncated: content.truncated }) };
};
