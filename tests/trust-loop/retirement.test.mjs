// Retirement of bootstrap-trust-loop, correction-guard and correct (owner approval, 20 December 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RETIRED_SKILLS, selectAutoSkills } from '../../scripts/trust-loop/skill-registry.mjs';
import { deriveWorkflowPlan, reassessPlan, validatePlanPolicy } from '../../scripts/trust-loop/routing.mjs';
import { installGlobal } from '../../scripts/trust-loop/install.mjs';
import { applyEntries, planEntries } from '../../scripts/trust-loop/entry-links.mjs';

test('retired skills are never selected, even when a repo or catalog offers them', () => {
  assert.deepEqual([...RETIRED_SKILLS].sort(), ['bootstrap-trust-loop', 'correct', 'correction-guard']);
  const { selected, rejected } = selectAutoSkills(RETIRED_SKILLS, Object.fromEntries(RETIRED_SKILLS.map((n) => [n, { status: 'auto', sources: ['x'] }])));
  assert.deepEqual(selected, []);
  assert.ok(rejected.every((r) => r.reason === 'retired'));
  const plan = deriveWorkflowPlan({ prompt: 'ready to close' });
  assert.equal(validatePlanPolicy({ ...plan, autoSkills: [...plan.autoSkills, 'correction-guard'] }).ok, false);
});

test('a correction routes to debugging + TDD and requires correction.proof evidence', () => {
  const plan = deriveWorkflowPlan({ prompt: 'You missed saving the reminder checkbox on repaint.', changedPaths: ['js/io/preserve.js'] });
  assert.equal(plan.intent, 'correction');
  assert.ok(plan.autoSkills.includes('debugging-and-error-recovery') && plan.autoSkills.includes('test-driven-development'));
  for (const s of RETIRED_SKILLS) assert.equal(plan.autoSkills.includes(s), false, s);
  assert.equal(plan.correctionProof, true);
  assert.equal(reassessPlan(deriveWorkflowPlan({ prompt: 'Add a helper' }), { corrections: ['you missed a field'] }).correctionProof, true);
});

test('missing verification setup runs the dry run and doctor directly and writes nothing without a setup request', () => {
  const plan = deriveWorkflowPlan({ prompt: 'Add a helper', repoCapabilities: { missingVerificationSetup: true } });
  assert.equal(plan.intent, 'bootstrap');
  assert.deepEqual(plan.autoSkills, ['using-agent-skills']);
  assert.deepEqual(plan.commands, ['node ~/.agents/scripts/trust-loop/bootstrap.mjs --repo . --dry-run', 'node ~/.agents/scripts/trust-loop/doctor.mjs --repo .']);
  assert.equal(plan.writesAllowed, false);
  assert.equal(deriveWorkflowPlan({ prompt: 'Set up the verification records for this repo', repoCapabilities: { missingVerificationSetup: true } }).writesAllowed, true);
});

test('reinstall never resurrects retired skill links and retirement removes only owned links', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'retire-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  for (const d of ['.agents/skills/bootstrap-trust-loop', '.agents/skills/correction-guard', '.claude/skills', '.codex', '.gemini']) mkdirSync(join(home, d), { recursive: true });
  writeFileSync(join(home, '.agents/AGENTS.md'), '# Shared\n');
  const applied = installGlobal({ homeDir: home, backupDir: join(root, 'b1') });
  assert.equal(applied.changes.some((c) => c.startsWith('.claude/skills/')), false);
  symlinkSync('../../.agents/skills/correction-guard', join(home, '.claude/skills/correction-guard'));
  symlinkSync('../../.agents/skills/correct', join(home, '.claude/skills/correct'));
  writeFileSync(join(home, '.agents/AGENTS.md'), '# Shared\n');
  applyEntries({ plan: planEntries({ homeDir: home, clients: [], skills: { approve: [], retire: RETIRED_SKILLS } }), backupDir: join(root, 'b2') });
  for (const n of ['correction-guard', 'correct']) assert.throws(() => lstatSync(join(home, '.claude/skills', n)), /ENOENT/);
  assert.equal(existsSync(join(home, '.agents/skills/correction-guard')), true, 'skill sources are archived separately, not by the link installer');
});

test('retirement: the pinned bundle ships no skill files, so untracked third-party skills never break a pin', async () => {
  const { BUNDLE_PATHS } = await import('../../scripts/trust-loop/bundle.mjs');
  assert.deepEqual(BUNDLE_PATHS.filter((p) => p.startsWith('skills/')), []);
  assert.equal(BUNDLE_PATHS.includes('OPERATING-CONTRACT.md'), false);
});
