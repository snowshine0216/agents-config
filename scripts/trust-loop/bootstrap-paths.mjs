// Ancestor safety for bootstrap writes: every existing parent of a destination must be a real in-repo directory.
import { lstatSync, realpathSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';

const lstatOrNull = (path) => { try { return lstatSync(path); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

const prefixes = (rel) => dirname(rel).split('/').filter((part) => part && part !== '.')
  .map((_, i, parts) => parts.slice(0, i + 1).join('/'));

const insideReal = (repoReal, path) => {
  const real = realpathSync(path);
  return real === repoReal || real.startsWith(`${repoReal}${sep}`);
};

const reasonFor = (repoReal, abs, prefix) => {
  const st = lstatOrNull(join(abs, prefix));
  if (!st) return null;
  if (st.isSymbolicLink()) return `ancestor ${prefix} is a symlink; refusing to write through it`;
  if (!st.isDirectory()) return `ancestor ${prefix} is not a directory`;
  return insideReal(repoReal, join(abs, prefix)) ? null : `ancestor ${prefix} resolves outside the repository`;
};

export const ancestorConflict = (abs, rel) => {
  const repoReal = realpathSync(abs);
  const reason = prefixes(rel).map((prefix) => reasonFor(repoReal, abs, prefix)).find(Boolean);
  return reason ? { path: rel, reason } : null;
};
