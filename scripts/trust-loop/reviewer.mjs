// Unified independent reviewer interface & client adapters (G07, G5).
// Enforces fresh context, read-only execution, candidate binding and no silent fallback.
import { validateEvidence } from './evidence.mjs';
import { spawnSync } from 'node:child_process';

export const REVIEWER_ADAPTERS = Object.freeze({
  codex: {
    id: 'codex', bin: 'codex', qualified: true, readOnly: true, freshContext: true,
    buildArgs: (prompt) => ['exec', '--ignore-user-config', '--ephemeral', '-s', 'read-only', prompt],
  },
  claude: {
    id: 'claude', bin: 'claude', qualified: true, readOnly: true, freshContext: true,
    buildArgs: (prompt) => ['-p', '--permission-mode', 'plan', '--permission-prompts', 'none', '--restricted', '--tools', 'Read,Glob,Grep', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--setting-sources', '', '--no-session-persistence', prompt],
  },
  antigravity: {
    id: 'antigravity', bin: 'agy', qualified: false, readOnly: false, freshContext: false,
    reason: 'headless read-only ephemeral review mode not yet qualified for agy',
  },
});

const defaultWhich = (bin) => spawnSync('which', [bin], { encoding: 'utf8' }).status === 0;
const defaultExec = (bin, args) => spawnSync(bin, args, { encoding: 'utf8', timeout: 600_000 });

const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;
const RUN_ID_RE = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(?:(\d{1,6}))?Z$/;

export const parseIsoMs = (value) => {
  if (typeof value !== 'string' || !ISO_RE.test(value)) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
};

export const parseRunMs = (runId) => {
  const m = typeof runId === 'string' ? RUN_ID_RE.exec(runId) : null;
  if (!m) return null;
  const [, y, mo, d, h, mi, s, frac = '0'] = m;
  const ms = Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}.${frac.slice(0, 3).padEnd(3, '0')}Z`);
  return Number.isFinite(ms) ? ms : null;
};

export const validateReceiptTiming = ({ startedAt, completedAt, runId, runStartedAt } = {}) => {
  const start = parseIsoMs(startedAt);
  const end = parseIsoMs(completedAt);
  if (start === null || end === null) return { ok: false, reason: 'invalid receipt timestamp' };
  if (end < start) return { ok: false, reason: 'receipt completedAt predates startedAt' };
  const runMs = runStartedAt !== undefined ? parseIsoMs(runStartedAt) : parseRunMs(runId);
  if (runStartedAt !== undefined && runMs === null) return { ok: false, reason: 'invalid run timestamp' };
  if (runMs !== null && start < runMs) return { ok: false, reason: 'receipt startedAt predates verified run' };
  return { ok: true };
};

export const parseVerdict = (text, options) => {
  const { task, runId, commit, expectedCriteria, evidence, artifactRoot, expectedChecks } = options;
  const reject = (reason, verdict = 'UNPROVEN') => ({ ok: false, verdict, reason });
  const raw = String(text ?? '').replace(/\r\n/g, '\n').trim();
  const m = /^Verdict: (PASS|FAIL|UNPROVEN)\nTask: ([A-Za-z0-9-]+)\nRun: ([^\n]+)\nCommit: ([a-f0-9]{40})\nIndependent: (yes|no)(?:\n|$)/.exec(raw);
  if (!m) return reject('malformed reviewer verdict header');
  const [, verdict, t, r, c, independent] = m;
  if (independent !== 'yes' || t !== task || r !== runId || c !== commit) return reject('candidate binding or independence mismatch');
  if (!Array.isArray(expectedCriteria) || !expectedCriteria.length || expectedCriteria.some(c => !c.id || !Array.isArray(c.evidenceTypes) || !c.evidenceTypes.length || !Array.isArray(c.checkIds) || !c.checkIds.length) || new Set(expectedCriteria.map(c => c.id)).size !== expectedCriteria.length)
    return reject('authoritative unique criteria, evidenceTypes and checkIds required');
  const body = raw.slice(m[0].length).replace(/^\n+/, '').replace(/\n+$/, '');
  const lines = body ? body.split('\n') : [];
  if (lines.length < 3 || lines.some(l => !l.startsWith('|'))) return reject('unexpected content or ambiguous verdict outside criterion table');
  if (lines[0]?.replace(/\s/g,'') !== '|Criterion|Result|Evidence|' || !/^\|[-: ]+\|[-: ]+\|[-: ]+\|$/.test(lines[1] ?? '')) return reject('malformed criterion table');
  if(lines.slice(2).some(l => !/^\|[^|]+\|[^|]+\|[^|]+\|\s*$/.test(l))) return reject('malformed criterion columns');
  const rows = lines.slice(2).map(l => l.split('|').slice(1,-1).map(s => s.trim()));
  const ids = rows.map(r => r[0]);
  if (rows.some(r => r.length !== 3 || !['MET','NOT MET','NOT PROVEN'].includes(r[1])) || new Set(ids).size !== ids.length || rows.length !== expectedCriteria.length || ids.some(id => !expectedCriteria.some(c => c.id === id)))
    return reject('missing, duplicate, unknown or malformed criterion');
  if (rows.some(r => r[1] === 'NOT MET')) return reject('criterion NOT MET', 'FAIL');
  if (rows.some(r => r[1] !== 'MET')) return reject('criterion NOT PROVEN');
  const proof = validateEvidence({ evidence, artifactRoot, task, runId, commit, expectedChecks });
  if (!proof.ok) return reject(proof.problems.join('; '));
  for (const [id,, refsText] of rows) {
    const criterion = expectedCriteria.find(c => c.id === id);
    const refs = refsText.split(',').map(s => s.trim());
    const checks = refs.map(id => proof.checks.find(c => c.id === id));
    if (new Set(refs).size !== refs.length || checks.some(c => !c) || criterion.checkIds.some(id => !refs.includes(id)) || refs.some(id => !criterion.checkIds.includes(id)) || criterion.evidenceTypes.some(type => !checks.some(c => c.type === type)))
      return reject(`criterion ${id}: missing or mismatched typed check evidence`);
  }
  return { ok: verdict === 'PASS', verdict, rows: rows.length };
};

export const runReview = ({
  adapterId, builderId, reviewerId, task, runId, commit, prompt,
  expectedCriteria, evidence, artifactRoot, expectedChecks,
  approvedAdapters = [], which = defaultWhich, exec = defaultExec,
}) => {
  if (!builderId || !reviewerId || builderId === reviewerId) {
    return { status: 'UNPROVEN', reason: 'self-review rejected: builder and reviewer must be distinct' };
  }
  const adapter = REVIEWER_ADAPTERS[adapterId];
  if (!adapter || !approvedAdapters.includes(adapterId)) {
    return { status: 'UNPROVEN', reason: `reviewer adapter "${adapterId}" is not approved (no silent fallback)` };
  }
  if (!adapter.qualified || !adapter.readOnly || !adapter.freshContext) {
    return { status: 'UNPROVEN', reason: adapter.reason ?? `adapter "${adapterId}" is not qualified for read-only fresh review` };
  }
  if (!which(adapter.bin)) {
    return { status: 'UNPROVEN', reason: `reviewer CLI "${adapter.bin}" is unavailable (no silent fallback)` };
  }
  const res = exec(adapter.bin, adapter.buildArgs(prompt));
  if (res.status !== 0) return { status: 'UNPROVEN', reason: `reviewer exited ${res.status}` };
  const parsed = parseVerdict(res.stdout, { task, runId, commit, expectedCriteria, evidence, artifactRoot, expectedChecks });
  return { status: parsed.verdict, adapter: adapterId, stdout: String(res.stdout), ...parsed };
};
