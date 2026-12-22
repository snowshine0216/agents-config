// Create new files inside a project, or nothing at all. Refuses overwrites and linked paths.
import { closeSync, mkdirSync, openSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { statOf, walk } from './walk.mjs';

const refuse = (path, message) => [{ path, message }];
const outside = (root, path) => {
  const rel = relative(root, resolve(root, path));
  return rel === '' || rel.startsWith('..') || isAbsolute(rel);
};
const prefixes = (path) => path.split('/').map((_, i, parts) => parts.slice(0, i + 1).join('/'));

const linkProblem = (path, kind, stat) => {
  if (kind === 'link') return refuse(path, 'is a symbolic link');
  return kind === 'file' && stat.nlink > 1 ? refuse(path, 'is a hard link') : [];
};

const pathProblems = (root, path) => {
  if (outside(root, path)) return refuse(path, 'is outside the project');
  const found = prefixes(path).map((p) => ({ p, stat: statOf(join(root, p)) })).filter((x) => x.stat);
  return found.flatMap(({ p, stat }) => {
    if (stat.isSymbolicLink()) return refuse(p, 'is a symbolic link');
    if (p !== path) return stat.isDirectory() ? [] : refuse(p, 'is not a folder');
    return [...linkProblem(p, stat.isFile() ? 'file' : 'dir', stat), ...refuse(p, 'already exists')];
  });
};

// Links anywhere in the existing top folders would let a later run write outside the project.
const treeProblems = (root, paths) => [...new Set(paths.map((p) => p.split('/')[0]))]
  .filter((top) => statOf(join(root, top))?.isDirectory() && !outside(root, top))
  .flatMap((top) => walk(join(root, top)).flatMap((e) => linkProblem(`${top}/${e.path}`, e.kind, e.stat)));

const unique = (problems) => [...new Map(problems.map((p) => [`${p.path} ${p.message}`, p])).values()];

const rollback = (root, done) => [...done].reverse().forEach(({ path, dir }) => {
  try { (dir ? rmdirSync : unlinkSync)(join(root, path)); } catch { /* not empty or already gone */ }
});

// Missing folders, parents first. Each is its own step, so a failure leaves a full record to undo.
const missingDirs = (root, files) => [...new Set(files.flatMap((f) => prefixes(dirname(f.path)).filter((p) => p !== '.')))]
  .filter((p) => !statOf(join(root, p))?.isDirectory()).map((path) => ({ path, dir: true }));

// The file counts as ours as soon as it exists, so a failed write is removed too.
const createOne = (root, step, done, write) => {
  const path = join(root, step.path);
  if (step.dir) {
    mkdirSync(path);
    return [...done, step];
  }
  const fd = openSync(path, 'wx');
  const all = [...done, step];
  try {
    write(fd, step.content);
  } catch (error) {
    throw Object.assign(error, { done: all });
  } finally { closeSync(fd); }
  return all;
};

const writeAll = (root, files, write) => [...missingDirs(root, files), ...files].reduce((state, step) => {
  if (state.error) return state;
  try {
    return { done: createOne(root, step, state.done, write) };
  } catch (error) {
    return { done: error.done ?? state.done, error: refuse(step.path, `write failed: ${error.message}`) };
  }
}, { done: [] });

export const writeNew = (root, files, write = writeFileSync) => {
  const paths = files.map((f) => f.path);
  const problems = unique([...treeProblems(root, paths), ...paths.flatMap((p) => pathProblems(root, p))]);
  if (problems.length) return { refused: problems, created: [] };
  const { done, error } = writeAll(root, files, write);
  if (!error) return { refused: [], created: paths };
  rollback(root, done);
  return { refused: error, created: [] };
};
