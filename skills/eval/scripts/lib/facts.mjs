// Read-only facts about a project. Names and counts only: file contents are never returned.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { statOf, walk } from './walk.mjs';

const SKIP = new Set(['.git', 'node_modules', 'vendor', 'dist', 'build', 'target', '.venv', 'venv', '__pycache__', '.worktrees']);
const LIMIT = 20000;
const LANGUAGES = { '.js': 'JavaScript', '.mjs': 'JavaScript', '.cjs': 'JavaScript', '.jsx': 'JavaScript', '.ts': 'TypeScript',
  '.tsx': 'TypeScript', '.py': 'Python', '.go': 'Go', '.rs': 'Rust', '.java': 'Java', '.kt': 'Kotlin', '.rb': 'Ruby',
  '.php': 'PHP', '.cs': 'C#', '.swift': 'Swift', '.sql': 'SQL' };
const NAME = /^[\w:.-]{1,80}$/;

// Regular files up to 1 MB; a link or special file reads as empty.
const readSmall = (root, path) => {
  const stat = statOf(join(root, path));
  return stat?.isFile() && stat.size < 1_000_000 ? readFileSync(join(root, path), 'utf8') : '';
};

const record = (v) => (v !== null && typeof v === 'object' && !Array.isArray(v) ? v : {});

const packageJson = (root) => {
  try {
    const value = record(JSON.parse(readSmall(root, 'package.json')));
    return Object.fromEntries(['scripts', 'dependencies', 'devDependencies'].map((key) => [key, record(value[key])]));
  } catch { return { scripts: {}, dependencies: {}, devDependencies: {} }; }
};

const languages = (files) => Object.entries(files.reduce((count, path) => {
  const ext = extname(path);
  const name = Object.hasOwn(LANGUAGES, ext) ? LANGUAGES[ext] : null;
  return name ? { ...count, [name]: (count[name] ?? 0) + 1 } : count;
}, {})).map(([name, total]) => ({ name, files: total })).sort((a, b) => b.files - a.files);

const testRunners = (root, files, pkg) => {
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const scripts = Object.values(pkg.scripts).join('\n');
  const python = readSmall(root, 'pyproject.toml') + readSmall(root, 'requirements.txt');
  return [
    ...['jest', 'vitest', 'mocha', 'ava', '@playwright/test', 'promptfoo'].filter((n) => Object.hasOwn(deps, n)),
    ...(/\bnode\b.*--test\b/.test(scripts) ? ['node:test'] : []),
    ...(/\bpytest\b/.test(python) || files.some((p) => /(^|\/)(pytest\.ini|conftest\.py)$/.test(p)) ? ['pytest'] : []),
    ...(files.includes('go.mod') ? ['go test'] : []),
    ...(files.includes('Cargo.toml') ? ['cargo test'] : []),
  ];
};

const commands = (root, pkg) => {
  const npm = Object.keys(pkg.scripts).filter((n) => NAME.test(n)).map((n) => [n, `npm run ${n}`]);
  const make = [...readSmall(root, 'Makefile').matchAll(/^([\w.-]+):(?!=)/gm)].map((m) => [m[1], `make ${m[1]}`]);
  const matching = (pattern) => [...npm, ...make].filter(([n]) => pattern.test(n)).map(([, c]) => c).sort();
  return { eval: matching(/eval/i), test: matching(/^test\b/i) };
};

const revision = (root) => {
  if (statOf(join(root, '.git'))?.isSymbolicLink()) return null;
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  try {
    return execFileSync('git', ['-c', 'core.fsmonitor=false', '-C', root, 'rev-parse', '--verify', 'HEAD'],
      { env: { ...env, GIT_OPTIONAL_LOCKS: '0' }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch { return null; }
};

export const facts = (root) => {
  const entries = walk(root, { skip: SKIP, limit: LIMIT });
  const files = entries.filter((e) => e.kind === 'file').map((e) => e.path)
    .filter((p) => !p.split('/').some((part) => /^\.env($|\.)/.test(part)));
  const pkg = packageJson(root);
  return {
    schema: 'eval-inspect-v1',
    languages: languages(files),
    testRunners: testRunners(root, files, pkg),
    commands: commands(root, pkg),
    evalFiles: files.filter((p) => /(^|\/)evals?(\/|[._-])|[._-]evals?[._-]/i.test(p)).slice(0, 200),
    recordings: files.filter((p) => /\.jsonl$|(^|\/)(recordings|traces|cassettes|transcripts)\//i.test(p)).slice(0, 200),
    git: { revision: revision(root) },
    truncated: entries.length >= LIMIT,
  };
};
