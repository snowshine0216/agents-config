import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { discoverRunners, findProjectVerifySkills, checkMapParity } from '../../scripts/trust-loop/verify-map.mjs';

test('G04: discovers native runners, scans both skill locations and flags missing journeys', () => {
  const dir = mkdtempSync(join(tmpdir(), 'agents-g04-'));
  try {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ scripts: { test: 'node --test', 'check:fast': 'node fast.mjs', verify: 'node verify.mjs' } }));
    mkdirSync(join(dir, '.claude/skills/verify-demo'), { recursive: true });
    mkdirSync(join(dir, '.agents/skills/verify-demo'), { recursive: true });
    writeFileSync(join(dir, '.claude/skills/verify-demo/SKILL.md'), '---\nname: verify-demo\n---\n');
    writeFileSync(join(dir, '.agents/skills/verify-demo/SKILL.md'), '---\nname: verify-demo\n---\n');

    const runners = discoverRunners(dir);
    assert.equal(runners['check:fast'], 'npm run check:fast');
    assert.equal(runners.verify, 'npm run verify');
    const skills = findProjectVerifySkills(dir);
    assert.deepEqual(skills.map((s) => s.location).sort(), ['.agents/skills', '.claude/skills']);

    const bad = checkMapParity({ mapIds: ['J0', 'J1'], recipeIds: ['J0'], testIds: ['J0', 'J2'] });
    assert.equal(bad.ok, false);
    assert.deepEqual(bad.missingRecipes, ['J1']);
    assert.deepEqual(bad.missingTests, ['J1']);
    assert.deepEqual(bad.orphanTests, ['J2']);
    assert.equal(checkMapParity({ mapIds: ['J0', 'J1'], recipeIds: ['J0', 'J1'], testIds: ['J0', 'J1'] }).ok, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// Pstack skills are third-party and untracked; a clean clone skips this check visibly instead of failing.
const PSTACK = ['create-verification-skill', 'maintain-verification-skill'].map((s) => new URL(`../../skills/${s}/SKILL.md`, import.meta.url));
const pstackMissing = PSTACK.some((u) => !existsSync(u)) && 'third-party pstack skills are not installed in this checkout';

test('G04: create and maintain verification skills document native runners and dual skill discovery', { skip: pstackMissing }, () => {
  const c = readFileSync(PSTACK[0], 'utf8');
  const m = readFileSync(PSTACK[1], 'utf8');
  assert.match(c, /check:fast/);
  assert.match(c, /\.agents\/skills\/verify-/);
  assert.match(m, /\.agents\/skills\/verify-/);
});
