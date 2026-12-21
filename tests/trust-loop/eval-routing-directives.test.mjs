import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveWorkflowPlan, reassessPlan } from '../../scripts/trust-loop/routing.mjs';

const route = (prompt, extra = {}) => deriveWorkflowPlan({ prompt, ...extra });

test('Chinese write refusals and completed implement reports stay read-only', () => {
  for (const prompt of ['请勿自行写一个评测', '我已经实现评测了']) {
    const plan = route(prompt);
    assert.equal(plan.intent, 'eval', prompt);
    assert.notEqual(plan.evalMode, 'implement', prompt);
    assert.equal(plan.writesAllowed, false, prompt);
    assert.equal(plan.stopBeforeCode, true, prompt);
    assert.equal(plan.commands.some((command) => command.includes('--mode implement')), false, prompt);
  }
  assert.equal(route('写一个评测').writesAllowed, true);
  assert.equal(route('实现一个评测').writesAllowed, true);
  assert.equal(route('编写评测').writesAllowed, true);
});

test('write and create file revocations drop approved implement writes', () => {
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  for (const correction of ['不要写入任何文件', 'Do not create any files']) {
    const next = reassessPlan(approved, { corrections: [correction] });
    assert.equal(next.intent, 'eval', correction);
    assert.equal(next.evalMode, 'plan', correction);
    assert.equal(next.writesAllowed, false, correction);
    assert.ok(next.commands.some((command) => command.includes('--mode plan')), correction);
    assert.equal(next.commands.some((command) => command.includes('--mode implement')), false, correction);
    assert.equal(next.commands.some((command) => command.includes('--mode run')), false, correction);
  }
});

test('disallowed or questioned run text keeps a plan on plan', () => {
  const planned = route('Plan an eval for SQL');
  for (const correction of ['Run eval is not allowed', 'Run eval?']) {
    const next = reassessPlan(planned, { corrections: [correction] });
    assert.equal(next.intent, 'eval', correction);
    assert.equal(next.evalMode, 'plan', correction);
    assert.equal(next.writesAllowed, false, correction);
    assert.ok(next.commands.some((command) => command.includes('--mode plan')), correction);
    assert.equal(next.commands.some((command) => command.includes('--mode run')), false, correction);
  }
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
});

test('guillemet and escaped quoted eval text stay off the eval route', () => {
  for (const prompt of [
    'Show «eval SQL»',
    'Show "please \\"run eval SQL\\" now"',
  ]) {
    const plan = route(prompt);
    assert.notEqual(plan.intent, 'eval', prompt);
    assert.equal(plan.autoSkills.includes('eval'), false, prompt);
  }
  assert.equal(route('eval worksheet generation').intent, 'eval');
  assert.equal(route('$eval worksheet generation').intent, 'eval');
});
