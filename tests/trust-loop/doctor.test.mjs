import test from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { doctorOf, makeGoodFixture, withFixture } from './fixtures/doctor-fixtures.mjs';

test('G03: doctor passes on a clean fixture', () => withFixture(makeGoodFixture, (f) => {
  const clean = doctorOf(f);
  assert.equal(clean.ok, true, JSON.stringify(clean.issues));
}));

test('G03: doctor diagnoses broken pointer, command, hook and recipe precisely', () => withFixture(makeGoodFixture, (f) => {
  rmSync(join(f.repo, 'CLAUDE.md'));
  writeFileSync(join(f.repo, 'package.json'), JSON.stringify({ scripts: { test: 'echo ok' } }));
  chmodSync(join(f.repo, '.githooks/pre-push'), 0o644);
  rmSync(join(f.repo, '.claude/skills/verify-app/features/home.md'));
  const broken = doctorOf(f);
  assert.equal(broken.ok, false);
  const codes = new Set(broken.issues.map((i) => i.code));
  ['broken-pointer', 'missing-command', 'non-executable-hook', 'missing-recipe'].forEach((code) => assert.ok(codes.has(code), code));
  broken.issues.forEach((item) => assert.ok(item.resource && item.problem && item.remedy));
}));

const flagsPointer = (f, text) => {
  writeFileSync(join(f.repo, 'AGENTS.md'), text);
  return doctorOf(f).issues.some((i) => i.code === 'broken-pointer');
};

test('G03: doctor ignores non-local CLAUDE.md paths such as ~/.claude/CLAUDE.md', () => withFixture(makeGoodFixture, (f) => {
  rmSync(join(f.repo, 'CLAUDE.md'));
  ['~/.claude/CLAUDE.md', 'docs/CLAUDE.md', '../CLAUDE.md'].forEach((ref) => assert.equal(flagsPointer(f, `Global settings live in \`${ref}\`.\n`), false, ref));
}));

test('G03: doctor flags repo-local CLAUDE.md pointers when the file is missing', () => withFixture(makeGoodFixture, (f) => {
  rmSync(join(f.repo, 'CLAUDE.md'));
  ['CLAUDE.md', './CLAUDE.md'].forEach((ref) => assert.equal(flagsPointer(f, `Read ${ref}\n`), true, ref));
}));
