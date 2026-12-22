// Strict readers for the suite's files. A broken input is an InputError naming the file and line.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export class InputError extends Error {}

export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
export const ID = /^[a-z0-9][a-z0-9-]*$/;

// null when the file does not exist.
export const readText = (path) => {
  try { return readFileSync(path, 'utf8'); } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw new InputError(`${path} cannot be read (${e.code})`);
  }
};

const parse = (text, where) => {
  try { return JSON.parse(text); } catch { throw new InputError(`${where} is not valid JSON`); }
};

export const readJson = (path) => {
  const text = readText(path);
  if (text === null) throw new InputError(`${path} is missing`);
  return parse(text, path);
};

// One object per line, each passing `valid`. A missing file is an empty list.
export const readJsonl = (path, valid = () => true) => {
  const text = readText(path);
  if (!text) return [];
  return text.replace(/\n$/, '').split('\n').map((line, i) => {
    const row = parse(line, `${path} line ${i + 1}`);
    if (isObject(row) && valid(row)) return row;
    throw new InputError(`${path} line ${i + 1} does not have the required fields`);
  });
};

// The fields the owner allows into traces and recordings. No file means nothing is recorded.
export const readAllow = (root) => {
  const path = join(root, 'allow.json');
  if (readText(path) === null) return [];
  const list = readJson(path);
  if (Array.isArray(list) && list.every((name) => typeof name === 'string' && name !== '')) return list;
  throw new InputError(`${path} must be an array of field names`);
};

export const listFiles = (dir, suffix) => {
  try { return readdirSync(dir).filter((n) => n.endsWith(suffix)).sort().map((n) => join(dir, n)); } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw new InputError(`${dir} cannot be read (${e.code})`);
  }
};
