// While OPERATING-CONTRACT.md still has readers, its rules must equal sections 1-5 of the canonical AGENTS.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const sharedSections = (text) => {
  const start = text.indexOf('## 1. Before changing behavior');
  const end = text.indexOf('\n## 6.', start);
  return start < 0 ? null : text.slice(start, end < 0 ? undefined : end).trim();
};
const contract = join(ROOT, 'OPERATING-CONTRACT.md');

test('contract parity: OPERATING-CONTRACT.md sections 1-5 equal the canonical AGENTS.md while the contract exists', { skip: !existsSync(contract) && 'contract retired' }, () => {
  const canonical = sharedSections(readFileSync(join(ROOT, 'AGENTS.md'), 'utf8'));
  assert.ok(canonical, 'canonical AGENTS.md lost its numbered rule sections');
  assert.equal(sharedSections(readFileSync(contract, 'utf8')), canonical);
});

test('contract parity: canonical AGENTS.md never points back to the contract', () => {
  assert.doesNotMatch(readFileSync(join(ROOT, 'AGENTS.md'), 'utf8'), /OPERATING-CONTRACT/);
});
