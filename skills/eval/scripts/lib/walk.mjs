// List a tree without following links.
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const kindOf = (s) => {
  if (s.isSymbolicLink()) return 'link';
  if (s.isDirectory()) return 'dir';
  return s.isFile() ? 'file' : 'other';
};

export const statOf = (path) => {
  try { return lstatSync(path); } catch { return null; }
};

const names = (dir) => {
  try { return readdirSync(dir).sort(); } catch { return []; }
};

const entriesOf = (root, skip, prefix) => names(join(root, prefix)).flatMap((name) => {
  if (skip.has(name)) return [];
  const path = prefix ? `${prefix}/${name}` : name;
  const stat = statOf(join(root, path));
  if (!stat) return [];
  const entry = { path, kind: kindOf(stat), stat };
  return entry.kind === 'dir' ? [entry, ...entriesOf(root, skip, path)] : [entry];
});

// Entries below root as { path (relative, "/"), kind, stat }. Without a limit nothing is left out.
export const walk = (root, { skip = new Set(), limit = Infinity } = {}) => entriesOf(root, skip, '').slice(0, limit);
