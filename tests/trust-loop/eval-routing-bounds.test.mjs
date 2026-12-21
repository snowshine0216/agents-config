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

test('a plan-eval correction drops implement writes', () => {
  const impl = route('Implement an eval for my SQL generator. Catch wrong joins.');
  const next = reassessPlan(impl, { corrections: ['Plan an eval instead'] });
  assert.equal(next.intent, 'eval');
  assert.equal(next.evalMode, 'plan');
  assert.equal(next.writesAllowed, false);
  assert.equal(next.stopBeforeCode, true);
});

test('the eval route names the native disposable suite command', () => {
  const plan = route('eval worksheet generation');
  assert.equal(plan.intent, 'eval');
  assert.ok(Array.isArray(plan.commands));
  assert.ok(plan.commands.some((command) => command.includes('scripts/eval/suite.mjs')));
});
