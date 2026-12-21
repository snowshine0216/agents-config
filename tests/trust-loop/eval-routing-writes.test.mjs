import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveWorkflowPlan, reassessPlan } from '../../scripts/trust-loop/routing.mjs';

const route = (prompt, extra = {}) => deriveWorkflowPlan({ prompt, ...extra });

test('filename and future implement statements stay read-only', () => {
  for (const prompt of [
    'Run implement.js through the eval',
    'I will implement an eval tomorrow',
  ]) {
    const plan = route(prompt);
    assert.equal(plan.intent, 'eval', prompt);
    assert.notEqual(plan.evalMode, 'implement', prompt);
    assert.equal(plan.writesAllowed, false, prompt);
    assert.equal(plan.stopBeforeCode, true, prompt);
  }
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, true);
  assert.equal(route('Please implement an eval').writesAllowed, true);
});

test('sentence punctuation keeps a run eval on the eval route', () => {
  for (const prompt of ['Run the eval.', 'Run the eval']) {
    const plan = route(prompt);
    assert.equal(plan.intent, 'eval', prompt);
    assert.equal(plan.evalMode, 'run', prompt);
    assert.equal(plan.writesAllowed, false, prompt);
  }
});

test('evaluate directory paths stay off the eval route', () => {
  const plan = route('Open docs/evaluate/index.md');
  assert.notEqual(plan.intent, 'eval');
  assert.equal(plan.autoSkills.includes('eval'), false);
  assert.equal(route('evaluate the SQL generator').intent, 'eval');
  assert.equal(route('eval docs/evaluate/index.md').intent, 'eval');
});

test('do-not-write restrictions drop implement writes at intake and after approval', () => {
  const intake = route('Implement an eval for SQL. Do not write any files');
  assert.equal(intake.intent, 'eval');
  assert.notEqual(intake.evalMode, 'implement');
  assert.equal(intake.writesAllowed, false);
  assert.equal(intake.stopBeforeCode, true);

  const impl = route('Implement an eval for SQL');
  const afterIntake = reassessPlan(impl, { corrections: ['Do not write any files'] });
  assert.equal(afterIntake.evalMode, 'run');
  assert.equal(afterIntake.writesAllowed, false);
  assert.equal(afterIntake.commands.some((command) => command.includes('--mode implement')), false);

  const approved = reassessPlan(impl, { approveImplementation: true });
  const afterApproval = reassessPlan(approved, { corrections: ['Do not write any files'] });
  assert.equal(afterApproval.evalMode, 'run');
  assert.equal(afterApproval.writesAllowed, false);
  assert.equal(afterApproval.stopBeforeCode, true);
});

test('a supplied implement mode cannot override a read-only eval request', () => {
  const plan = route('Only run the eval for SQL', { evalMode: 'implement' });
  assert.equal(plan.intent, 'eval');
  assert.equal(plan.evalMode, 'run');
  assert.equal(plan.writesAllowed, false);
  assert.equal(plan.stopBeforeCode, true);
  assert.equal(plan.commands.some((command) => command.includes('--mode implement')), false);
});

test('nearby product implement and past status reports stay read-only', () => {
  for (const prompt of [
    'Implement caching, then run the eval',
    'The team decided to implement an eval yesterday',
  ]) {
    const plan = route(prompt);
    assert.equal(plan.intent, 'eval', prompt);
    assert.notEqual(plan.evalMode, 'implement', prompt);
    assert.equal(plan.writesAllowed, false, prompt);
    assert.equal(plan.stopBeforeCode, true, prompt);
    assert.equal(plan.commands.some((command) => command.includes('--mode implement')), false, prompt);
  }
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, true);
  assert.equal(route('Please implement an eval').writesAllowed, true);
});

test('first-segment evaluate paths stay off the eval route', () => {
  const plan = route('Open evaluate/index.md');
  assert.notEqual(plan.intent, 'eval');
  assert.equal(plan.autoSkills.includes('eval'), false);
  assert.equal(route('evaluate the SQL generator').intent, 'eval');
  assert.equal(route('Open docs/evaluate/index.md').intent === 'eval', false);
});

test('read-only and no-writes corrections drop implement writes after approval', () => {
  const impl = route('Implement an eval for SQL');
  const approved = reassessPlan(impl, { approveImplementation: true });
  for (const correction of ['Read-only', 'No writes']) {
    const next = reassessPlan(approved, { corrections: [correction] });
    assert.equal(next.intent, 'eval', correction);
    assert.notEqual(next.evalMode, 'implement', correction);
    assert.equal(next.writesAllowed, false, correction);
    assert.equal(next.stopBeforeCode, true, correction);
    assert.equal(next.commands.some((command) => command.includes('--mode implement')), false, correction);
  }
});

test('plan and no-write constraints keep the suite command on plan', () => {
  const supplied = route('Plan an eval for SQL', { evalMode: 'run' });
  assert.equal(supplied.intent, 'eval');
  assert.equal(supplied.evalMode, 'plan');
  assert.equal(supplied.writesAllowed, false);
  assert.ok(supplied.commands.some((command) => command.includes('--mode plan')));
  assert.equal(supplied.commands.some((command) => command.includes('--mode run')), false);

  const planned = route('Plan an eval for SQL');
  const next = reassessPlan(planned, { corrections: ['Do not write any files'] });
  assert.equal(next.intent, 'eval');
  assert.equal(next.evalMode, 'plan');
  assert.equal(next.writesAllowed, false);
  assert.equal(next.stopBeforeCode, true);
  assert.ok(next.commands.some((command) => command.includes('--mode plan')));
  assert.equal(next.commands.some((command) => command.includes('--mode run')), false);
});
