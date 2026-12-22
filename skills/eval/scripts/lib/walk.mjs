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

const entriesOf = (root, descend, prefix) => names(join(root, prefix)).flatMap((name) => {
  const path = prefix ? `${prefix}/${name}` : name;
  const stat = statOf(join(root, path));
  if (!stat) return [];
  const entry = { path, name, kind: kindOf(stat), stat };
  return entry.kind === 'dir' && descend(entry) ? [entry, ...entriesOf(root, descend, path)] : [entry];
});

// Every entry below root as { path (relative, "/"), name, kind, stat }. A folder that `descend` rejects is listed, not entered.
export const walk = (root, descend = () => true) => entriesOf(root, descend, '');
