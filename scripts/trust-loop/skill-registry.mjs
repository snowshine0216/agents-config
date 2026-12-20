// Skill registrations: which skills may be auto-selected, which are manual, and which must never be selected.
// Classification comes from the files themselves (SKILL.md frontmatter, agents/openai.yaml, Codex config), never from a name list alone.
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Fallback when no catalog is supplied: names known to be manual, disabled or explicit-only on this machine.
// Retired 20 December 2026: replaced by bootstrap.mjs --dry-run + doctor.mjs, debugging + TDD with correction.proof,
// and explicitly scoped history reviews. Never selectable, whatever a catalog or repo says.
export const RETIRED_SKILLS = Object.freeze(['bootstrap-trust-loop', 'correction-guard', 'correct']);
export const KNOWN_NON_AUTO = Object.freeze([
  ...RETIRED_SKILLS, 'create-verification-skill', 'maintain-verification-skill', 'benchmark-checklist', 'no-comments',
  'grill-me', 'grill-with-docs', 'grilling',
]);
const RECIPE_NAME = /^verify-[a-z0-9-]+$/;

const frontmatter = (text) => {
  const block = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? '';
  const field = (key) => new RegExp(`^${key}:\\s*["']?([^"'\\n]+?)["']?\\s*$`, 'm').exec(block)?.[1] ?? null;
  return { name: field('name'), disableModelInvocation: field('disable-model-invocation') === 'true' };
};

const implicitAllowed = (dir) => {
  const yaml = join(dir, 'agents/openai.yaml');
  if (!existsSync(yaml)) return true;
  return !/^\s*allow_implicit_invocation:\s*false\s*$/m.test(readFileSync(yaml, 'utf8'));
};

export const readRegistration = (dir, dirName, disabledPaths = []) => {
  const file = join(dir, 'SKILL.md');
  if (!existsSync(file)) return null;
  const real = realpathSync(file);
  const { name, disableModelInvocation } = frontmatter(readFileSync(file, 'utf8'));
  const base = { name: dirName, source: real };
  if (name !== dirName) return { ...base, invocation: 'invalid', reason: `frontmatter name ${name ?? '(none)'} differs from directory` };
  if (disabledPaths.some((p) => existsSync(p) && realpathSync(p) === real)) return { ...base, invocation: 'disabled' };
  const manual = disableModelInvocation || !implicitAllowed(dirname(real));
  return { ...base, invocation: manual ? 'manual' : 'auto' };
};

export const scanSkillRoots = (roots, { disabledPaths = [] } = {}) => roots
  .filter((root) => existsSync(root))
  .flatMap((root) => readdirSync(root).map((n) => readRegistration(join(root, n), n, disabledPaths)))
  .filter(Boolean);

export const classifyRegistrations = (registrations) => {
  const byName = Object.groupBy(registrations, (r) => r.name);
  return Object.fromEntries(Object.entries(byName).map(([name, rows]) => {
    const sources = [...new Set(rows.map((r) => r.source))].sort();
    const kinds = [...new Set(rows.map((r) => r.invocation))];
    const status = sources.length > 1 ? 'ambiguous' : kinds[0];
    return [name, { status, sources }];
  }));
};

const fallbackStatus = (name) => {
  if (KNOWN_NON_AUTO.includes(name)) return 'manual';
  return RECIPE_NAME.test(name) ? 'auto' : 'unknown';
};

export const selectAutoSkills = (requested = [], catalog = null) => {
  const names = [...new Set(requested.map((r) => (typeof r === 'string' ? r : r?.name)).filter(Boolean))];
  const statusOf = (name) => (RETIRED_SKILLS.includes(name) ? 'retired' : catalog ? (catalog[name]?.status ?? 'unknown') : fallbackStatus(name));
  const rows = names.map((name) => ({ name, status: statusOf(name) }));
  return {
    selected: rows.filter((r) => r.status === 'auto').map((r) => r.name),
    rejected: rows.filter((r) => r.status !== 'auto').map((r) => ({ name: r.name, reason: r.status })),
  };
};

export const buildCommandMenu = (catalog) => Object.entries(catalog)
  .filter(([, entry]) => entry.status === 'manual')
  .map(([name, entry]) => ({ name, invoke: `$${name}`, source: entry.sources[0] }))
  .sort((a, b) => a.name.localeCompare(b.name));

export const parseCodexDisabled = (toml) => toml
  .split(/^\[\[skills\.config\]\]\s*$/m).slice(1)
  .map((block) => block.split(/^\[/m)[0])
  .filter((block) => /^\s*enabled\s*=\s*false\s*$/m.test(block))
  .map((block) => /^\s*path\s*=\s*"([^"]+)"/m.exec(block)?.[1])
  .filter(Boolean);

const invokedDirectly = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (invokedDirectly()) {
  const home = process.env.HOME;
  const codexConfig = join(home, '.codex/config.toml');
  const disabledPaths = existsSync(codexConfig) ? parseCodexDisabled(readFileSync(codexConfig, 'utf8')) : [];
  const roots = process.argv.slice(2).length ? process.argv.slice(2) : [join(home, '.agents/skills')];
  const catalog = classifyRegistrations(scanSkillRoots(roots, { disabledPaths }));
  const counts = Object.groupBy(Object.keys(catalog), (n) => catalog[n].status);
  console.log(JSON.stringify({ counts: Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, v.length])), menu: buildCommandMenu(catalog), notAuto: Object.fromEntries(Object.entries(counts).filter(([k]) => k !== 'auto')) }, null, 2));
}
