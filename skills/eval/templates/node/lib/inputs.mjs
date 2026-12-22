// Does a recorded root input belong to the case it is filed under?
// `differs`: it shows another value. `absent`: it lacks something of the case, so it cannot tell.
import { createHash } from 'node:crypto';
import { canonical } from './canonical.mjs';
import { isObject } from './files.mjs';
import { rootOf } from './traces.mjs';

const found = (differs, absent) => ({ differs, absent });
const same = found([], []);
const merged = (results) => found(results.flatMap((r) => r.differs), results.flatMap((r) => r.absent));
const sha = (text) => createHash('sha256').update(text).digest('hex');

// A cut text agrees only by the hash of the whole text. Without a hash it cannot be confirmed.
const textOf = (cut, expected, path) => {
  if (!cut.sha256) return found([], [path]);
  return cut.sha256 === sha(expected) ? same : found([path], []);
};

const listOf = (recorded, expected, { path, at, cuts, cut }) => {
  const short = recorded.length < expected.length;
  if (recorded.length !== expected.length && !(cut && short)) return found([path], []);
  const items = recorded.map((item, i) => (item === null && expected[i] !== null
    ? found([], [path]) : compare(item, expected[i], `${at}.${i}`, cuts)));
  return merged([...items, short ? found([], [path]) : same]);
};

const objectOf = (recorded, expected, { path, at, cuts }) => merged([
  ...Object.keys(expected).map((key) => (Object.hasOwn(recorded, key)
    ? compare(recorded[key], expected[key], at ? `${at}.${key}` : key, cuts) : found([], [path ? `${path}.${key}` : key]))),
  ...Object.keys(recorded).filter((key) => !Object.hasOwn(expected, key)).map((key) => found([`${path}.${key}`], [])),
]);

// `at` names the exact place, with list positions; `path` is the field name the allowlist uses.
const compare = (recorded, expected, at, cuts) => {
  const path = at.replace(/\.\d+(?=\.|$)/g, '');
  const cut = cuts.get(`input.${at}`);
  if (cut && cut.originalLength !== expected?.length) return found([path], []);
  if (typeof recorded === 'string' && typeof expected === 'string') {
    if (cut) return textOf(cut, expected, path);
    return recorded === expected ? same : found([path], []);
  }
  if (Array.isArray(recorded) && Array.isArray(expected)) return listOf(recorded, expected, { path, at, cuts, cut });
  if (isObject(recorded) && isObject(expected)) return objectOf(recorded, expected, { path, at, cuts });
  return canonical(recorded) === canonical(expected) ? same : found([path], []);
};

export const inputProblem = (events, testCase) => {
  const root = rootOf(events);
  // The first note of a place is the one made from the full text.
  const cuts = new Map([...(root?.truncated ?? [])].reverse().map((t) => [t.field, t]));
  const result = compare(root?.input ?? {}, testCase.input, '', cuts);
  return { differs: [...new Set(result.differs)], absent: [...new Set(result.absent)] };
};
