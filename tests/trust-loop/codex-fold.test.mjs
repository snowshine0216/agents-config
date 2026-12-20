// Every Codex-entry rule classified as canonical must have a surviving owner in AGENTS.md before Codex links to it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const table = JSON.parse(readFileSync(join(ROOT, 'docs/agents/codex-line-classification.json'), 'utf8'));
const canonical = readFileSync(join(ROOT, 'AGENTS.md'), 'utf8');

test('codex fold: every classified line has a known destination and canonical rows name a marker', () => {
  for (const row of table.lines) {
    assert.ok(table.destinations.includes(row.to), `${row.lines}: unknown destination ${row.to}`);
    if (row.to === 'canonical') assert.ok(row.marker, `${row.lines}: canonical row needs a marker`);
  }
});

test('codex fold: each canonical rule survives in AGENTS.md', () => {
  const missing = table.lines.filter((r) => r.to === 'canonical' && !canonical.includes(r.marker)).map((r) => `${r.lines} ${r.rule}`);
  assert.deepEqual(missing, []);
});

test('codex fold: dropped rules stay dropped (no stale qa skill, no Matt route)', () => {
  assert.doesNotMatch(canonical, /`qa` skill|Matt route/);
});
