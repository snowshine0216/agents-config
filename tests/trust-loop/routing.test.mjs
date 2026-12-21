import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveWorkflowPlan,
  reassessPlan,
  validatePlanPolicy,
  checkPolicyAgainstSubmission,
} from '../../scripts/trust-loop/routing.mjs';
import { STAGES } from '../../scripts/trust-loop/report.mjs';

test('G1/G2: Reflect-like plain request derives privacy, concurrency, UI, deep and replay checks without skill reminders', () => {
  const plan = deriveWorkflowPlan({
    prompt: 'Enhance the planner with private daily reflections, concurrent tab saves, recurring task completion summaries, and export exclusions.',
    changedPaths: ['js/views/review.js', 'js/lib/plan-io.js', 'server/collections.mjs'],
    repoCapabilities: { verifySkills: ['verify-daybook'], hasReplay: true },
  });
  assert.equal(validatePlanPolicy(plan).ok, true);
  assert.equal(plan.stopBeforeCode, false);
  for (const s of STAGES) assert.ok(plan.stages[s]?.decision && plan.stages[s]?.reason, `missing stage ${s}`);
  assert.equal(plan.stages.full.decision, 'required');
  assert.equal(plan.stages.deep.decision, 'required');
  assert.equal(plan.stages.replay.decision, 'required');
  assert.equal(plan.stages.live.decision, 'pending-authority');
  assert.equal(plan.stages.release.decision, 'pending-authority');
  assert.ok(plan.requiredCheckClasses.includes('property'));
  assert.ok(plan.requiredCheckClasses.includes('model'));
  assert.ok(plan.requiredCheckClasses.includes('mutation'));
  assert.ok(plan.requiredCheckClasses.includes('browser'));
  assert.ok(plan.requiredCheckClasses.includes('replay'));
  assert.ok(plan.autoSkills.includes('frontend-design'));
  assert.ok(plan.autoSkills.includes('playwright'));
  assert.ok(plan.autoSkills.includes('verify-daybook'));
  assert.equal(plan.autoSkills.includes('correct'), false);
});

test('G1/G2: plan-only, docs-only, clarification, and user correction route precisely without over-triggering', () => {
  const planOnly = deriveWorkflowPlan({
    prompt: 'Design a private journal with concurrent editing and stop when the plan is ready for review.',
  });
  assert.equal(planOnly.intent, 'plan-only');
  assert.equal(planOnly.stopBeforeCode, true);
  assert.ok(planOnly.autoSkills.includes('spec-driven-development'));
  assert.ok(planOnly.autoSkills.includes('planning-and-task-breakdown'));
  assert.equal(planOnly.stages.live.decision, 'pending-authority');
  assert.equal(validatePlanPolicy(planOnly).ok, true);

  const docs = deriveWorkflowPlan({
    prompt: 'Fix typos in README documentation.',
    changedPaths: ['README.md', 'docs/notes.md'],
  });
  assert.equal(docs.intent, 'docs');
  assert.equal(docs.stages.deep.decision, 'excluded');
  assert.equal(docs.stages.replay.decision, 'excluded');
  assert.equal(docs.stages.live.decision, 'pending-authority');
  assert.equal(docs.requiredCheckClasses.includes('browser'), false);
  assert.equal(validatePlanPolicy(docs).ok, true);

  const clarification = deriveWorkflowPlan({
    prompt: 'Why does the planner store dates in local time instead of UTC?',
  });
  assert.equal(clarification.intent, 'clarification');
  assert.equal(clarification.stopBeforeCode, true);
  assert.equal(clarification.autoSkills.includes('correction-guard'), false);
  assert.equal(clarification.autoSkills.includes('correct'), false);

  const correction = deriveWorkflowPlan({
    prompt: 'You missed validating empty input when saving reflections and broke the reload test.',
    changedPaths: ['js/lib/reviews.js'],
  });
  assert.equal(correction.intent, 'correction');
  assert.ok(correction.autoSkills.includes('debugging-and-error-recovery'));
  assert.ok(correction.autoSkills.includes('test-driven-development'));
  assert.equal(correction.autoSkills.includes('correct'), false);
  assert.equal(correction.stages.full.decision, 'required');
});

test('G1/G2: reassessPlan only widens requirements and checkPolicyAgainstSubmission rejects reductions', () => {
  const initial = deriveWorkflowPlan({
    prompt: 'Add a helper function to format labels.',
    changedPaths: ['js/lib/labels.js'],
  });
  assert.equal(initial.stages.deep.decision, 'excluded');

  const widened = reassessPlan(initial, {
    changedPaths: ['js/views/review.js', 'server/collections.mjs'],
    addedRisks: ['concurrency', 'privacy'],
  });
  assert.equal(widened.stages.deep.decision, 'required');
  assert.ok(widened.requiredCheckClasses.includes('model'));
  assert.ok(widened.requiredCheckClasses.includes('mutation'));
  assert.ok(widened.requiredCheckClasses.includes('browser'));

  const ok = checkPolicyAgainstSubmission({
    acceptedPlan: widened,
    submittedExpectedStages: widened.expectedStages,
  });
  assert.equal(ok.ok, true);

  const reduced = checkPolicyAgainstSubmission({
    acceptedPlan: widened,
    submittedExpectedStages: { full: ['unit'] },
  });
  assert.equal(reduced.ok, false);
  assert.ok(reduced.problems.some((p) => /deep/i.test(p)));
});

