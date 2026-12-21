#!/usr/bin/env node
// Makes each client's automatic skill list match docs/agents/skill-catalog.json, and undoes it.
// Codex: adds `[[skills.config]] enabled = false` blocks for hidden skills and removes such blocks
// for skills the manifest lists as auto; every other byte of ~/.codex/config.toml is kept.
// Claude: removes or creates only ~/.claude/skills links into ~/.agents/skills. Local folders,
// foreign links and openai.yaml policies are never touched; they are reported as `blocked`.
// --apply backs up config.toml and records every link change before writing; --restore reverses it.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, realpathSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { codexDisabled, discover, validateManifest } from './skill-catalog.mjs';

const sha = (text) => createHash('sha256').update(text).digest('hex');
const real = (p) => { try { return realpathSync(p); } catch { return null; } };
const lexists = (p) => { try { lstatSync(p); return true; } catch { return false; } };
const paths = (home) => ({ shared: join(home, '.agents/skills'), claude: join(home, '.claude/skills'), config: join(home, '.codex/config.toml') });
const skillFile = (home, name) => join(paths(home).shared, name, 'SKILL.md');
const linkTarget = (name) => `../../.agents/skills/${name}`;

const codexActions = (manifest, home, seen) => {
  const { config } = paths(home);
  const disabled = new Set([...codexDisabled(existsSync(config) ? readFileSync(config, 'utf8') : '')].map((p) => real(p) ?? p));
  return Object.entries(manifest.skills).flatMap(([name, row]) => {
    const visible = seen.has(name);
    if (row.codex === 'hidden') return visible ? [{ client: 'codex', kind: 'disable', name }] : [];
    if (visible || !existsSync(skillFile(home, name))) return [];
    return disabled.has(real(skillFile(home, name)))
      ? [{ client: 'codex', kind: 'enable', name }]
      : [{ client: 'codex', kind: 'blocked', name, why: 'hidden by agents/openai.yaml; edit the skill or the manifest' }];
  });
};

const claudeActions = (manifest, home, seen) => Object.entries(manifest.skills).flatMap(([name, row]) => {
  const entry = join(paths(home).claude, name);
  if (row.claude === 'hidden') {
    if (!seen.has(name)) return [];
    return lstatSync(entry).isSymbolicLink() ? [{ client: 'claude', kind: 'unlink', name, target: readlinkSync(entry) }]
      : [{ client: 'claude', kind: 'blocked', name, why: 'not a link; remove it by hand' }];
  }
  if (seen.has(name) || !existsSync(skillFile(home, name))) return [];
  return lexists(entry) ? [{ client: 'claude', kind: 'blocked', name, why: 'another entry already uses this name' }]
    : [{ client: 'claude', kind: 'link', name, target: linkTarget(name) }];
});

export const planCatalog = ({ manifest, home }) => {
  const visible = discover({ home });
  const names = (list) => new Set(list.map((s) => s.name));
  return [...codexActions(manifest, home, names(visible.codex)), ...claudeActions(manifest, home, names(visible.claude))];
};

const blocks = (toml) => toml.split(/^(?=\[)/m);
const pathOf = (block) => /^path\s*=\s*"([^"]*)"/m.exec(block)?.[1];

export const rewriteConfig = (toml, { disable, enable }) => {
  const drop = new Set([...disable, ...enable].map((p) => real(p) ?? p));
  const kept = blocks(toml).filter((b) => !(b.startsWith('[[skills.config]]') && drop.has(real(pathOf(b)) ?? pathOf(b))));
  const body = kept.join('');
  const added = disable.map((p) => `\n[[skills.config]]\npath = "${p}"\nenabled = false\n`).join('');
  return !added ? body : (body === '' || body.endsWith('\n') ? body : `${body}\n`) + added;
};

const writeCodex = (home, actions) => {
  const { config } = paths(home);
  const before = existsSync(config) ? readFileSync(config, 'utf8') : '';
  const pick = (kind) => actions.filter((a) => a.client === 'codex' && a.kind === kind).map((a) => skillFile(home, a.name));
  const after = rewriteConfig(before, { disable: pick('disable'), enable: pick('enable') });
  if (after !== before) { mkdirSync(dirname(config), { recursive: true }); writeFileSync(config, after); }
  return { after };
};

const writeClaude = (home, actions) => actions.filter((a) => a.client === 'claude').forEach((a) => {
  const entry = join(paths(home).claude, a.name);
  if (a.kind === 'unlink') unlinkSync(entry);
  if (a.kind === 'link') symlinkSync(a.target, entry);
});

