// Repository-content checks: they read files the portable bundle does not ship, so they live outside tests/trust-loop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const RETIRED = ['codebase-analysis', 'daily-activity-summary', 'quiz-me'];

test('retired first-party skills are absent from skills/, the catalog and the gitignore allowlist', () => {
  const catalog = JSON.parse(readFileSync(join(ROOT, 'docs/agents/skill-catalog.json'), 'utf8'));
  const gitignore = readFileSync(join(ROOT, '.gitignore'), 'utf8');
  for (const name of RETIRED) {
    assert.equal(existsSync(join(ROOT, 'skills', name)), false, `${name} still exists`);
    assert.equal(Object.hasOwn(catalog.skills, name), false, `${name} is still in the catalog`);
    assert.doesNotMatch(gitignore, new RegExp(`!/skills/${name}/`));
  }
});
