import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveWorkflowPlan, reassessPlan } from '../../scripts/trust-loop/routing.mjs';

const route = (prompt) => deriveWorkflowPlan({ prompt });

test('quoted Chinese eval text and 评测 report filenames do not launch eval', () => {
  for (const prompt of [
    '\u201c\u8bc4\u6d4b\u4e00\u4e0b\u8fd9\u4e2a\u529f\u80fd\u201d',
    '"\u8bc4\u6d4b\u4e00\u4e0b\u8fd9\u4e2a\u529f\u80fd"',
    '\u8bc4\u6d4b\u62a5\u544a.md',
    'Open \u8bc4\u6d4b\u62a5\u544a.md',
  ]) {
    const plan = route(prompt);
    assert.notEqual(plan.intent, 'eval', prompt);
    assert.equal(plan.autoSkills.includes('eval'), false, prompt);
  }
});

test('please-explain implement questions stay read-only', () => {
  const plan = route('Please explain how to implement an eval');
  assert.equal(plan.intent, 'eval');
  assert.equal(plan.evalMode, 'run');
  assert.equal(plan.writesAllowed, false);
  assert.equal(plan.stopBeforeCode, true);
});

test('explicit $eval still routes when the prompt names eval.js', () => {
  const plan = route('$eval src/eval.js');
  assert.equal(plan.intent, 'eval');
  assert.equal(plan.evalMode, 'run');
  assert.ok(plan.autoSkills.includes('eval'));
  assert.equal(route('src/eval.js').intent === 'eval', false);
});

test('a plan-eval correction drops implement writes and the implement command', () => {
  const impl = route('Implement an eval for my SQL generator. Catch wrong joins.');
  const next = reassessPlan(impl, { corrections: ['Plan an eval instead'] });
  assert.equal(next.intent, 'eval');
  assert.equal(next.evalMode, 'plan');
  assert.equal(next.writesAllowed, false);
  assert.equal(next.stopBeforeCode, true);
  assert.ok(next.commands.some((command) => command.includes('--mode plan')));
  assert.equal(next.commands.some((command) => command.includes('--mode implement')), false);
});

test('approving an eval plan switches the command to implement', () => {
  const planned = route('Plan an eval for my SQL generator');
  const approved = reassessPlan(planned, { approveImplementation: true });
  assert.equal(approved.evalMode, 'implement');
  assert.equal(approved.writesAllowed, true);
  assert.ok(approved.commands.some((command) => command.includes('--mode implement')));
  assert.equal(approved.commands.some((command) => command.includes('--mode plan')), false);
});

test('should-implement questions and quoted implement examples stay read-only', () => {
  for (const prompt of [
    'Should I implement an eval?',
    '`Implement an eval for my SQL generator`',
  ]) {
    const plan = route(prompt);
    assert.notEqual(plan.writesAllowed, true, prompt);
    assert.notEqual(plan.evalMode, 'implement', prompt);
  }
});

test('a quoted $eval example does not launch the eval route', () => {
  const plan = route('Print "run $eval worksheet generation"');
  assert.notEqual(plan.intent, 'eval');
  assert.equal(plan.autoSkills.includes('eval'), false);
  assert.equal(route('$eval worksheet generation').intent, 'eval');
});

test('the eval route names a project-aware native suite command', () => {
  const plan = route('eval worksheet generation');
  assert.equal(plan.intent, 'eval');
  assert.ok(Array.isArray(plan.commands));
  assert.ok(plan.commands.some((command) => command.includes('scripts/eval/suite.mjs')));
  assert.ok(plan.commands.some((command) => command.includes('--project .')));
  assert.equal(plan.commands.some((command) => command.startsWith('node scripts/eval/suite.mjs')), false);
});