export const applyCatalog = ({ manifest, home, backupDir }) => {
  const actions = planCatalog({ manifest, home });
  const changes = actions.filter((a) => a.kind !== 'blocked');
  if (!changes.length) return { actions, backupDir: null };
  const { config } = paths(home);
  mkdirSync(backupDir, { recursive: true });
  const original = existsSync(config) ? readFileSync(config, 'utf8') : null;
  if (original !== null) writeFileSync(join(backupDir, 'codex-config.toml'), original);
  const record = { schema: 'skill-catalog-apply-v1', home, created: new Date().toISOString(), actions, configExisted: original !== null };
  writeFileSync(join(backupDir, 'record.json'), `${JSON.stringify(record, null, 2)}\n`);
  const { after } = writeCodex(home, changes);
  writeClaude(home, changes);
  const done = { ...record, configAfter: sha(after) };
  writeFileSync(join(backupDir, 'record.json'), `${JSON.stringify(done, null, 2)}\n`);
  return { ...done, backupDir };
};

const restoreProblems = (home, record) => {
  const { config, claude } = paths(home);
  const current = existsSync(config) ? readFileSync(config, 'utf8') : '';
  const configChanged = record.actions.some((a) => a.client === 'codex' && a.kind !== 'blocked') && sha(current) !== record.configAfter;
  const linkProblems = record.actions.filter((a) => a.client === 'claude').flatMap((a) => {
    const entry = join(claude, a.name);
    if (a.kind === 'unlink' && lexists(entry)) return [`${entry} exists again; restore it by hand`];
    if (a.kind === 'link' && !(lexists(entry) && lstatSync(entry).isSymbolicLink() && readlinkSync(entry) === a.target)) return [`${entry} changed since the apply`];
    return [];
  });
  return [...(configChanged ? [`${config} changed since the apply; compare it with the backup by hand`] : []), ...linkProblems];
};

export const restoreCatalog = ({ home, backupDir }) => {
  const record = JSON.parse(readFileSync(join(backupDir, 'record.json'), 'utf8'));
  const problems = restoreProblems(home, record);
  if (problems.length) return { problems };
  const { config, claude } = paths(home);
  if (record.actions.some((a) => a.client === 'codex' && a.kind !== 'blocked')) {
    if (record.configExisted) writeFileSync(config, readFileSync(join(backupDir, 'codex-config.toml')));
    else unlinkSync(config);
  }
  record.actions.filter((a) => a.client === 'claude').forEach((a) => {
    if (a.kind === 'unlink') symlinkSync(a.target, join(claude, a.name));
    if (a.kind === 'link') unlinkSync(join(claude, a.name));
  });
  return { problems: [] };
};

const arg = (argv, f) => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const DEFAULT_MANIFEST = join(dirname(fileURLToPath(import.meta.url)), '../../docs/agents/skill-catalog.json');
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');
const show = (actions) => actions.map((a) => `${a.client}:${a.kind}:${a.name}${a.why ? ` (${a.why})` : ''}`).join('\n');

const loadManifest = (argv) => {
  const manifest = JSON.parse(readFileSync(resolve(arg(argv, '--manifest') ?? DEFAULT_MANIFEST), 'utf8'));
  const problems = validateManifest(manifest);
  if (problems.length) throw new Error(problems.join('; '));
  return manifest;
};

export const main = (argv) => {
  const home = resolve(arg(argv, '--home') ?? process.env.HOME);
  if (argv.includes('--restore')) {
    const { problems } = restoreCatalog({ home, backupDir: resolve(arg(argv, '--restore')) });
    if (problems.length) console.error(problems.join('\n'));
    return problems.length ? 1 : 0;
  }
  if (!argv.includes('--plan') && !argv.includes('--apply')) { console.error('usage: skill-catalog-apply.mjs --plan|--apply [--backup-dir DIR]|--restore DIR [--home DIR] [--manifest FILE]'); return 2; }
  let manifest;
  try { manifest = loadManifest(argv); } catch (e) { console.error(`invalid manifest: ${e.message}`); return 2; }
  const backupDir = resolve(arg(argv, '--backup-dir') ?? join(home, 'Archive/skill-catalog', stamp()));
  const result = argv.includes('--apply') ? applyCatalog({ manifest, home, backupDir }) : { actions: planCatalog({ manifest, home }), backupDir: null };
  console.log(show(result.actions) || 'nothing to change');
  if (result.backupDir) console.log(`backup: ${result.backupDir}\nundo: node ${fileURLToPath(import.meta.url)} --restore ${result.backupDir}`);
  return result.actions.some((a) => a.kind === 'blocked') ? 1 : 0;
};

const invokedDirectly = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (invokedDirectly()) process.exitCode = main(process.argv.slice(2));
