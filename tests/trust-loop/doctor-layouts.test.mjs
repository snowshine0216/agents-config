import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { doctorOf, makeGoodFixture, makeNew1BFixture, withFixture } from './fixtures/doctor-fixtures.mjs';

test('1B: doctor passes on the new AGENTS.md-canonical layout', () => withFixture(makeNew1BFixture, (f) => {
  const res = doctorOf(f);
  assert.equal(res.ok, true, JSON.stringify(res.issues));
}));

test('1B: doctor passes on the Tutor-like CLAUDE.md-canonical layout', () => withFixture(makeGoodFixture, (f) => {
  mkdirSync(join(f.repo, '.agents/skills'), { recursive: true });
  symlinkSync('../../.claude/skills/verify-app', join(f.repo, '.agents/skills/verify-app'));
  const res = doctorOf(f);
  assert.equal(res.ok, true, JSON.stringify(res.issues));
}));

const brokenResources = (f) => doctorOf(f).issues.filter((i) => i.code === 'broken-pointer').map((i) => i.resource);

test('1B: doctor flags CLAUDE.md and GEMINI.md imports whose AGENTS.md is missing', () => withFixture(makeNew1BFixture, (f) => {
  rmSync(join(f.repo, 'AGENTS.md'));
  const resources = brokenResources(f);
  assert.ok(resources.some((r) => r.endsWith('CLAUDE.md')));
  assert.ok(resources.some((r) => r.endsWith('GEMINI.md')));
}));

test('1B: doctor flags reciprocal pointers', () => withFixture(makeNew1BFixture, (f) => {
  writeFileSync(join(f.repo, 'AGENTS.md'), 'Read CLAUDE.md\n');
  writeFileSync(join(f.repo, 'GEMINI.md'), '@./CLAUDE.md\n');
  assert.ok(doctorOf(f).issues.some((i) => i.code === 'reciprocal-pointer'));
}));

test('1B: doctor flags a GEMINI.md import of a missing CLAUDE.md', () => withFixture(makeNew1BFixture, (f) => {
  writeFileSync(join(f.repo, 'AGENTS.md'), 'Read CLAUDE.md\n');
  writeFileSync(join(f.repo, 'GEMINI.md'), '@./CLAUDE.md\n');
  rmSync(join(f.repo, 'CLAUDE.md'));
  assert.ok(brokenResources(f).some((r) => r.endsWith('GEMINI.md')));
}));