test('a run-eval correction drops implement writes and the implement command', () => {
  const impl = reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true });
  assert.equal(impl.evalMode, 'implement');
  const next = reassessPlan(impl, { corrections: ['Run the existing eval instead'] });
  assert.equal(next.intent, 'eval');
  assert.equal(next.evalMode, 'plan');
  assert.equal(next.writesAllowed, false);
  assert.equal(next.stopBeforeCode, true);
  assert.ok(next.commands.some((command) => command.includes('--mode plan')));
  assert.equal(next.commands.some((command) => command.includes('--mode implement')), false);
});

test('questions, negated implement, quoted $eval, and absolute evaluate paths stay read-only', () => {
  const question = route('是否要实现一个评测？');
  assert.equal(question.intent, 'eval');
  assert.notEqual(question.evalMode, 'implement');
  assert.equal(question.writesAllowed, false);

  const negated = route('I did not implement an eval for SQL');
  assert.notEqual(negated.writesAllowed, true);
  assert.notEqual(negated.evalMode, 'implement');

  for (const prompt of [
    'Print ``run $eval worksheet generation``',
    '`` $eval worksheet generation ``',
    '/tmp/evaluate.md',
    'Open /tmp/evaluate.md',
  ]) {
    const plan = route(prompt);
    assert.notEqual(plan.intent, 'eval', prompt);
    assert.equal(plan.autoSkills.includes('eval'), false, prompt);
  }
  assert.equal(route('$eval worksheet generation').intent, 'eval');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
});

test('status and declined implement statements stay read-only', () => {
  for (const prompt of [
    'I decided not to implement an eval',
    'I am implementing an eval',
  ]) {
    const plan = route(prompt);
    assert.notEqual(plan.writesAllowed, true, prompt);
    assert.notEqual(plan.evalMode, 'implement', prompt);
  }
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
});

test('a run-only correction drops implement writes and the implement command', () => {
  const impl = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assert.equal(impl.evalMode, 'implement');
  const next = reassessPlan(impl, { corrections: ['Run only, no edits'] });
  assert.equal(next.intent, 'eval');
  assert.equal(next.evalMode, 'plan');
  assert.equal(next.writesAllowed, false);
  assert.equal(next.stopBeforeCode, true);
  assert.ok(next.commands.some((command) => command.includes('--mode plan')));
  assert.equal(next.commands.some((command) => command.includes('--mode implement')), false);
});

test('prefixed evaluate filenames stay off eval while quoted eval names keep the route', () => {
  for (const prompt of ['Open /tmp/foo-evaluate.md', '/tmp/foo-evaluate.md']) {
    const plan = route(prompt);
    assert.notEqual(plan.intent, 'eval', prompt);
    assert.equal(plan.autoSkills.includes('eval'), false, prompt);
  }
  const quotedName = route('Run the eval for "eval SQL"');
  assert.equal(quotedName.intent, 'eval');
  assert.equal(quotedName.evalMode, 'run');
  assert.equal(quotedName.writesAllowed, false);
  assert.equal(route('eval eval-report.md').intent, 'eval');
});

test('cannot, Chinese write refusals, and implement filenames stay read-only', () => {
  for (const prompt of [
    'I cannot implement an eval',
    '不要编写评测',
    'Run the eval for implement-eval.md',
  ]) {
    const plan = route(prompt);
    assert.notEqual(plan.writesAllowed, true, prompt);
    assert.notEqual(plan.evalMode, 'implement', prompt);
  }
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
});

test('only-run and do-not-edit corrections drop implement writes', () => {
  const impl = route('Implement an eval for SQL');
  for (const correction of ['Only run it', 'Do not edit anything']) {
    const next = reassessPlan(impl, { corrections: [correction] });
    assert.equal(next.intent, 'eval', correction);
    assert.notEqual(next.evalMode, 'implement', correction);
    assert.equal(next.writesAllowed, false, correction);
    assert.equal(next.stopBeforeCode, true, correction);
    assert.equal(next.commands.some((command) => command.includes('--mode implement')), false, correction);
  }
});
