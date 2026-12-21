import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { doctorOf, makeNew1BFixture, put, withFixture, withOutside } from './fixtures/doctor-fixtures.mjs';

const codes = (f) => doctorOf(f).issues.map((i) => i.code);
const FEATURES = '.agents/skills/verify-app/features';

test('1B: doctor flags a symlinked skill parent directory', () => withOutside(makeNew1BFixture, (f, outside) => {
  rmSync(join(f.repo, '.claude/skills'), { recursive: true, force: true });
  symlinkSync(outside, join(f.repo, '.claude/skills'));
  assert.ok(codes(f).includes('unsafe-skill-link'));
}));

test('1B: doctor flags a skill symlink escaping the repo and a dangling one', () => withOutside(makeNew1BFixture, (f, outside) => {
  writeFileSync(join(outside, 'SKILL.md'), '# external\n');
  rmSync(join(f.repo, '.claude/skills/verify-app'));
  symlinkSync(outside, join(f.repo, '.claude/skills/verify-app'));
  assert.ok(codes(f).includes('unsafe-skill-link'));
  rmSync(join(f.repo, '.claude/skills/verify-app'));
  symlinkSync('../../missing-skill', join(f.repo, '.claude/skills/verify-app'));
  assert.ok(codes(f).includes('broken-skill-link'));
}));

test('1B: doctor refuses a features/README.md symlink that escapes the repository', () => withOutside(makeNew1BFixture, (f, outside) => {
  writeFileSync(join(outside, 'README.md'), '- [Secret](secret.md)\n');
  rmSync(join(f.repo, FEATURES, 'README.md'));
  symlinkSync(join(outside, 'README.md'), join(f.repo, FEATURES, 'README.md'));
  const unsafe = doctorOf(f).issues.filter((i) => i.code === 'unsafe-skill-link');
  assert.ok(unsafe.some((i) => i.resource.endsWith('features/README.md')), JSON.stringify(unsafe));
}));

test('1B: doctor refuses a SKILL.md symlink that escapes the repository', () => withOutside(makeNew1BFixture, (f, outside) => {
  writeFileSync(join(outside, 'SKILL.md'), '# external\n');
  rmSync(join(f.repo, '.agents/skills/verify-app/SKILL.md'));
  symlinkSync(join(outside, 'SKILL.md'), join(f.repo, '.agents/skills/verify-app/SKILL.md'));
  assert.ok(doctorOf(f).issues.some((i) => i.code === 'unsafe-skill-link' && i.resource.endsWith('SKILL.md')));
}));

test('1B: doctor refuses a recipe link that climbs out of the repository with ../', () => withOutside(makeNew1BFixture, (f, outside) => {
  writeFileSync(join(outside, 'recipe.md'), '# outside\n');
  const link = relative(join(f.repo, FEATURES), join(outside, 'recipe.md'));
  assert.match(link, /^\.\.\/\.\.\//);
  put(f.repo, { [`${FEATURES}/README.md`]: `- [Home](home.md)\n- [Out](${link})\n` });
  const unsafe = doctorOf(f).issues.filter((i) => i.code === 'unsafe-recipe-link');
  assert.ok(unsafe.length > 0 && unsafe.every((i) => i.resource.startsWith(outside)), JSON.stringify(unsafe));
}));

test('1B: doctor reports malformed URL encoding in a recipe link as a diagnostic', () => withFixture(makeNew1BFixture, (f) => {
  put(f.repo, { [`${FEATURES}/README.md`]: '- [Home](home.md)\n- [Bad](%E0%A4%A.md)\n' });
  const res = doctorOf(f);
  assert.ok(res.issues.some((i) => i.code === 'malformed-recipe-link'), JSON.stringify(res.issues));
}));

test('1B: doctor still accepts in-repo recipe links with ../', () => withFixture(makeNew1BFixture, (f) => {
  mkdirSync(join(f.repo, 'docs'), { recursive: true });
  put(f.repo, { 'docs/shared.md': '# shared\n', [`${FEATURES}/README.md`]: '- [Home](home.md)\n- [Shared](../../../../docs/shared.md)\n' });
  assert.equal(doctorOf(f).ok, true);
}));
