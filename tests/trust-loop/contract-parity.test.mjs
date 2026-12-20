// OPERATING-CONTRACT.md is either an exact copy of the canonical AGENTS.md (before cutover, while Claude imports it)
// or a one-way alias that sends remaining readers to AGENTS.md (after cutover). Never a divergent rule set.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const contract = join(ROOT, 'OPERATING-CONTRACT.md');
const canonical = readFileSync(join(ROOT, 'AGENTS.md'), 'utf8');

export const contractState = (text, canon) => {
  if (text === canon) return 'copy';
  const alias = text.length < 600 && text.includes('~/.agents/AGENTS.md') && !/^## \d/m.test(text) && !text.includes('@~/.agents/OPERATING-CONTRACT.md');
  return alias ? 'alias' : 'divergent';
};

test('contract parity: OPERATING-CONTRACT.md is an exact copy or a one-way alias, never a divergent rule set', { skip: !existsSync(contract) && 'contract retired' }, () => {
  assert.notEqual(contractState(readFileSync(contract, 'utf8'), canonical), 'divergent');
});

test('contract parity: the state check rejects drift and accepts only the two transition forms', () => {
  assert.equal(contractState(canonical, canonical), 'copy');
  assert.equal(contractState(`${canonical}extra rule\n`, canonical), 'divergent');
  assert.equal(contractState('# Moved\nRead `~/.agents/AGENTS.md`; this file is a transition alias.\n', canonical), 'alias');
  assert.equal(contractState('# Moved\nRead `~/.agents/AGENTS.md`.\n## 1. Before changing behavior\n', canonical), 'divergent');
});

test('contract parity: canonical AGENTS.md never points back to the contract', () => {
  assert.doesNotMatch(canonical, /OPERATING-CONTRACT/);
});
