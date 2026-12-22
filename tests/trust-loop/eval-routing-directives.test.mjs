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
  assert.equal(route('写一个评测').writesAllowed, false);
  assert.equal(reassessPlan(route('写一个评测'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(route('实现一个评测').writesAllowed, false);
  assert.equal(reassessPlan(route('实现一个评测'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(route('编写评测').writesAllowed, false);
  assert.equal(reassessPlan(route('编写评测'), { approveImplementation: true }).writesAllowed, true);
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

test('Chinese forbidden implement statements stay read-only', () => {
  const plan = route('实现评测是禁止的');
  assert.equal(plan.intent, 'eval');
  assert.notEqual(plan.evalMode, 'implement');
  assert.equal(plan.writesAllowed, false);
  assert.equal(plan.stopBeforeCode, true);
  assert.equal(plan.commands.some((command) => command.includes('--mode implement')), false);
  assert.equal(route('实现一个评测').writesAllowed, false);
  assert.equal(reassessPlan(route('实现一个评测'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(route('编写评测').writesAllowed, false);
  assert.equal(reassessPlan(route('编写评测'), { approveImplementation: true }).writesAllowed, true);
});

test('touch and add-file revocations drop approved implement writes', () => {
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  for (const correction of ['Do not touch any files', '不要新增文件']) {
    const next = reassessPlan(approved, { corrections: [correction] });
    assert.equal(next.intent, 'eval', correction);
    assert.equal(next.evalMode, 'plan', correction);
    assert.equal(next.writesAllowed, false, correction);
    assert.ok(next.commands.some((command) => command.includes('--mode plan')), correction);
    assert.equal(next.commands.some((command) => command.includes('--mode implement')), false, correction);
    assert.equal(next.commands.some((command) => command.includes('--mode run')), false, correction);
  }
});

test('unauthorized or mid-sentence questioned run text keeps a plan on plan', () => {
  const planned = route('Plan an eval for SQL');
  for (const correction of ['Run eval is not authorized', 'Run eval? I am asking for clarification']) {
    const next = reassessPlan(planned, { corrections: [correction] });
    assert.equal(next.intent, 'eval', correction);
    assert.equal(next.evalMode, 'plan', correction);
    assert.equal(next.writesAllowed, false, correction);
    assert.ok(next.commands.some((command) => command.includes('--mode plan')), correction);
    assert.equal(next.commands.some((command) => command.includes('--mode run')), false, correction);
  }
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
});

test('single-guillemet quoted eval text stays off the eval route', () => {
  const plan = route('Show ‹eval SQL›');
  assert.notEqual(plan.intent, 'eval');
  assert.equal(plan.autoSkills.includes('eval'), false);
  assert.equal(route('eval worksheet generation').intent, 'eval');
  assert.equal(route('$eval worksheet generation').intent, 'eval');
});

test('unauthorized implement statements stay read-only', () => {
  for (const prompt of ['Implement an eval is not authorized', '实现评测未获授权']) {
    const plan = route(prompt);
    assert.equal(plan.intent, 'eval', prompt);
    assert.notEqual(plan.evalMode, 'implement', prompt);
    assert.equal(plan.writesAllowed, false, prompt);
    assert.equal(plan.stopBeforeCode, true, prompt);
    assert.equal(plan.commands.some((command) => command.includes('--mode implement')), false, prompt);
  }
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(route('实现一个评测').writesAllowed, false);
  assert.equal(reassessPlan(route('实现一个评测'), { approveImplementation: true }).writesAllowed, true);
});

test('add and new-file revocations drop approved implement writes', () => {
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  for (const correction of ['Do not add any files', '不要新建文件']) {
    const next = reassessPlan(approved, { corrections: [correction] });
    assert.equal(next.intent, 'eval', correction);
    assert.equal(next.evalMode, 'plan', correction);
    assert.equal(next.writesAllowed, false, correction);
    assert.ok(next.commands.some((command) => command.includes('--mode plan')), correction);
    assert.equal(next.commands.some((command) => command.includes('--mode implement')), false, correction);
    assert.equal(next.commands.some((command) => command.includes('--mode run')), false, correction);
  }
});

test('unapproved or questioned run text does not launch run', () => {
  const planned = route('Plan an eval for SQL');
  for (const correction of ['Run eval only after I approve', 'Run eval is not approved']) {
    const next = reassessPlan(planned, { corrections: [correction] });
    assert.equal(next.intent, 'eval', correction);
    assert.equal(next.evalMode, 'plan', correction);
    assert.equal(next.writesAllowed, false, correction);
    assert.ok(next.commands.some((command) => command.includes('--mode plan')), correction);
    assert.equal(next.commands.some((command) => command.includes('--mode run')), false, correction);
  }
  const intake = route('Run eval? I am asking for clarification');
  assert.equal(intake.intent, 'eval');
  assert.equal(intake.evalMode, 'plan');
  assert.equal(intake.writesAllowed, false);
  assert.ok(intake.commands.some((command) => command.includes('--mode plan')));
  assert.equal(intake.commands.some((command) => command.includes('--mode run')), false);
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
  assert.equal(route('eval worksheet generation').evalMode, 'run');
  assert.equal(route('How do I implement an eval?').evalMode, 'run');
});

test('German quoted eval text stays off the eval route', () => {
  const plan = route('Show „eval SQL“');
  assert.notEqual(plan.intent, 'eval');
  assert.equal(plan.autoSkills.includes('eval'), false);
  assert.equal(route('eval worksheet generation').intent, 'eval');
  assert.equal(route('$eval worksheet generation').intent, 'eval');
});
