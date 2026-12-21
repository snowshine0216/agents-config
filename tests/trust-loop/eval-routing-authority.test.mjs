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

test('conditional or questioned implement statements stay on plan', () => {
  for (const prompt of [
    'Implement an eval only after I approve',
    'Implement an eval? I am asking for clarification',
    'Implement an eval only if I approve',
  ]) assertPlanCommand(route(prompt), prompt);
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(route('Please implement an eval').writesAllowed, false);
  assert.equal(reassessPlan(route('Please implement an eval'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(route('How do I implement an eval?').evalMode, 'run');
});

test('file-change and add-file revocations drop approved implement writes', () => {
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  for (const correction of ['Do not make any file changes', '不要添加文件']) {
    const next = reassessPlan(approved, { corrections: [correction] });
    assert.equal(next.intent, 'eval', correction);
    assert.equal(next.evalMode, 'plan', correction);
    assert.equal(next.writesAllowed, false, correction);
    assert.ok(next.commands.some((command) => command.includes('--mode plan')), correction);
    assert.equal(next.commands.some((command) => command.includes('--mode implement')), false, correction);
    assert.equal(next.commands.some((command) => command.includes('--mode run')), false, correction);
  }
});

test('conditional or Chinese refused run text does not launch run', () => {
  const planned = route('Plan an eval for SQL');
  const next = reassessPlan(planned, { corrections: ['Run eval after I approve'] });
  assert.equal(next.intent, 'eval');
  assert.equal(next.evalMode, 'plan');
  assert.equal(next.writesAllowed, false);
  assert.ok(next.commands.some((command) => command.includes('--mode plan')));
  assert.equal(next.commands.some((command) => command.includes('--mode run')), false);
  const intake = route('不要运行评测');
  assert.equal(intake.intent, 'eval');
  assert.equal(intake.evalMode, 'plan');
  assert.equal(intake.writesAllowed, false);
  assert.ok(intake.commands.some((command) => command.includes('--mode plan')));
  assert.equal(intake.commands.some((command) => command.includes('--mode run')), false);
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
  assert.equal(route('eval worksheet generation').evalMode, 'run');
});

test('German quoted eval text with an English closing quote stays off the eval route', () => {
  const plan = route('Show „eval SQL”');
  assert.notEqual(plan.intent, 'eval');
  assert.equal(plan.autoSkills.includes('eval'), false);
  assert.notEqual(route('Show „eval SQL“').intent, 'eval');
  assert.equal(route('eval worksheet generation').intent, 'eval');
  assert.equal(route('$eval worksheet generation').intent, 'eval');
});

test('only-if run authority does not promote a plan or launch run', () => {
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval only if I approve'] }), 'Run eval only if I approve');
  assertPlanCommand(route('Run eval only if I approve'), 'intake only if');
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
});

test('standalone file-change and run revocations keep the suite command on plan', () => {
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assertPlanCommand(reassessPlan(approved, { corrections: ['No file changes'] }), 'No file changes');
  const running = route('Run eval for SQL');
  for (const correction of ['Do not run', '不要运行']) {
    assertPlanCommand(reassessPlan(running, { corrections: [correction] }), correction);
  }
  assert.equal(route('eval worksheet generation').evalMode, 'run');
});

test('mixed German and English quoted eval text stays off the eval route', () => {
  const plan = route('Show „eval SQL“ and “eval SQL”');
  assert.notEqual(plan.intent, 'eval');
  assert.equal(plan.autoSkills.includes('eval'), false);
  assert.equal(plan.commands?.some((command) => command.includes('suite.mjs')) ?? false, false);
  assert.equal(route('eval worksheet generation').intent, 'eval');
});

test('if-approved authority does not grant implement writes or promote run', () => {
  assertPlanCommand(route('Implement an eval if approved'), 'Implement an eval if approved');
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval if approved'] }), 'Run eval if approved');
  assertPlanCommand(route('Run eval if approved'), 'intake if approved');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
});

test('questioned only-if implement and $eval run stay on plan', () => {
  assertPlanCommand(route('Implement an eval only if I approve?'), 'Implement an eval only if I approve?');
  assertPlanCommand(route('Run $eval only if I approve'), 'Run $eval only if I approve');
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run $eval only if I approve'] }), 'plan then $eval only if');
  assert.equal(route('How do I implement an eval?').evalMode, 'run');
  assert.equal(route('$eval worksheet generation').evalMode, 'run');
});

test('standalone execute revocations keep the suite command on plan', () => {
  const running = route('Run eval for SQL');
  for (const correction of ['Do not execute', '不要执行']) {
    assertPlanCommand(reassessPlan(running, { corrections: [correction] }), correction);
  }
  assert.equal(route('eval worksheet generation').evalMode, 'run');
});

test('once-approved authority does not grant implement writes or promote run', () => {
  assertPlanCommand(route('Implement an eval once approved'), 'Implement an eval once approved');
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval once approved'] }), 'Run eval once approved');
  assertPlanCommand(route('Run eval once approved'), 'intake once approved');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
});

test('article run directives with only-if authority stay on plan', () => {
  assertPlanCommand(route('Run an eval only if I approve'), 'Run an eval only if I approve');
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run an eval only if I approve'] }), 'plan then an eval only if');
  assert.equal(route('Run an eval for SQL').evalMode, 'run');
  assert.equal(route('eval worksheet generation').evalMode, 'run');
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
});

test('standalone conditional authority drops approved implement writes', () => {
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assertPlanCommand(reassessPlan(approved, { corrections: ['Only if I approve'] }), 'Only if I approve');
  assert.equal(approved.writesAllowed, true);
  assert.equal(reassessPlan(route('Plan an eval for SQL'), { approveImplementation: true }).evalMode, 'implement');
});

test('execute revocations override supplied eval implement mode', () => {
  for (const prompt of ['Do not execute', '不要执行']) {
    assertPlanCommand(route(prompt, { intent: 'eval', evalMode: 'implement' }), prompt);
  }
  assert.equal(route('Only run the eval for SQL', { evalMode: 'implement' }).evalMode, 'plan');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
});

test('standalone planning and authorization restrictions drop implement writes', () => {
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  for (const prompt of ['Run is not authorized', 'Plan first']) {
    assertPlanCommand(route(prompt, { intent: 'eval', evalMode: 'implement' }), `intake ${prompt}`);
    assertPlanCommand(reassessPlan(approved, { corrections: [prompt] }), `reassess ${prompt}`);
  }
  assert.equal(approved.writesAllowed, true);
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
});

test('after-my-approval authority does not grant implement writes or promote run', () => {
  assertPlanCommand(route('Implement an eval after my approval'), 'Implement an eval after my approval');
  assertPlanCommand(route('请在我批准后实现评测'), '请在我批准后实现评测');
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: ['Run eval after my approval'] }), 'Run eval after my approval');
  assertPlanCommand(route('Run eval after my approval'), 'intake after my approval');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
  assert.equal(route('实现一个评测').writesAllowed, false);
  assert.equal(reassessPlan(route('实现一个评测'), { approveImplementation: true }).writesAllowed, true);
});
