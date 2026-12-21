// Every Codex-entry rule classified as canonical must have a surviving owner in AGENTS.md before Codex links to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const TABLES = readdirSync(join(ROOT, 'docs/agents')).filter((f) => f.endsWith('-line-classification.json'))
  .map((f) => ({ f, ...JSON.parse(readFileSync(join(ROOT, 'docs/agents', f), 'utf8')) }));
const table = { destinations: ['canonical', 'client-local', 'drop'], lines: TABLES.flatMap((t) => t.lines.map((r) => ({ ...r, lines: `${t.f}:${r.lines}` }))) };
const canonical = readFileSync(join(ROOT, 'AGENTS.md'), 'utf8');

test('fold: there are Codex and Claude classifications', () => {
  assert.deepEqual(TABLES.map((t) => t.f).sort(), ['claude-line-classification.json', 'codex-line-classification.json']);
});

test('codex fold: every classified line has a known destination and canonical rows name a marker', () => {
  for (const row of table.lines) {
    assert.ok(table.destinations.includes(row.to), `${row.lines}: unknown destination ${row.to}`);
    if (row.to === 'canonical') assert.ok(row.marker, `${row.lines}: canonical row needs a marker`);
  }
});

const owner = (r) => (r.in ? readFileSync(join(ROOT, r.in), 'utf8') : canonical);

test('codex fold: each canonical rule survives in AGENTS.md or a reference file AGENTS.md tells agents to read', () => {
  const missing = table.lines.filter((r) => r.to === 'canonical' && !owner(r).includes(r.marker)).map((r) => `${r.lines} ${r.rule}`);
  assert.deepEqual(missing, []);
  for (const r of table.lines.filter((x) => x.in)) assert.ok(canonical.includes(`~/.agents/${r.in}`), `AGENTS.md never references ${r.in}`);
});

test('codex fold: dropped rules stay dropped (no stale qa skill, no Matt route)', () => {
  assert.doesNotMatch(canonical, /`qa` skill|Matt route/);
});
