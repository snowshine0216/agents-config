import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanSkillRoots, classifyRegistrations, selectAutoSkills, buildCommandMenu, parseCodexDisabled } from '../../scripts/trust-loop/skill-registry.mjs';
import { deriveWorkflowPlan, reassessPlan, validatePlanPolicy } from '../../scripts/trust-loop/routing.mjs';

const skill = (root, name, { manual = false, yaml = null, frontName = name } = {}) => {
  mkdirSync(join(root, name, 'agents'), { recursive: true });
  writeFileSync(join(root, name, 'SKILL.md'), `---\nname: ${frontName}\ndescription: "x"\n${manual ? 'disable-model-invocation: true\n' : ''}---\n# ${name}\n`);
  if (yaml !== null) writeFileSync(join(root, name, 'agents/openai.yaml'), `policy:\n  allow_implicit_invocation: ${yaml}\n`);
};

const fixture = (t) => {
  const root = mkdtempSync(join(tmpdir(), 'skill-registry-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const shared = join(root, 'shared'), project = join(root, 'project');
  for (const d of [shared, project]) mkdirSync(d);
  skill(shared, 'test-driven-development');
  skill(shared, 'benchmark-checklist', { manual: true, yaml: false });
  skill(shared, 'no-comments', { manual: true });
  skill(shared, 'quietly-manual', { yaml: false });
  skill(shared, 'grill-me');
  skill(shared, 'misnamed', { frontName: 'other-name' });
  skill(shared, 'verify-dup');
  skill(project, 'verify-dup');
  skill(project, 'verify-app');
  symlinkSync(join(shared, 'test-driven-development'), join(project, 'test-driven-development'));
  const disabled = parseCodexDisabled(`[[skills.config]]\npath = "${join(shared, 'grill-me/SKILL.md')}"\nenabled = false\n\n[[skills.config]]\npath = "/elsewhere/SKILL.md"\nenabled = true\n`);
  return classifyRegistrations(scanSkillRoots([shared, project], { disabledPaths: disabled }));
};

test('registry: frontmatter, openai.yaml and Codex config classify each source', (t) => {
  const catalog = fixture(t);
  assert.equal(catalog['test-driven-development'].status, 'auto', 'the same realpath via a link is one source');
  assert.equal(catalog['benchmark-checklist'].status, 'manual');
  assert.equal(catalog['no-comments'].status, 'manual');
  assert.equal(catalog['quietly-manual'].status, 'manual');
  assert.equal(catalog['grill-me'].status, 'disabled');
  assert.equal(catalog['verify-dup'].status, 'ambiguous');
  assert.equal(catalog['verify-app'].status, 'auto');
  assert.equal(catalog.misnamed.status, 'invalid');
});

test('registry: only auto registrations are selectable; every rejection names its reason', (t) => {
  const catalog = fixture(t);
  const { selected, rejected } = selectAutoSkills(['verify-app', 'benchmark-checklist', 'no-comments', 'grill-me', 'verify-dup', 'verify-ghost', 'misnamed'], catalog);
  assert.deepEqual(selected, ['verify-app']);
  assert.deepEqual(Object.fromEntries(rejected.map(r => [r.name, r.reason])), {
    'benchmark-checklist': 'manual', 'no-comments': 'manual', 'grill-me': 'disabled',
    'verify-dup': 'ambiguous', 'verify-ghost': 'unknown', misnamed: 'invalid',
  });
});

test('registry: without a catalog only verify-* recipe names pass and known manual names never do', () => {
  const { selected, rejected } = selectAutoSkills(['benchmark-checklist', 'no-comments', 'correct', 'verify-daybook', 'grilling']);
  assert.deepEqual(selected, ['verify-daybook']);
  assert.equal(rejected.length, 4);
});

test('registry: command menu lists manual skills only, sorted, with explicit invocation', (t) => {
  const menu = buildCommandMenu(fixture(t));
  assert.deepEqual(menu.map(m => m.name), ['benchmark-checklist', 'no-comments', 'quietly-manual']);
  assert.equal(menu[0].invoke, '$benchmark-checklist');
});

test('routing gap: closure never auto-selects manual names supplied as repo verify skills', () => {
  const plan = deriveWorkflowPlan({ prompt: 'ready to close', repoCapabilities: { verifySkills: ['benchmark-checklist', 'no-comments', 'correct'] } });
  assert.equal(plan.intent, 'closure');
  for (const s of ['benchmark-checklist', 'no-comments', 'correct']) assert.equal(plan.autoSkills.includes(s), false, s);
  assert.deepEqual(plan.skillRejections.map(r => r.name).sort(), ['benchmark-checklist', 'correct', 'no-comments']);
  assert.equal(validatePlanPolicy({ ...plan, autoSkills: [...plan.autoSkills, 'no-comments'] }).ok, false);
  const widened = reassessPlan(plan, { changedPaths: ['src/views/page.tsx'], repoCapabilities: { verifySkills: ['no-comments', 'verify-app'] } });
  assert.equal(widened.autoSkills.includes('no-comments'), false);
  assert.ok(widened.autoSkills.includes('verify-app'));
});

test('routing gap: an observed failure described in context routes to correction, plan-only still stops', () => {
  for (const prompt of ['The new parser missed a field', 'The export omitted the header row', 'Totals regressed after the refactor']) {
    assert.equal(deriveWorkflowPlan({ prompt }).intent, 'correction', prompt);
  }
  const planOnly = deriveWorkflowPlan({ prompt: 'The new parser missed a field. Plan only, no implementation.' });
  assert.equal(planOnly.intent, 'plan-only');
  assert.equal(planOnly.stopBeforeCode, true);
  assert.equal(deriveWorkflowPlan({ prompt: 'Add a field to the parser' }).intent, 'feature');
  const quoted = deriveWorkflowPlan({ prompt: 'What does $correct mean?' });
  assert.equal(quoted.intent, 'clarification');
  assert.deepEqual(quoted.autoSkills, ['using-agent-skills']);
});
