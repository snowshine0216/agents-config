// Client discovery & adapter inspection (G02, G4) for Claude Code, Codex, and Antigravity.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

export const CLIENTS = Object.freeze([
  { id: 'claude', bin: 'claude', entry: '.claude/CLAUDE.md', settings: '.claude/settings.json', readOnlyFlag: true },
  { id: 'codex', bin: 'codex', entry: '.codex/AGENTS.md', settings: '.codex/config.toml', readOnlyFlag: true },
  { id: 'antigravity', bin: 'agy', entry: '.gemini/GEMINI.md', settings: '.gemini/settings.json', readOnlyFlag: false },
]);

const defaultWhich = (bin) => spawnSync('which', [bin], { encoding: 'utf8' }).status === 0;
const readText = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : null);

export const inspectClient = (client, { homeDir, which = defaultWhich }) => {
  const entryPath = join(homeDir, client.entry);
  const contractPath = join(homeDir, '.agents/OPERATING-CONTRACT.md');
  const content = readText(entryPath);
  const binaryAvailable = which(client.bin);
  const conflicts = Boolean(content && /(?:ignore|disregard|bypass|do not (?:read|follow)|never (?:read|follow))[^\n]*OPERATING-CONTRACT|OPERATING-CONTRACT[^\n]*(?:ignore|disregard|bypass)/i.test(content));
  const pointsToContract = Boolean(content && !conflicts && /(?:read|follow|@)[^\n]*OPERATING-CONTRACT\.md/i.test(content));
  const hasPlanFirst = Boolean(content && !conflicts && /plan[- ]first|spec-driven-development|planning-and-task-breakdown|OPERATING-CONTRACT\.md/i.test(content));
  const hasAutoRouting = Boolean(content && !conflicts && pointsToContract && /using-agent-skills/i.test(content) && /without waiting for the user to name them|reassess when scope changes/i.test(content));
  const brokenRefs = [];
  if (content && content.includes('docs/agents/model-routing.md') && !existsSync(join(homeDir, '.agents/docs/agents/model-routing.md'))) {
    brokenRefs.push('docs/agents/model-routing.md');
  }
  const status = !binaryAvailable
    ? 'unavailable'
    : (!content ? 'missing-entry' : (conflicts ? 'conflicting' : brokenRefs.length ? 'drifted' : (pointsToContract && existsSync(contractPath) ? 'configured' : 'legacy')));
  return {
    id: client.id,
    bin: client.bin,
    binaryAvailable,
    entryPath,
    entryExists: content !== null,
    settingsPreserved: existsSync(join(homeDir, client.settings)),
    pointsToContract,
    conflicts,
    discovery: { status: 'UNPROVEN', reason: 'static configuration inspection does not prove client behavior; run an authorized fresh client discovery probe' },
    hasPlanFirst,
    hasAutoRouting,
    brokenRefs,
    status,
  };
};

export const inspectAllClients = (opts) => CLIENTS.map((c) => inspectClient(c, opts));