test('G1: validatePlanPolicy rejects missing stages, manual-only auto-skills, and unauthorized live requirements', () => {
  const plan = deriveWorkflowPlan({ prompt: 'Add feature', changedPaths: ['src/app.js'] });
  const missingStage = { ...plan, stages: { ...plan.stages } };
  delete missingStage.stages.deep;
  assert.equal(validatePlanPolicy(missingStage).ok, false);

  const manualSkill = { ...plan, autoSkills: [...plan.autoSkills, 'correct'] };
  assert.equal(validatePlanPolicy(manualSkill).ok, false);

  const badLive = { ...plan, stages: { ...plan.stages, live: { decision: 'required', checks: ['live'], reason: 'auto' } } };
  assert.equal(validatePlanPolicy(badLive).ok, false);
});

test('F6: plan corrections and clarifications preserve stopBeforeCode until implementation is explicitly authorized', () => {
  const plan = deriveWorkflowPlan({ prompt: 'Plan only for a new UI. Stop before coding.' });
  assert.equal(plan.stopBeforeCode, true);

  const revised = reassessPlan(plan, { corrections: ['You missed mobile in the plan'] });
  assert.equal(revised.stopBeforeCode, true);
  assert.equal(revised.intent, 'plan-only');
  assert.ok(revised.risks.includes('ui'));
  assert.equal(revised.stages.full.decision, 'excluded');
  assert.equal(revised.autoSkills.includes('incremental-implementation'), false);
  assert.equal(revised.autoSkills.includes('correct'), false);

  const clarify = deriveWorkflowPlan({ prompt: 'Why does the planner store dates in local time?' });
  const clarifyRevised = reassessPlan(clarify, { corrections: ['You missed DST transitions'] });
  assert.equal(clarifyRevised.stopBeforeCode, true);
  assert.equal(clarifyRevised.intent, 'clarification');

  const approved = reassessPlan(revised, { approveImplementation: true, changedPaths: ['js/views/day.js'] });
  assert.equal(approved.stopBeforeCode, false);
  assert.equal(approved.stages.full.decision, 'required');
  assert.ok(approved.autoSkills.includes('incremental-implementation'));
});

test('F7: router covers all six plain-language scenarios while keeping correct explicit-only', () => {
  const scenarios = [
    { prompt: 'Draft a plan for adding recurring tasks and stop before coding.', expectStop: true, expectSkills: ['spec-driven-development', 'planning-and-task-breakdown'], forbid: ['correct', 'correction-guard'] },
    { prompt: 'Update the Day view card layout for desktop and mobile.', paths: ['js/views/day.js'], expectStop: false, expectSkills: ['frontend-design', 'playwright', 'verify-daybook'], forbid: ['correct'] },
    { prompt: 'Fix two tabs overwriting each other during concurrent saves.', paths: ['server/store-fs.mjs'], expectStop: false, expectSkills: ['debugging-and-error-recovery', 'test-driven-development'], expectClasses: ['model', 'mutation'], forbid: ['correct'] },
    { prompt: 'You missed saving the reminder checkbox on repaint.', paths: ['js/io/preserve.js'], expectStop: false, expectSkills: ['debugging-and-error-recovery', 'test-driven-development'], forbid: ['correct', 'correction-guard'] },
    { prompt: 'How does replay mode intercept LLM calls?', expectStop: true, expectSkills: ['using-agent-skills'], forbid: ['correct', 'correction-guard', 'incremental-implementation'] },
    { prompt: 'Update README wording for local setup.', paths: ['README.md'], expectStop: false, expectSkills: ['documentation-and-adrs'], forbid: ['correct', 'playwright'] },
  ];
  for (const s of scenarios) {
    const plan = deriveWorkflowPlan({ prompt: s.prompt, changedPaths: s.paths ?? [], repoCapabilities: { verifySkills: ['verify-daybook'] } });
    assert.equal(plan.stopBeforeCode, s.expectStop, s.prompt);
    for (const sk of s.expectSkills) assert.ok(plan.autoSkills.includes(sk), `expected ${sk} for: ${s.prompt}`);
    for (const sk of s.forbid) assert.equal(plan.autoSkills.includes(sk), false, `forbidden ${sk} for: ${s.prompt}`);
    for (const cls of s.expectClasses ?? []) assert.ok(plan.requiredCheckClasses.includes(cls), `expected class ${cls} for: ${s.prompt}`);
  }
});


test('F6: explicit English and Chinese restrictions dominate intake and survive reassessment', () => {
  for (const prompt of ['Draft a plan; do not edit any code yet.', 'Planning only for the UI.', 'Only plan the UI; no implementation.', '只制定计划，暂不编码。', 'Plan only for the UI.', 'Draft a plan, do not implement yet.', '只写计划，先不要改代码。', 'Do not change code; draft the plan first.', "Don’t implement yet; you missed mobile.", '仅做规划，暂时不写代码。']) {
    const plan = deriveWorkflowPlan({ prompt, intent: 'feature', repoCapabilities: { missingVerificationSetup: true } });
    assert.equal(plan.intent, 'plan-only', prompt);
    assert.equal(plan.stopBeforeCode, true, prompt);
    assert.equal(reassessPlan(plan, { corrections: ['you missed mobile'] }).stopBeforeCode, true, prompt);
    assert.equal(reassessPlan(plan, { approveImplementation: 'true' }).stopBeforeCode, true, prompt);
    assert.equal(reassessPlan(plan, { approveImplementation: true }).stopBeforeCode, false, prompt);
  }
  for (const prompt of ['Implement the approved plan.', 'Fix the UI now.', '按计划修改代码。']) {
    assert.equal(deriveWorkflowPlan({ prompt }).stopBeforeCode, false, prompt);
  }
});
