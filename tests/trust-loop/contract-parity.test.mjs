// Shared rules live only in AGENTS.md. The retired OPERATING-CONTRACT.md alias must stay gone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const canonical = readFileSync(join(ROOT, 'AGENTS.md'), 'utf8');

test('contract parity: OPERATING-CONTRACT.md is absent and AGENTS.md never points at it', () => {
  assert.equal(existsSync(join(ROOT, 'OPERATING-CONTRACT.md')), false);
  assert.doesNotMatch(canonical, /OPERATING-CONTRACT/);
});
