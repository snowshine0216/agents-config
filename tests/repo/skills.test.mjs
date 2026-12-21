// Repository-content checks: they read files the portable bundle does not ship, so they live outside tests/trust-loop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

// codebase-analysis is first-party and stays in the automatic list, so its description is kept to the trigger.
test('the visible first-party codebase-analysis description is at most 200 characters', () => {
  const text = readFileSync(join(ROOT, 'skills/codebase-analysis/SKILL.md'), 'utf8');
  const description = /^description:\s*(.*)$/m.exec(text)?.[1] ?? '';
  assert.ok(description.length > 0 && description.length <= 200, `description is ${description.length} characters`);
});
