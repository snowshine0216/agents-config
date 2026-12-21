#!/usr/bin/env node
// Checks which shared skills each client lists automatically against the reviewed manifest
// (docs/agents/skill-catalog.json) and a description budget. Read-only.
// Codex reads ~/.agents/skills directly and hides a skill through `[[skills.config]] enabled = false`
// in ~/.codex/config.toml or `allow_implicit_invocation: false` in agents/openai.yaml.
// Claude lists ~/.claude/skills entries; only those resolving into ~/.agents/skills count here,
// and `disable-model-invocation: true` keeps a skill out of its automatic list.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const CLIENTS = ['codex', 'claude'];
const STATES = ['auto', 'hidden'];
const BLOCK = /^[>|][+-]?$/;

const frontmatter = (text) => /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1].split(/\r?\n/) ?? [];
const unquote = (s) => s.replace(/^(["'])(.*)\1$/, '$2');

export const descriptionOf = (text) => {
  const lines = frontmatter(text);
  const at = lines.findIndex((l) => /^description:/.test(l));
  if (at < 0) return '';
  const head = lines[at].replace(/^description:\s*/, '');
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((l) => !/^\s/.test(l));
  const more = (end < 0 ? rest : rest.slice(0, end)).map((l) => l.trim()).filter(Boolean);
  return (BLOCK.test(head) ? more : [unquote(head), ...more]).join(' ').trim();
};

const flag = (text, key) => frontmatter(text).some((l) => new RegExp(`^${key}:\\s*true\\s*$`).test(l));

export const codexDisabled = (toml) => new Set(
  toml.split(/^(?=\[)/m)
    .filter((block) => block.startsWith('[[skills.config]]') && /^enabled\s*=\s*false\s*$/m.test(block))
    .map((block) => /^path\s*=\s*"([^"]*)"/m.exec(block)?.[1])
    .filter(Boolean),
);

const real = (path) => { try { return realpathSync(path); } catch { return null; } };
const read = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : '');
const entries = (dir) => (existsSync(dir) ? readdirSync(dir).filter((n) => !n.startsWith('.')).sort() : []);
const skillAt = (name, dir) => {
  const text = read(join(dir, 'SKILL.md'));
  return text ? { name, dir, text, chars: descriptionOf(text).length } : null;
};

const codexVisible = (shared, home) => {
  const disabled = [...codexDisabled(read(join(home, '.codex/config.toml')))].map((p) => real(p) ?? p);
  const noImplicit = (s) => /allow_implicit_invocation:\s*false/.test(read(join(s.dir, 'agents/openai.yaml')));
  return entries(shared).map((n) => skillAt(n, join(shared, n))).filter(Boolean)
    .filter((s) => !disabled.includes(real(join(s.dir, 'SKILL.md'))) && !noImplicit(s));
};

const claudeVisible = (shared, home) => {
  const root = join(home, '.claude/skills');
  return entries(root).map((n) => ({ n, dir: real(join(root, n)) }))
    .filter(({ dir }) => dir && dir.startsWith(shared + sep))
    .map(({ n, dir }) => skillAt(n, dir)).filter(Boolean)
    .filter((s) => !flag(s.text, 'disable-model-invocation'));
};

export const discover = ({ home }) => {
  const shared = real(join(home, '.agents/skills'));
  const strip = (list) => list.map(({ name, chars }) => ({ name, chars }));
  if (!shared) return { codex: [], claude: [] };
  return { codex: strip(codexVisible(shared, home)), claude: strip(claudeVisible(shared, home)) };
};

const driftFor = (client, skills, visible) => {
  const seen = new Set(visible.map((s) => s.name));
  const listed = visible.flatMap(({ name }) => {
    if (!skills[name]) return [{ name, problem: 'unlisted' }];
    return skills[name][client] === 'hidden' ? [{ name, problem: 'should-hide' }] : [];
  });
  const missing = Object.entries(skills).filter(([n, row]) => row[client] === 'auto' && !seen.has(n))
    .map(([name]) => ({ name, problem: 'missing' }));
  return [...listed, ...missing].sort((a, b) => a.name.localeCompare(b.name));
};

const clientReport = (client, manifest, visible) => {
  const chars = visible.reduce((sum, s) => sum + s.chars, 0);
  const largest = [...visible].sort((a, b) => b.chars - a.chars).slice(0, 5);
  return { visible: visible.length, chars, budget: manifest.budget, over: Math.max(0, chars - manifest.budget),
    drift: driftFor(client, manifest.skills, visible), largest };
};

export const checkCatalog = ({ manifest, visible }) => {
  const clients = Object.fromEntries(CLIENTS.map((c) => [c, clientReport(c, manifest, visible[c] ?? [])]));
  const ok = Object.values(clients).every((r) => !r.over && !r.drift.length);
  return { ok, clients };
};

const rowProblems = ([name, row]) => [
  ...CLIENTS.filter((c) => !STATES.includes(row?.[c])).map((c) => `${name}.${c} must be auto or hidden`),
  ...(CLIENTS.some((c) => row?.[c] === 'hidden') && !(typeof row.reason === 'string' && row.reason)
    ? [`${name} is hidden without a reason`] : []),
];

export const validateManifest = (m) => [
  ...(m?.schema === 'skill-catalog-v1' ? [] : ['schema must be skill-catalog-v1']),
  ...(Number.isInteger(m?.budget) && m.budget > 0 ? [] : ['budget must be a positive integer']),
  ...(m?.skills && typeof m.skills === 'object' ? Object.entries(m.skills).flatMap(rowProblems) : ['skills must be an object']),
];

const arg = (argv, f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const DEFAULT_MANIFEST = join(dirname(fileURLToPath(import.meta.url)), '../../docs/agents/skill-catalog.json');

export const main = (argv) => {
  if (!argv.includes('--check')) { console.error('usage: skill-catalog.mjs --check [--home DIR] [--manifest FILE]'); return 2; }
  const file = resolve(arg(argv, '--manifest') ?? DEFAULT_MANIFEST);
  let manifest;
  try { manifest = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { console.error(`cannot read ${file}: ${e.message}`); return 2; }
  const problems = validateManifest(manifest);
  if (problems.length) { console.error(JSON.stringify({ manifest: file, problems }, null, 2)); return 2; }
  const report = checkCatalog({ manifest, visible: discover({ home: resolve(arg(argv, '--home') ?? process.env.HOME) }) });
  console.log(JSON.stringify(report, null, 2));
  return report.ok ? 0 : 1;
};

const invokedDirectly = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (invokedDirectly()) process.exitCode = main(process.argv.slice(2));
