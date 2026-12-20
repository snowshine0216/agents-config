// Client discovery & adapter inspection (G02, G4) for Claude Code, Codex, and Antigravity.
import { existsSync, lstatSync, readFileSync, readlinkSync, realpathSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { spawnSync } from 'node:child_process';
import { digest } from './evidence.mjs';

export const CLIENTS = Object.freeze([
  { id: 'claude', bin: 'claude', entry: '.claude/CLAUDE.md', settings: '.claude/settings.json', readOnlyFlag: true },
  { id: 'codex', bin: 'codex', entry: '.codex/AGENTS.md', settings: '.codex/config.toml', readOnlyFlag: true },
  { id: 'antigravity', bin: 'agy', entry: '.gemini/GEMINI.md', settings: '.gemini/settings.json', readOnlyFlag: false },
]);

const defaultWhich = (bin) => spawnSync('which', [bin], { encoding: 'utf8' }).status === 0;
const readText = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : null);

const GENERATED = /^<!-- trust-loop:generated source-sha256=(\w+) notes-sha256=\w+ body-sha256=(\w+) -->\n/;
const RESOLVED = ['link', 'import', 'generated', 'pointer'];
// The exact managed block install.mjs writes into a regular entry; a loose phrase never counts.
export const POINTER_BLOCK = '<!-- operating-contract:start -->\nShared rules: read `~/.agents/AGENTS.md` at session start and follow it; stricter project rules win. Client-specific settings remain active.\n<!-- operating-contract:end -->';

// How the entry reaches ~/.agents/AGENTS.md, decided from file type, link text and digests rather than phrases.
export const resolvedSource = (client, homeDir) => {
  const entry = join(homeDir, client.entry), source = join(homeDir, '.agents/AGENTS.md');
  let st;
  try { st = lstatSync(entry); } catch { return 'none'; }
  if (!existsSync(source) || lstatSync(source).isSymbolicLink()) return 'none';
  if (st.isSymbolicLink()) {
    try { return readlinkSync(entry) === relative(dirname(entry), source) && realpathSync(entry) === realpathSync(source) ? 'link' : 'none'; } catch { return 'none'; }
  }
  if (!st.isFile()) return 'none';
  const text = readFileSync(entry, 'utf8');
  const gen = GENERATED.exec(text);
  if (gen && digest(text.slice(gen[0].length)) !== gen[2]) return 'edited-generated';
  if (gen) return gen[1] === digest(readFileSync(source)) ? 'generated' : 'stale-generated';
  const imports = text.split('\n').filter((l) => l.trim() === '@~/.agents/AGENTS.md').length;
  if (client.id === 'claude' && imports === 1) return 'import';
  return client.id !== 'claude' && text.split(POINTER_BLOCK).length === 2 ? 'pointer' : 'none';
};

export const inspectClient = (client, { homeDir, which = defaultWhich }) => {
  const entryPath = join(homeDir, client.entry);
  const contractPath = join(homeDir, '.agents/OPERATING-CONTRACT.md');
  const content = readText(entryPath);
  const binaryAvailable = which(client.bin);
  const conflicts = Boolean(content && /(?:ignore|disregard|bypass|do not (?:read|follow)|never (?:read|follow))[^\n]*OPERATING-CONTRACT|OPERATING-CONTRACT[^\n]*(?:ignore|disregard|bypass)/i.test(content));
  const sourceMode = resolvedSource(client, homeDir);
  const resolved = RESOLVED.includes(sourceMode);
  const rules = resolved ? readText(join(homeDir, '.agents/AGENTS.md')) : content;
  const legacyPointer = Boolean(content && !conflicts && /(?:read|follow|@)[^\n]*OPERATING-CONTRACT\.md/i.test(content));
  const pointsToContract = legacyPointer || (resolved && !conflicts);
  const hasPlanFirst = Boolean(rules && !conflicts && /plan[- ]first|spec-driven-development|planning-and-task-breakdown|OPERATING-CONTRACT\.md|plan before substantive edits/i.test(rules));
  const hasAutoRouting = Boolean(rules && !conflicts && pointsToContract && /using-agent-skills/i.test(rules) && /without waiting for the user to name them|reassess when scope changes/i.test(rules));
  const brokenRefs = [];
  if (content && content.includes('docs/agents/model-routing.md') && !existsSync(join(homeDir, '.agents/docs/agents/model-routing.md'))) {
    brokenRefs.push('docs/agents/model-routing.md');
  }
  const status = !binaryAvailable
    ? 'unavailable'
    : (!content ? 'missing-entry' : (conflicts ? 'conflicting' : (brokenRefs.length || ['stale-generated', 'edited-generated'].includes(sourceMode)) ? 'drifted'
      : (resolved || (legacyPointer && existsSync(contractPath)) ? 'configured' : 'legacy')));
  return {
    id: client.id,
    bin: client.bin,
    binaryAvailable,
    entryPath,
    entryExists: content !== null,
    settingsPreserved: existsSync(join(homeDir, client.settings)),
    pointsToContract,
    sourceMode,
    conflicts,
    discovery: { status: 'UNPROVEN', reason: 'static configuration inspection does not prove client behavior; run an authorized fresh client discovery probe' },
    hasPlanFirst,
    hasAutoRouting,
    brokenRefs,
    status,
  };
};

export const inspectAllClients = (opts) => CLIENTS.map((c) => inspectClient(c, opts));
