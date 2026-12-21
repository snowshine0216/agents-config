import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { doctorOf, makeGoodFixture, makeNew1BFixture, put, withFixture, withOutside } from './fixtures/doctor-fixtures.mjs';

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

const redirect = (f, linkRel) => {
  put(f.repo, { 'other/SKILL.md': '# other\n', 'other/features/README.md': '- [Home](home.md)\n', 'other/features/home.md': '# Other home\n' });
  rmSync(join(f.repo, linkRel));
  symlinkSync('../../other', join(f.repo, linkRel));
};
const wrong = (f) => doctorOf(f).issues.filter((i) => i.code === 'wrong-skill-link');

test('1B: a .claude skill link redirected to another in-repo directory is not its canonical counterpart', () => withFixture(makeNew1BFixture, (f) => {
  redirect(f, '.claude/skills/verify-app');
  assert.equal(wrong(f).length, 1, JSON.stringify(doctorOf(f).issues));
}));

test('1B: an .agents skill link redirected away from the real .claude skill is flagged (Tutor direction)', () => withFixture(makeGoodFixture, (f) => {
  mkdirSync(join(f.repo, '.agents/skills'), { recursive: true });
  symlinkSync('../../.claude/skills/verify-app', join(f.repo, '.agents/skills/verify-app'));
  assert.equal(wrong(f).length, 0, 'the canonical Tutor direction is accepted');
  redirect(f, '.agents/skills/verify-app');
  assert.equal(wrong(f).length, 1);
}));

test('1B: doctor decodes a recipe link before classifying its extension (%2emd)', () => withOutside(makeNew1BFixture, (f, outside) => {
  writeFileSync(join(outside, 'recipe.md'), '# outside\n');
  const link = relative(join(f.repo, FEATURES), join(outside, 'recipe.md')).replace(/\.md$/, '%2emd');
  put(f.repo, { [`${FEATURES}/README.md`]: `- [Home](home.md)\n- [Out](${link})\n` });
  assert.ok(codes(f).includes('unsafe-recipe-link'), JSON.stringify(doctorOf(f).issues));
}));

test('1B: a recipe link that resolves to a directory is not a regular recipe file', () => withFixture(makeNew1BFixture, (f) => {
  mkdirSync(join(f.repo, FEATURES, 'dir.md'));
  put(f.repo, { [`${FEATURES}/README.md`]: '- [Home](home.md)\n- [Dir](dir.md)\n' });
  assert.ok(codes(f).includes('unsafe-recipe-link'));
}));

test('1B: a features/README.md that is a directory is not a regular skill record', () => withFixture(makeNew1BFixture, (f) => {
  rmSync(join(f.repo, FEATURES, 'README.md'));
  mkdirSync(join(f.repo, FEATURES, 'README.md'));
  assert.ok(codes(f).includes('unsafe-skill-link'));
}));

test('1B: doctor diagnoses a repository with no verification recipe at all', () => withFixture(makeNew1BFixture, (f) => {
  rmSync(join(f.repo, '.claude/skills/verify-app'));
  rmSync(join(f.repo, '.agents/skills/verify-app'), { recursive: true });
  assert.ok(codes(f).includes('missing-verification-skill'), JSON.stringify(doctorOf(f).issues));
}));
