import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { deriveWorkflowPlan, reassessPlan } from '../../scripts/trust-loop/routing.mjs';

const route = (prompt, extra = {}) => deriveWorkflowPlan({ prompt, ...extra });
const approve = (plan) => reassessPlan(plan, { approveImplementation: true });

const assertPlanCommand = (plan, label) => {
  assert.equal(plan.intent, 'eval', label);
  assert.equal(plan.evalMode, 'plan', label);
  assert.equal(plan.writesAllowed, false, label);
  assert.equal(plan.stopBeforeCode, true, label);
  assert.deepEqual(plan.commands, ['node ~/.agents/scripts/eval/suite.mjs --mode plan --project .'], label);
};

const assertOffEval = (plan, label) => {
  assert.notEqual(plan.intent, 'eval', label);
  assert.equal(plan.autoSkills.includes('eval'), false, label);
  assert.equal(plan.commands?.some((command) => command.includes('suite.mjs')) ?? false, false, label);
};

const LONG_WAIT = 'Wait for the engineering manager’s and the product owner’s approval';

test('prompt text alone never grants eval writes', () => {
  const prompts = ['Implement an eval for my SQL generator. Catch wrong joins.', 'Please implement an eval', '实现一个评测',
    `Implement an eval. ${LONG_WAIT}`, 'Implement an eval for the pending approvals dashboard'];
  for (const prompt of prompts) assertPlanCommand(route(prompt), prompt);
  assertPlanCommand(route('Add wrong-join cases', { intent: 'eval', evalMode: 'implement' }), 'supplied implement with text');
  assert.equal(route('', { intent: 'eval', evalMode: 'implement' }).writesAllowed, true);
});

test('writes need a text-free approval, and any later text drops them', () => {
  const asked = route('Implement an eval for my SQL generator. Catch wrong joins.');
  const approved = approve(asked);
  assert.equal(approved.evalMode, 'implement');
  assert.equal(approved.writesAllowed, true);
  assert.equal(reassessPlan(approved, {}).writesAllowed, true);
  assertPlanCommand(reassessPlan(asked, { approveImplementation: true, corrections: ['Add wrong-join cases'] }), 'approval with text');
  for (const text of [LONG_WAIT, 'Add wrong-join cases', 'Looks good', 'Pending both approvals']) {
    assertPlanCommand(reassessPlan(approved, { corrections: [text] }), `approved then ${text}`);
  }
  assert.equal(approve(reassessPlan(approved, { corrections: ['Add wrong-join cases'] })).writesAllowed, true);
});

test('any unquoted approval word holds run at plan; quoted targets still run', () => {
  const held = [`Run eval. ${LONG_WAIT}`, 'Run eval for pending approvals dashboard ranking',
    'Run eval for approval prediction', 'Run eval. Sign-off from legal first', '运行评测，需要审批'];
  const planned = route('Plan an eval for SQL');
  for (const prompt of held) {
    assertPlanCommand(route(prompt), prompt);
    assertPlanCommand(reassessPlan(planned, { corrections: [prompt] }), `plan then ${prompt}`);
  }
  for (const prompt of ['Run eval for "pending approvals dashboard" ranking', 'Run eval for travel planning', 'eval worksheet generation']) {
    assert.equal(route(prompt).evalMode, 'run', prompt);
  }
});

test('any eval call outside prose quotes stays off the eval route', () => {
  const prompts = [
    'obj.if(")") / /[//]/.test(s); eval ?. (source)',
    'obj?.if(")") / /[//]/.test(s); eval ?. (source)',
    'for (const x of /[//]/.exec(s)) eval ?. (source)',
    'if (/[)]/.test(s)) /[//]/.test(s); eval ?. (source)',
    'if /* check */ (ready /* ) */) /[//]/.test(s); eval ?. (source)',
    'eval /* " */ (source) /* " */',
    '((eval))(source)',
    'eval\n// note\n(source)',
  ];
  const planned = route('Plan an eval for SQL');
  for (const prompt of prompts) {
    assert.doesNotThrow(() => new vm.Script(prompt), prompt);
    assertOffEval(route(prompt), prompt);
    assertPlanCommand(reassessPlan(planned, { corrections: [prompt] }), `plan then ${prompt}`);
  }
  assert.equal(route('Plan an eval for detecting "eval(source) // comment"').evalMode, 'plan');
  assert.equal(route('Run eval for "eval(source)" detection').evalMode, 'run');
});

test('unclosed comments after repeated eval words stay linear', () => {
  for (const unit of ['eval /* ', 'eval // ']) {
    const started = performance.now();
    route(unit.repeat(16000));
    assert.ok(performance.now() - started < 1000, `${unit} x16000`);
  }
});
