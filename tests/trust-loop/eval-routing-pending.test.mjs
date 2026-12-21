import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveWorkflowPlan, reassessPlan } from '../../scripts/trust-loop/routing.mjs';

const route = (prompt, extra = {}) => deriveWorkflowPlan({ prompt, ...extra });

const assertPlanCommand = (plan, label) => {
  assert.equal(plan.intent, 'eval', label);
  assert.equal(plan.evalMode, 'plan', label);
  assert.equal(plan.writesAllowed, false, label);
  assert.equal(plan.stopBeforeCode, true, label);
  assert.ok(plan.commands.some((command) => command.includes('--mode plan')), label);
  assert.equal(plan.commands.some((command) => command.includes('--mode implement')), false, label);
  assert.equal(plan.commands.some((command) => command.includes('--mode run')), false, label);
};

test('standalone planning restrictions drop implement writes', () => {
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  for (const prompt of ['Plan this first', '请先规划']) {
    assertPlanCommand(route(prompt, { intent: 'eval', evalMode: 'implement' }), `intake ${prompt}`);
    assertPlanCommand(reassessPlan(approved, { corrections: [prompt] }), `reassess ${prompt}`);
  }
  assert.equal(approved.writesAllowed, true);
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, true);
  assert.equal(route('Plan first', { intent: 'eval', evalMode: 'implement' }).evalMode, 'plan');
});

test('pending approval does not grant implement writes or promote run', () => {
  assertPlanCommand(route('Implement an eval. Wait for my approval.'), 'Implement an eval. Wait for my approval.');
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval after you get my approval'] }), 'Run eval after you get my approval');
  assertPlanCommand(route('Run eval after you get my approval'), 'intake after you get my approval');
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assertPlanCommand(reassessPlan(approved, { corrections: ['Wait for my approval'] }), 'Wait for my approval');
  assertPlanCommand(route('Wait for my approval', { intent: 'eval', evalMode: 'implement' }), 'intake wait for my approval');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, true);
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
  assert.equal(route('实现一个评测').writesAllowed, true);
  assert.equal(route('How do I implement an eval?').evalMode, 'run');
});

test('just-plan restrictions drop implement writes', () => {
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  for (const prompt of ['Just plan', '先做计划']) {
    assertPlanCommand(route(prompt, { intent: 'eval', evalMode: 'implement' }), `intake ${prompt}`);
    assertPlanCommand(reassessPlan(approved, { corrections: [prompt] }), `reassess ${prompt}`);
  }
  assert.equal(approved.writesAllowed, true);
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, true);
  assert.equal(route('Plan this first', { intent: 'eval', evalMode: 'implement' }).evalMode, 'plan');
});

test('wait-until and once-you-get approval stay on plan', () => {
  assertPlanCommand(route('Implement an eval. Wait until I approve.'), 'Implement an eval. Wait until I approve.');
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval once you get my approval'] }), 'Run eval once you get my approval');
  assertPlanCommand(route('Run eval once you get my approval'), 'intake once you get my approval');
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assertPlanCommand(reassessPlan(approved, { corrections: ['Wait until I approve'] }), 'Wait until I approve');
  assertPlanCommand(route('Wait until I approve', { intent: 'eval', evalMode: 'implement' }), 'intake wait until I approve');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, true);
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
  assert.equal(reassessPlan(planned, { approveImplementation: true }).evalMode, 'implement');
  assert.equal(route('实现一个评测').writesAllowed, true);
});
