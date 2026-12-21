// The always-loaded canonical AGENTS.md stays within budget; every prior rule survives in the core or a referenced file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const inv = JSON.parse(readFileSync(join(ROOT, 'docs/agents/rule-inventory.json'), 'utf8'));
const core = readFileSync(join(ROOT, inv.core), 'utf8');

test('budget: the always-loaded AGENTS.md is within the byte budget', () => {
  assert.ok(statSync(join(ROOT, inv.core)).size <= inv.budgetBytes, `${inv.core} is ${statSync(join(ROOT, inv.core)).size} bytes > ${inv.budgetBytes}`);
});

test('budget: each reference file exists and the core says when to read it', () => {
  for (const ref of inv.references) {
    assert.ok(existsSync(join(ROOT, ref)), `${ref} missing`);
    assert.match(core, new RegExp(`~/\\.agents/${ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\`[^\\n]*[Rr]ead`), `core never says when to read ${ref}`);
  }
});

test('budget: every inventoried rule survives in its declared home', () => {
  const missing = inv.rules.filter((r) => ![inv.core, ...inv.references].includes(r.home) || !readFileSync(join(ROOT, r.home), 'utf8').includes(r.marker));
  assert.deepEqual(missing.map((r) => `${r.id} -> ${r.home}`), []);
});

