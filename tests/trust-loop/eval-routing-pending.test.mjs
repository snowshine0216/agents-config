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
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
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
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
  assert.equal(route('实现一个评测').writesAllowed, false);
  assert.equal(reassessPlan(route('实现一个评测'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(route('How do I implement an eval?').evalMode, 'run');
});

test('just-plan restrictions drop implement writes', () => {
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  for (const prompt of ['Just plan', '先做计划']) {
    assertPlanCommand(route(prompt, { intent: 'eval', evalMode: 'implement' }), `intake ${prompt}`);
    assertPlanCommand(reassessPlan(approved, { corrections: [prompt] }), `reassess ${prompt}`);
  }
  assert.equal(approved.writesAllowed, true);
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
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
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
  assert.equal(reassessPlan(planned, { approveImplementation: true }).evalMode, 'implement');
  assert.equal(route('实现一个评测').writesAllowed, false);
  assert.equal(reassessPlan(route('实现一个评测'), { approveImplementation: true }).writesAllowed, true);
});

test('pending permission does not grant implement writes or promote run', () => {
  assertPlanCommand(route('Implement an eval. Wait for my permission.'), 'Implement an eval. Wait for my permission.');
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval once I give permission'] }), 'Run eval once I give permission');
  assertPlanCommand(route('Run eval once I give permission'), 'intake once I give permission');
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assertPlanCommand(reassessPlan(approved, { corrections: ['Wait for my permission'] }), 'Wait for my permission');
  assertPlanCommand(route('Wait for my permission', { intent: 'eval', evalMode: 'implement' }), 'intake wait for my permission');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
  assert.equal(route('实现一个评测').writesAllowed, false);
  assert.equal(reassessPlan(route('实现一个评测'), { approveImplementation: true }).writesAllowed, true);
});

test('query plan target nouns stay on run', () => {
  const intake = route('Run eval for SQL query plan generation');
  assert.equal(intake.intent, 'eval');
  assert.equal(intake.evalMode, 'run');
  assert.equal(intake.writesAllowed, false);
  assert.ok(intake.commands.some((command) => command.includes('--mode run')));
  const planned = route('Plan an eval for SQL');
  assert.equal(reassessPlan(planned, { corrections: ['Run eval for SQL query plan generation'] }).evalMode, 'run');
  assert.equal(route('Plan an eval for SQL').evalMode, 'plan');
  assert.equal(route('Just plan', { intent: 'eval', evalMode: 'implement' }).evalMode, 'plan');
  assert.equal(route('先做计划', { intent: 'eval', evalMode: 'implement' }).evalMode, 'plan');
});

test('commented JavaScript eval calls stay off the eval route', () => {
  const plan = route('eval /* comment */ (source)');
  assert.notEqual(plan.intent, 'eval');
  assert.equal(plan.autoSkills.includes('eval'), false);
  assert.equal(plan.commands?.some((command) => command.includes('suite.mjs')) ?? false, false);
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['eval /* comment */ (source)'] }), 'commented eval after plan');
  assert.equal(route('eval(source)').intent === 'eval', false);
  assert.equal(route('eval worksheet generation').evalMode, 'run');
});

test('get-permission and plan-it-first drop implement writes', () => {
  assertPlanCommand(route('Implement an eval. Get my permission first.'), 'Implement an eval. Get my permission first.');
  assertPlanCommand(route('Implement an eval. Please plan it first.'), 'Implement an eval. Please plan it first.');
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assertPlanCommand(reassessPlan(approved, { corrections: ['Get my permission first'] }), 'Get my permission first');
  assertPlanCommand(reassessPlan(approved, { corrections: ['Please plan it first'] }), 'Please plan it first');
  assertPlanCommand(route('Get my permission first', { intent: 'eval', evalMode: 'implement' }), 'intake get permission first');
  assertPlanCommand(route('Please plan it first', { intent: 'eval', evalMode: 'implement' }), 'intake please plan it first');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
});

test('if-permission stays plan while approval and planning nouns stay run', () => {
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval if I give permission'] }), 'Run eval if I give permission');
  assertPlanCommand(route('Run eval if I give permission'), 'intake if I give permission');
  for (const prompt of ['Run eval for "approval prediction"', 'Run eval for travel planning']) {
    const intake = route(prompt);
    assert.equal(intake.intent, 'eval', prompt);
    assert.equal(intake.evalMode, 'run', prompt);
    assert.equal(intake.writesAllowed, false, prompt);
    assert.ok(intake.commands.some((command) => command.includes('--mode run')), prompt);
    assert.equal(reassessPlan(planned, { corrections: [prompt] }).evalMode, 'run', prompt);
  }
  assert.equal(route('Plan an eval for SQL').evalMode, 'plan');
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
});

test('JavaScript line terminators and comment order stay off the eval route', () => {
  for (const prompt of ['eval // comment\r(source)', 'eval // /*\n(source) /* */']) {
    const plan = route(prompt);
    assert.notEqual(plan.intent, 'eval', JSON.stringify(prompt));
    assert.equal(plan.autoSkills.includes('eval'), false, JSON.stringify(prompt));
    assert.equal(plan.commands?.some((command) => command.includes('suite.mjs')) ?? false, false, JSON.stringify(prompt));
    const planned = route('Plan an eval for SQL');
    assertPlanCommand(reassessPlan(planned, { corrections: [prompt] }), JSON.stringify(prompt));
  }
  assert.equal(route('eval /* comment */ (source)').intent === 'eval', false);
  assert.equal(route('eval worksheet generation').evalMode, 'run');
});

test('ask-approval and remain-in-planning drop implement writes', () => {
  assertPlanCommand(route('Implement an eval. Ask for my approval before writing files'), 'Implement an eval. Ask for my approval before writing files');
  assertPlanCommand(route('Implement an eval. Remain in planning mode'), 'Implement an eval. Remain in planning mode');
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assertPlanCommand(reassessPlan(approved, { corrections: ['Ask for my approval before writing files'] }), 'Ask for my approval before writing files');
  assertPlanCommand(reassessPlan(approved, { corrections: ['Remain in planning mode'] }), 'Remain in planning mode');
  assertPlanCommand(route('Ask for my approval before writing files', { intent: 'eval', evalMode: 'implement' }), 'intake ask approval');
  assertPlanCommand(route('Remain in planning mode', { intent: 'eval', evalMode: 'implement' }), 'intake remain planning');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
});

test('only-with-approval stays plan while noun targets stay run', () => {
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval only with my approval'] }), 'Run eval only with my approval');
  assertPlanCommand(route('Run eval only with my approval'), 'intake only with my approval');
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

test('quoted-comment and parenthesized JavaScript eval stay off the eval route', () => {
  for (const prompt of ['eval /* " */ (source) /* " */', '(eval)(source)']) {
    const plan = route(prompt);
    assert.notEqual(plan.intent, 'eval', JSON.stringify(prompt));
    assert.equal(plan.autoSkills.includes('eval'), false, JSON.stringify(prompt));
    assert.equal(plan.commands?.some((command) => command.includes('suite.mjs')) ?? false, false, JSON.stringify(prompt));
    const planned = route('Plan an eval for SQL');
    assertPlanCommand(reassessPlan(planned, { corrections: [prompt] }), JSON.stringify(prompt));
  }
  assert.equal(route('eval(source)').intent === 'eval', false);
  assert.equal(route('eval worksheet generation').evalMode, 'run');
});
