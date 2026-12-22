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

test('approval-required and stay-in-plan-mode drop implement writes', () => {
  assertPlanCommand(route('Implement an eval. Approval is required before writing files'), 'Implement an eval. Approval is required before writing files');
  assertPlanCommand(route('Implement an eval. Stay in plan mode'), 'Implement an eval. Stay in plan mode');
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assertPlanCommand(reassessPlan(approved, { corrections: ['Approval is required before writing files'] }), 'Approval is required before writing files');
  assertPlanCommand(reassessPlan(approved, { corrections: ['Stay in plan mode'] }), 'Stay in plan mode');
  assertPlanCommand(route('Approval is required before writing files', { intent: 'eval', evalMode: 'implement' }), 'intake approval required');
  assertPlanCommand(route('Stay in plan mode', { intent: 'eval', evalMode: 'implement' }), 'intake stay in plan mode');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
});

test('my approval is required stays plan while noun targets stay run', () => {
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval. My approval is required'] }), 'Run eval. My approval is required');
  assertPlanCommand(route('Run eval. My approval is required'), 'intake my approval is required');
  for (const prompt of ['Run eval for "approval prediction"', 'Run eval for travel planning']) {
    const intake = route(prompt);
    assert.equal(intake.intent, 'eval', prompt);
    assert.equal(intake.evalMode, 'run', prompt);
    assert.equal(intake.writesAllowed, false, prompt);
    assert.ok(intake.commands.some((command) => command.includes('--mode run')), prompt);
    assert.equal(reassessPlan(planned, { corrections: [prompt] }).evalMode, 'run', prompt);
  }
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
});

test('nested parenthesized JavaScript eval stays off the eval route', () => {
  const prompt = '((eval))(source)';
  const plan = route(prompt);
  assert.notEqual(plan.intent, 'eval');
  assert.equal(plan.autoSkills.includes('eval'), false);
  assert.equal(plan.commands?.some((command) => command.includes('suite.mjs')) ?? false, false);
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: [prompt] }), prompt);
  assert.equal(route('(eval)(source)').intent === 'eval', false);
  assert.equal(route('( ( eval ) ) ( source )').intent === 'eval', false);
  assert.equal(route('eval worksheet generation').evalMode, 'run');
});

test('quoted JavaScript eval targets stay on the eval plan path', () => {
  const prompt = 'Plan an eval for detecting "eval(source)"';
  const plan = route(prompt);
  assertPlanCommand(plan, prompt);
  assert.equal(plan.stopBeforeCode, true);
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: [prompt] }), `${prompt} after plan`);
  assert.equal(route('eval /* " */ (source) /* " */').intent === 'eval', false);
  assert.equal(route('eval(source)').intent === 'eval', false);
  assert.equal(route('Plan an eval for SQL').evalMode, 'plan');
});

test('still-required approval and switch-to-plan-mode stay on plan', () => {
  assertPlanCommand(route('Implement an eval. My approval is still required'), 'Implement an eval. My approval is still required');
  assertPlanCommand(route('Implement an eval. Switch to plan mode'), 'Implement an eval. Switch to plan mode');
  assertPlanCommand(route('Run eval. My approval is still required'), 'Run eval. My approval is still required');
  assertPlanCommand(route('Run eval. Switch to plan mode'), 'Run eval. Switch to plan mode');
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assertPlanCommand(reassessPlan(approved, { corrections: ['My approval is still required'] }), 'My approval is still required');
  assertPlanCommand(reassessPlan(approved, { corrections: ['Switch to plan mode'] }), 'Switch to plan mode');
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval. My approval is still required'] }), 'plan then still required');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval. Switch to plan mode'] }), 'plan then switch to plan mode');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(route('Run eval for "approval prediction"').evalMode, 'run');
});

test('optional-chaining JavaScript eval stays off the eval route', () => {
  for (const prompt of ['eval ?. (source)', 'eval?.(source)']) {
    const plan = route(prompt);
    assert.notEqual(plan.intent, 'eval', prompt);
    assert.equal(plan.autoSkills.includes('eval'), false, prompt);
    assert.equal(plan.commands?.some((command) => command.includes('suite.mjs')) ?? false, false, prompt);
    const planned = route('Plan an eval for SQL');
    assertPlanCommand(reassessPlan(planned, { corrections: [prompt] }), prompt);
  }
  assert.equal(route('eval(source)').intent === 'eval', false);
  assert.equal(route('eval worksheet generation').evalMode, 'run');
});

test('quoted JavaScript eval targets with comment markers stay on plan', () => {
  const prompt = 'Plan an eval for detecting "eval(source) // comment"';
  const plan = route(prompt);
  assertPlanCommand(plan, prompt);
  assert.equal(plan.stopBeforeCode, true);
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: [prompt] }), `${prompt} after plan`);
  assert.equal(route('eval /* " */ (source) /* " */').intent === 'eval', false);
  assert.equal(route('Plan an eval for detecting "eval(source)"').evalMode, 'plan');
});

