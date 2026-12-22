// The allowlist. Only named fields are kept, at every depth; everything else is left out and counted.
// A name is a dotted path: "user.id" keeps that key only. Arrays are looked through: "rows.name" applies to each item.
const HIDDEN = /^(reasoning|reasoning_content|thinking|redacted_thinking|chain_of_thought|scratchpad)$/i;
const THOUGHT = /<(think|thinking|reasoning)>[\s\S]*?(<\/\1>|$)/gi;
const MAX_ITEMS = 1000;
const MAX_NODES = 10_000;
const MAX_DEPTH = 8;

const leftOut = (ctx) => { ctx.dropped += 1; };
const shortened = (ctx, field, originalLength) => { ctx.truncated = [...ctx.truncated, { field: `${ctx.root}.${field}`, originalLength }]; };

const textOf = (value, path, ctx) => {
  const clean = value.replace(THOUGHT, '');
  if (clean.length === value.length && value.length <= ctx.maxChars) return value;
  shortened(ctx, path, value.length);
  return clean.slice(0, ctx.maxChars);
};

// Only plain data: a getter belongs to the work and is never run here.
const dataKeys = (value) => Object.keys(value).map((key) => [key, Object.getOwnPropertyDescriptor(value, key)]);

const objectOf = (value, path, ctx) => Object.fromEntries(dataKeys(value).flatMap(([key, found]) => {
  const child = path ? `${path}.${key}` : key;
  if (!('value' in found) || HIDDEN.test(key) || !(ctx.allow.has(child) || ctx.parents.has(child))) {
    if (found.value !== undefined || !('value' in found)) leftOut(ctx);
    return [];
  }
  const kept = keep(found.value, child, ctx);
  return kept === undefined ? [] : [[key, kept]];
}));

const listOf = (value, path, ctx) => {
  if (value.length > MAX_ITEMS) shortened(ctx, path, value.length);
  return value.slice(0, MAX_ITEMS).map((item) => keep(item, path, ctx) ?? null);
};

const scalarOf = (value, path, ctx) => {
  if (!ctx.allow.has(path)) return undefined;
  if (typeof value === 'string') return textOf(value, path, ctx);
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : value.toISOString();
  return value === null || typeof value === 'boolean' || Number.isFinite(value) ? value : undefined;
};

const nested = (value, path, ctx) => {
  if (HIDDEN.test(String(Object.getOwnPropertyDescriptor(value, 'type')?.value))) return undefined;
  ctx.seen.add(value);
  const kept = Array.isArray(value) ? listOf(value, path, ctx) : objectOf(value, path, ctx);
  ctx.seen.delete(value);
  return kept;
};

// Their entries are not plain data, so they would be recorded as empty.
const opaque = (value) => value instanceof Map || value instanceof Set;

const keep = (value, path, ctx) => {
  if (value === undefined) return undefined;
  ctx.nodes += 1;
  const isNested = value !== null && typeof value === 'object' && !(value instanceof Date);
  const blocked = opaque(value) || ctx.nodes > MAX_NODES || (isNested && (ctx.seen.has(value) || ctx.seen.size >= MAX_DEPTH));
  const kept = blocked ? undefined : (isNested ? nested : scalarOf)(value, path, ctx);
  if (kept === undefined) leftOut(ctx);
  return kept;
};

const parentsOf = (allow) => new Set(allow.flatMap((path) => path.split('.').slice(0, -1)
  .map((_, i, parts) => parts.slice(0, i + 1).join('.'))));

const contextOf = (allow, root, maxChars) => ({ allow: new Set(allow), parents: parentsOf(allow), root, maxChars,
  dropped: 0, truncated: [], nodes: 0, seen: new Set() });

// { content, dropped, truncated }. content is undefined when there is nothing that may be recorded. Never throws.
export const sanitize = (value, { allow = [], root, maxChars = 4000 }) => {
  if (value === undefined || value === null) return { content: undefined, dropped: 0, truncated: [] };
  const ctx = contextOf(allow, root, maxChars);
  try {
    const plain = typeof value === 'object' && !Array.isArray(value) && !opaque(value);
    if (plain) ctx.seen.add(value);
    const content = plain ? objectOf(value, '', ctx) : undefined;
    return { content, dropped: ctx.dropped + (plain ? 0 : 1), truncated: ctx.truncated };
  } catch {
    return { content: undefined, dropped: 1, truncated: [] };
  }
};
