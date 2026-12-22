// Read-only facts about a project. Names and counts only: file contents are never returned.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { statOf, walk } from './walk.mjs';

// Folders that hold installed, built or temporary files in any project.
const GENERATED = new Set(['.git', 'node_modules', 'vendor', 'dist', 'build', 'target', '.venv', 'venv', '__pycache__', '.worktrees',
  'coverage', '.next', '.turbo', 'Pods', 'DerivedData']);
const TEMPORARY = /^(tmp|temp)$|^\..*(tmp|temp|cache)$/i;
// Recordings are often ignored by Git, so these are scanned even then.
const EVIDENCE = /^(evals?|recordings|traces|cassettes|transcripts)$/i;
const CAP = 200;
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

// Git only reads the repository here: no hooks, no monitor, no index write.
const git = (root, args) => {
  if (statOf(join(root, '.git'))?.isSymbolicLink()) return '';
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
  try {
    return execFileSync('git', ['-c', 'core.fsmonitor=false', '-C', root, ...args], { env: { ...env, GIT_OPTIONAL_LOCKS: '0' },
      encoding: 'utf8', maxBuffer: 50_000_000, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch { return ''; }
};

// Folders the project's own ignore rules name.
const ignoredFolders = (root) => new Set(git(root, ['ls-files', '-z', '--others', '--ignored', '--exclude-standard', '--directory'])
  .split('\0').filter((p) => p.endsWith('/') && p !== './').map((p) => p.slice(0, -1)));

const scan = (root) => {
  const ignored = ignoredFolders(root);
  const skipped = ({ path, name }) => GENERATED.has(name) || TEMPORARY.test(name) || (ignored.has(path) && !EVIDENCE.test(name));
  const entries = walk(root, (e) => !skipped(e));
  return {
    skipped: entries.filter((e) => e.kind === 'dir' && skipped(e)).map((e) => e.path),
    files: entries.filter((e) => e.kind === 'file').map((e) => e.path)
      .filter((p) => !p.split('/').some((part) => /^\.env($|\.)/.test(part))),
  };
};

// A list cut to a readable length, with its real total beside it.
const capped = (key, list) => ({ [key]: list.slice(0, CAP), [`${key}Total`]: list.length });

export const facts = (root) => {
  const { files, skipped } = scan(root);
  const pkg = packageJson(root);
  return {
    schema: 'eval-inspect-v1',
    languages: languages(files),
    testRunners: testRunners(root, files, pkg),
    commands: commands(root, pkg),
    ...capped('evalFiles', files.filter((p) => /(^|\/)evals?(\/|[._-])|[._-]evals?[._-]/i.test(p))),
    ...capped('recordings', files.filter((p) => /\.jsonl$|(^|\/)(recordings|traces|cassettes|transcripts)\//i.test(p))),
    ...capped('skipped', skipped),
    git: { revision: git(root, ['rev-parse', '--verify', 'HEAD']).trim() || null },
  };
};
