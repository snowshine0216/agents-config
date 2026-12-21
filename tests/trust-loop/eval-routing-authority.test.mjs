import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveWorkflowPlan, reassessPlan } from '../../scripts/trust-loop/routing.mjs';

const route = (prompt, extra = {}) => deriveWorkflowPlan({ prompt, ...extra });

test('conditional or questioned implement statements stay read-only', () => {
  for (const prompt of ['Implement an eval only after I approve', 'Implement an eval? I am asking for clarification']) {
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
