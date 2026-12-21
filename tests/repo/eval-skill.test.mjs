// Repository-content checks: they read files the portable bundle does not ship, so they live outside tests/trust-loop.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const SKILL = join(ROOT, 'skills/eval/SKILL.md');
const YAML = join(ROOT, 'skills/eval/agents/openai.yaml');

test('the short eval entry point exists and names the pinned upstream revision', () => {
  assert.equal(existsSync(SKILL), true);
  const text = readFileSync(SKILL, 'utf8');
  assert.match(text, /^---\nname: eval\n/m);
  assert.match(text, /80d5f7b0127c7572ed9e9339937adbfd7240ffeb/);
  assert.match(text, /\brun\b/);
  assert.match(text, /\bplan\b/);
  assert.match(text, /\bimplement\b/);
  assert.match(text, /evals-start/);
  assert.match(text, /node ~\/\.agents\/scripts\/eval\/suite\.mjs/);
  assert.doesNotMatch(text, /evals-start is the entry point[\s\S]*Has traces, wants to find failure modes/);
});

test('eval stays explicit-only so the catalog budget does not absorb a new automatic skill', () => {
  const text = readFileSync(SKILL, 'utf8');
  assert.match(text, /^disable-model-invocation:\s*true\s*$/m);
  assert.equal(existsSync(YAML), true);
  assert.match(readFileSync(YAML, 'utf8'), /allow_implicit_invocation:\s*false/);
  const catalog = JSON.parse(readFileSync(join(ROOT, 'docs/agents/skill-catalog.json'), 'utf8'));
  assert.equal(catalog.skills.eval.codex, 'hidden');
  assert.equal(catalog.skills.eval.claude, 'hidden');
});
