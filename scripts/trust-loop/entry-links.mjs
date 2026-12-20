// Link-mode installer for client entry points: one canonical ~/.agents/AGENTS.md, exact approved leaf links,
// a Claude import, or a generated entry (canonical + client notes). Never writes through a link.
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { digest } from './evidence.mjs';

export const CLAUDE_IMPORT = '@~/.agents/AGENTS.md';
const START = '<!-- operating-contract:start -->', END = '<!-- operating-contract:end -->';
const GEN = /^<!-- trust-loop:generated source-sha256=(\w+) notes-sha256=(\w+) body-sha256=(\w+) -->\n/;
const NOTES_MARK = '<!-- trust-loop:client-notes -->';
const MANAGED = [/<!-- operating-contract:start -->[\s\S]*?<!-- operating-contract:end -->/g, /<!-- matt-model-routing:start -->[\s\S]*?<!-- matt-model-routing:end -->/g];
const CHANGING = ['create-link', 'replace-with-link', 'generate', 'refresh', 'update-import', 'remove-link'];

const lst = (p) => { try { return lstatSync(p); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const read = (p) => readFileSync(p, 'utf8');
const lines = (text) => text.split('\n').map((l) => l.trim()).filter(Boolean);
const redirected = (base, rel) => rel.split('/').slice(0, -1).some((_, i, parts) => lst(join(base, ...parts.slice(0, i + 1)))?.isSymbolicLink());
export const identity = (p) => {
  const st = lst(p);
  if (!st) return { type: 'absent' };
  if (st.isSymbolicLink()) return { type: 'link', text: readlinkSync(p) };
  return st.isFile() ? { type: 'file', sha256: digest(readFileSync(p)), mode: st.mode & 0o777 } : { type: 'other' };
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const checkSource = (homeDir) => {
  const source = join(homeDir, '.agents/AGENTS.md');
  if (redirected(homeDir, '.agents/AGENTS.md') || !lst(source)?.isFile()) throw Error(`${source} must be a regular file, not a link`);
  const text = read(source);
  if (lines(text).includes(CLAUDE_IMPORT)) throw Error('canonical AGENTS.md imports itself');
  if (/OPERATING-CONTRACT\.md/.test(text)) throw Error('canonical AGENTS.md still depends on OPERATING-CONTRACT.md; merge the contract first');
  return { source, text };
};

const generated = (canon, notes) => {
  const body = `${canon.trimEnd()}\n\n${NOTES_MARK}\n${notes.trimEnd()}\n`;
  return `<!-- trust-loop:generated source-sha256=${digest(canon)} notes-sha256=${digest(notes)} body-sha256=${digest(body)} -->\n${body}`;
};

// A reviewed line classification may stand in for exact-text matching, only for the exact bytes it reviewed.
// A row may name a reference file (`in`) that must sit beside the canonical source.
const ownerText = (src, rel) => {
  if (!rel) return src.text;
  if (!src.text.includes(rel)) return '';
  const dir = dirname(src.source), file = resolve(dir, rel);
  if (!lst(file)?.isFile()) return '';
  try { return realpathSync(file).startsWith(`${realpathSync(dir)}/`) ? read(file) : ''; } catch { return ''; }
};

const classificationProblem = (table, current, src) => {
  if (!table) return 'unique lines need a verified destination (canonical or client notes)';
  if (table.sourceSha256 !== digest(current)) return 'line classification is stale: the entry changed after review';
  const unmet = (table.lines ?? []).filter((r) => r.to === 'canonical' && !(r.marker && ownerText(src, r.in).includes(r.marker)));
  return unmet.length ? `classified rules missing from canonical: ${unmet.map((r) => r.marker ?? r.lines).join(', ')}` : null;
};

const planLinkEntry = (spec, src, table = null) => {
  const st = lst(spec.path), linkText = relative(dirname(spec.path), src.source);
  const notes = spec.notes && existsSync(spec.notes) ? read(spec.notes) : null;
  const base = { client: spec.client, path: spec.path, linkText };
  if (redirected(spec.base, spec.rel)) return { ...base, action: 'blocked', reason: 'a parent directory is a link' };
  if (st?.isSymbolicLink()) {
    const raw = readlinkSync(spec.path);
    const resolves = (() => { try { return realpathSync(spec.path) === realpathSync(src.source); } catch { return false; } })();
    return raw === linkText && resolves && !notes ? { ...base, action: 'ok' } : { ...base, action: 'blocked', reason: `unexpected, chained, looping or dangling link ${raw}` };
  }
  if (st && !st.isFile()) return { ...base, action: 'blocked', reason: 'entry is not a regular file or link' };
  const current = st ? read(spec.path) : null;
  const gen = current && GEN.exec(current);
  if (gen) {
    if (digest(current.slice(gen[0].length)) !== gen[3]) return { ...base, action: 'blocked', reason: 'generated entry was edited locally; local edits preserved' };
    if (notes === null) return { ...base, action: 'blocked', reason: 'generated entry lost its client notes source' };
    const next = generated(src.text, notes);
    return next === current ? { ...base, action: 'ok' } : { ...base, action: 'refresh', next, mode: st.mode & 0o777 };
  }
  const known = new Set([...lines(src.text), ...lines(notes ?? '')]);
  const uniqueLines = current ? lines(MANAGED.reduce((t, re) => t.replace(re, ''), current)).filter((l) => !known.has(l)) : [];
  const problem = uniqueLines.length ? classificationProblem(table, current, src) : null;
  if (problem) return { ...base, action: 'blocked', reason: problem, uniqueLines };
  const reviewed = uniqueLines.length ? { classifiedBy: table.sourceSha256 } : {};
  if (notes !== null) return { ...base, ...reviewed, action: 'generate', next: generated(src.text, notes), mode: st ? st.mode & 0o777 : 0o600 };
  return { ...base, ...reviewed, action: st ? 'replace-with-link' : 'create-link' };
};

const planImportEntry = (spec) => {
  const st = lst(spec.path), base = { client: spec.client, path: spec.path };
  if (redirected(spec.base, spec.rel) || st?.isSymbolicLink()) return { ...base, action: 'blocked', reason: 'never write through a link' };
  if (st && !st.isFile()) return { ...base, action: 'blocked', reason: 'entry is not a regular file' };
  const current = st ? read(spec.path) : '';
  const block = `${START}\n${CLAUDE_IMPORT}\n${END}`;
  const stripped = current.split('\n').filter((l) => l.trim() !== CLAUDE_IMPORT).join('\n');
  const managed = new RegExp(`${START}[\\s\\S]*?${END}`);
  const next = managed.test(stripped) ? stripped.replace(managed, block) : `${stripped.trimEnd()}${stripped.trim() ? '\n\n' : ''}${block}\n`;
  return next === current ? { ...base, action: 'ok' } : { ...base, action: 'update-import', next, mode: st ? st.mode & 0o777 : 0o600 };
};

const planSkill = (homeDir, name, retire) => {
  const path = join(homeDir, '.claude/skills', name), linkText = `../../.agents/skills/${name}`;
  const st = lst(path), owned = st?.isSymbolicLink() && readlinkSync(path) === linkText;
  const base = { client: `skill:${name}`, path, linkText };
  if (retire) return !st ? { ...base, action: 'ok' } : owned ? { ...base, action: 'remove-link' } : { ...base, action: 'blocked', reason: `${name} is not an owned link; left untouched` };
  if (!lst(join(homeDir, '.agents/skills', name))?.isDirectory()) return { ...base, action: 'blocked', reason: `source skill ${name} missing` };
  return !st ? { ...base, action: 'create-link' } : owned ? { ...base, action: 'ok' } : { ...base, action: 'blocked', reason: `${name} exists and is not owned; left untouched` };
};

const planSkillEntries = (h, skills) => {
  const approved = (skills.approve ?? []).filter((n) => !(skills.retire ?? []).includes(n));
  const retired = skills.retire ?? [];
  if (redirected(h, '.claude/skills/x')) {
    return [...approved, ...retired].map((n) => ({ client: `skill:${n}`, path: join(h, '.claude/skills', n), action: 'blocked', reason: 'a parent directory is a link' }));
  }
  return [...approved.map((n) => planSkill(h, n, false)), ...retired.map((n) => planSkill(h, n, true))];
};

export const planEntries = ({ homeDir, codexHome = null, clients = ['codex', 'claude'], skills = { approve: [], retire: [] }, classifications = {} }) => {
  const h = resolve(homeDir), cx = resolve(codexHome ?? join(h, '.codex'));
  const src = checkSource(h);
  const specs = {
    codex: { client: 'codex', mode: 'link', base: dirname(cx), rel: `${basename(cx)}/AGENTS.md`, path: join(cx, 'AGENTS.md'), notes: join(cx, 'client-notes.md'), override: join(cx, 'AGENTS.override.md') },
    gemini: { client: 'gemini', mode: 'link', base: h, rel: '.gemini/GEMINI.md', path: join(h, '.gemini/GEMINI.md'), notes: join(h, '.gemini/client-notes.md') },
    claude: { client: 'claude', mode: 'import', base: h, rel: '.claude/CLAUDE.md', path: join(h, '.claude/CLAUDE.md') },
  };
  const entries = [
    ...clients.map((c) => (specs[c].mode === 'link' ? planLinkEntry(specs[c], src, classifications[c] ?? null) : planImportEntry(specs[c]))),
    ...planSkillEntries(h, skills),
  ];
  const shadow = clients.includes('codex') && existsSync(specs.codex.override) && read(specs.codex.override).trim();
  const warnings = [
    ...(shadow ? [`codex: ${specs.codex.override} shadows the shared entry; left untouched`] : []),
    ...entries.filter((e) => e.action === 'blocked').map((e) => `${e.client}: ${e.reason}`),
  ];
  return { homeDir: h, source: src.source, sourceSha256: digest(src.text), entries, warnings };
};

const replace = (e, stage) => {
  if (e.action === 'remove-link') return rmSync(e.path);
  mkdirSync(dirname(e.path), { recursive: true });
  if (e.next !== undefined) writeFileSync(stage, e.next, { mode: e.mode, flag: 'wx' }); else symlinkSync(e.linkText, stage);
  return renameSync(stage, e.path);
};

const saveManifest = (dir, manifest) => writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

export const applyEntries = ({ plan, backupDir, afterReplace = () => {} }) => {
  const changes = plan.entries.filter((e) => CHANGING.includes(e.action));
  if (!changes.length) return { changes: [] };
  if (!backupDir || existsSync(backupDir)) throw Error('backupDir must be a new recovery directory');
  mkdirSync(backupDir, { recursive: true });
  const records = changes.map((e, i) => {
    const before = identity(e.path);
    if (before.type === 'file') writeFileSync(join(backupDir, `${i}.bak`), readFileSync(e.path), { mode: before.mode });
    return { client: e.client, path: e.path, before, after: null };
  });
  const manifest = { source: plan.source, sourceSha256: plan.sourceSha256, records };
  saveManifest(backupDir, manifest);
  try {
    changes.forEach((e, i) => {
      const stage = `${e.path}.trust-stage-${process.pid}`;
      if (!same(identity(e.path), records[i].before)) throw Error(`concurrent change at ${e.path}; stopping`);
      replace(e, stage);
      records[i].after = identity(e.path);
      saveManifest(backupDir, manifest);
      afterReplace(e.client);
    });
    if (digest(read(plan.source)) !== plan.sourceSha256) throw Error('canonical source changed during installation');
  } catch (err) { restoreEntries(backupDir); throw err; }
  return { changes: changes.map((e) => `${e.client}:${e.action}`), backupDir };
};

export const restoreEntries = (backupDir) => {
  const { records } = JSON.parse(read(join(backupDir, 'manifest.json')));
  const results = records.map((r, i) => {
    if (!r.after) return `${r.client}: untouched`;
    if (!same(identity(r.path), r.after)) return `${r.client}: changed since install; preserved`;
    const stage = `${r.path}.trust-restore-${process.pid}`;
    if (r.before.type === 'absent') rmSync(r.path);
    else if (r.before.type === 'link') { symlinkSync(r.before.text, stage); renameSync(stage, r.path); }
    else { writeFileSync(stage, readFileSync(join(backupDir, `${i}.bak`)), { mode: r.before.mode, flag: 'wx' }); renameSync(stage, r.path); }
    return `${r.client}: restored`;
  });
  return { restored: results };
};

// --classification codex=PATH[,gemini=PATH]
const readClassifications = (spec) => Object.fromEntries((spec ?? '').split(',').filter(Boolean)
  .map((pair) => pair.split('=')).map(([client, path]) => [client, JSON.parse(read(resolve(path)))]));

const invokedDirectly = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (invokedDirectly()) {
  const arg = (f) => { const i = process.argv.indexOf(f); return i > 0 ? process.argv[i + 1] : null; };
  if (arg('--restore')) { console.log(JSON.stringify(restoreEntries(resolve(arg('--restore'))), null, 2)); process.exit(0); }
  let plan;
  try { plan = planEntries({ homeDir: arg('--home') ?? process.env.HOME, codexHome: arg('--codex-home') ?? process.env.CODEX_HOME ?? null, clients: (arg('--clients') ?? 'codex,claude').split(',').filter(Boolean), classifications: readClassifications(arg('--classification')) }); } catch (e) { console.error(`refused: ${e.message}`); process.exit(2); }
  const out = process.argv.includes('--apply') ? applyEntries({ plan, backupDir: resolve(arg('--backup-dir') ?? '') }) : plan;
  console.log(JSON.stringify(out, (k, v) => (k === 'next' ? `<${String(v).length} bytes>` : v), 2));
}