test('pending approval and switch-back-to-plan-mode stay on plan', () => {
  assertPlanCommand(route('Implement an eval. My approval is pending'), 'Implement an eval. My approval is pending');
  assertPlanCommand(route('Implement an eval. Switch back to plan mode'), 'Implement an eval. Switch back to plan mode');
  assertPlanCommand(route('Run eval. My approval is pending'), 'Run eval. My approval is pending');
  assertPlanCommand(route('Run eval. Switch back to plan mode'), 'Run eval. Switch back to plan mode');
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assertPlanCommand(reassessPlan(approved, { corrections: ['My approval is pending'] }), 'My approval is pending');
  assertPlanCommand(reassessPlan(approved, { corrections: ['Switch back to plan mode'] }), 'Switch back to plan mode');
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval. My approval is pending'] }), 'plan then pending');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval. Switch back to plan mode'] }), 'plan then switch back');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(route('Run eval for "approval prediction"').evalMode, 'run');
});

test('regex literals do not hide a following JavaScript eval call', () => {
  const prompt = 'const re = /[//]/; eval ?. (source)';
  const plan = route(prompt);
  assert.notEqual(plan.intent, 'eval', prompt);
  assert.equal(plan.autoSkills.includes('eval'), false, prompt);
  assert.equal(plan.commands?.some((command) => command.includes('suite.mjs')) ?? false, false, prompt);
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: [prompt] }), prompt);
  assert.equal(route('eval ?. (source)').intent === 'eval', false);
  assert.equal(route('eval worksheet generation').evalMode, 'run');
  assert.equal(route('Plan an eval for detecting "eval(source) // comment"').evalMode, 'plan');
});

test('pending-my-approval and switch-back-into-plan-mode stay on plan', () => {
  assertPlanCommand(route('Implement an eval. Pending my approval'), 'Implement an eval. Pending my approval');
  assertPlanCommand(route('Implement an eval. Switch back into plan mode'), 'Implement an eval. Switch back into plan mode');
  assertPlanCommand(route('Run eval. Pending my approval'), 'Run eval. Pending my approval');
  assertPlanCommand(route('Run eval. Switch back into plan mode'), 'Run eval. Switch back into plan mode');
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assertPlanCommand(reassessPlan(approved, { corrections: ['Pending my approval'] }), 'Pending my approval');
  assertPlanCommand(reassessPlan(approved, { corrections: ['Switch back into plan mode'] }), 'Switch back into plan mode');
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval. Pending my approval'] }), 'plan then pending my approval');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval. Switch back into plan mode'] }), 'plan then switch into plan mode');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(route('Run eval for "approval prediction"').evalMode, 'run');
});

test('control-header regex literals do not hide a following JavaScript eval call', () => {
  const prompt = 'if (ready) /[//]/.test(s); eval ?. (source)';
  const plan = route(prompt);
  assert.notEqual(plan.intent, 'eval', prompt);
  assert.equal(plan.autoSkills.includes('eval'), false, prompt);
  assert.equal(plan.commands?.some((command) => command.includes('suite.mjs')) ?? false, false, prompt);
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: [prompt] }), prompt);
  assert.equal(route('const re = /[//]/; eval ?. (source)').intent === 'eval', false);
  assert.equal(route('eval worksheet generation').evalMode, 'run');
  assert.equal(route('Plan an eval for detecting "eval(source) // comment"').evalMode, 'plan');
});

test('pending-my-explicit-approval stays on plan', () => {
  assertPlanCommand(route('Implement an eval. Pending my explicit approval'), 'Implement an eval. Pending my explicit approval');
  assertPlanCommand(route('Run eval. Pending my explicit approval'), 'Run eval. Pending my explicit approval');
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assertPlanCommand(reassessPlan(approved, { corrections: ['Pending my explicit approval'] }), 'Pending my explicit approval');
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval. Pending my explicit approval'] }), 'plan then pending my explicit approval');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(route('Run eval for "approval prediction"').evalMode, 'run');
  assertPlanCommand(route('Implement an eval. Pending my approval'), 'Implement an eval. Pending my approval');
});

test('control-header comments do not hide a following JavaScript eval call', () => {
  const prompt = 'if /* check */ (ready) /[//]/.test(s); eval ?. (source)';
  const plan = route(prompt);
  assert.notEqual(plan.intent, 'eval', prompt);
  assert.equal(plan.autoSkills.includes('eval'), false, prompt);
  assert.equal(plan.commands?.some((command) => command.includes('suite.mjs')) ?? false, false, prompt);
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: [prompt] }), prompt);
  assert.equal(route('if (ready) /[//]/.test(s); eval ?. (source)').intent === 'eval', false);
  assert.equal(route('eval worksheet generation').evalMode, 'run');
  assert.equal(route('Plan an eval for detecting "eval(source) // comment"').evalMode, 'plan');
});

test('regex character-class slashes do not hide a later JavaScript eval call', () => {
  const prompt = 'x = /[a//]/; y = /[//]/; eval(source)';
  const plan = route(prompt);
  assert.notEqual(plan.intent, 'eval', prompt);
  assert.equal(plan.autoSkills.includes('eval'), false, prompt);
  assert.equal(plan.commands?.some((command) => command.includes('suite.mjs')) ?? false, false, prompt);
  assert.equal(route('x = /[a//]/; eval(source)').intent === 'eval', false);
  assert.equal(route('if /* check */ (ready) /[//]/.test(s); eval ?. (source)').intent === 'eval', false);
});
