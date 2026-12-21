import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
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

const assertOffEval = (plan, label) => {
  assert.notEqual(plan.intent, 'eval', label);
  assert.equal(plan.autoSkills.includes('eval'), false, label);
  assert.equal(plan.commands?.some((command) => command.includes('suite.mjs')) ?? false, false, label);
};

test('punctuated pending approval stays on plan', () => {
  const hold = 'Pending my explicit, written approval';
  assertPlanCommand(route(`Implement an eval. ${hold}`), `Implement an eval. ${hold}`);
  assertPlanCommand(route(`Run eval. ${hold}`), `Run eval. ${hold}`);
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  assertPlanCommand(reassessPlan(approved, { corrections: [hold] }), hold);
  const planned = route('Plan an eval for SQL');
  assertPlanCommand(reassessPlan(planned, { corrections: [`Run eval. ${hold}`] }), `plan then ${hold}`);
  assertPlanCommand(route(hold, { intent: 'eval', evalMode: 'implement' }), `intake ${hold}`);
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(route('Run eval for "approval prediction"').evalMode, 'run');
  assertPlanCommand(route('Implement an eval. Pending my explicit approval'), 'Pending my explicit approval');
});

test('comment parentheses in control headers do not hide a following JavaScript eval call', () => {
  const prompts = [
    'if /* check */ (ready /* ) */) /[//]/.test(s); eval ?. (source)',
    'while /* check */ (ready /* ) */) /[//]/.test(s); eval ?. (source)',
    'for /* check */ (ready /* ) */;;) /[//]/.test(s); eval ?. (source)',
    'with /* check */ (ready /* ) */) /[//]/.test(s); eval ?. (source)',
    'if (ready /* ) */) /[//]/.test(s); eval ?. (source)',
    'if /* check */ (ready /* ( */) /[//]/.test(s); eval ?. (source)',
  ];
  const planned = route('Plan an eval for SQL');
  for (const prompt of prompts) {
    assertOffEval(route(prompt), prompt);
    assertPlanCommand(reassessPlan(planned, { corrections: [prompt] }), prompt);
  }
  assert.equal(route('if /* check */ (ready) /[//]/.test(s); eval ?. (source)').intent === 'eval', false);
  assert.equal(route('eval worksheet generation').evalMode, 'run');
  assert.equal(route('Plan an eval for detecting "eval(source) // comment"').evalMode, 'plan');
});

test('long and plural pending approval holds stay on plan at intake and reassessment', () => {
  const holds = [
    'Pending the engineering manager’s and the product owner’s approval',
    'Pending both approvals',
    'Pending sign-off and final approval from the security, legal, compliance and platform teams',
  ];
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  const planned = route('Plan an eval for SQL');
  for (const hold of holds) {
    assertPlanCommand(route(`Implement an eval. ${hold}`), `Implement an eval. ${hold}`);
    assertPlanCommand(route(`Run eval. ${hold}`), `Run eval. ${hold}`);
    assertPlanCommand(reassessPlan(approved, { corrections: [hold] }), `approved then ${hold}`);
    assertPlanCommand(reassessPlan(planned, { corrections: [`Run eval. ${hold}`] }), `plan then ${hold}`);
  }
  assert.equal(route('Run eval for "approval prediction"').evalMode, 'run');
  assert.equal(route('Run eval for "approvals dashboard" ranking').evalMode, 'run');
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
});

test('regex and string parentheses in control headers do not hide a following JavaScript eval call', () => {
  const prompts = [
    'if (/[)]/.test(s)) /[//]/.test(s); eval ?. (source)',
    'while (/[)]/.test(s)) /[//]/.test(s); eval ?. (source)',
    'for (/[)]/.test(s);;) /[//]/.test(s); eval ?. (source)',
    'with (/[)]/.test(s)) /[//]/.test(s); eval ?. (source)',
    'if (/\\)/.test(s)) /[//]/.test(s); eval ?. (source)',
    'if (/[(]/.test(s)) /[//]/.test(s); eval ?. (source)',
    'if (ready === ")") /[//]/.test(s); $eval; eval ?. (source)',
    "if (ready === '(') /[//]/.test(s); $eval; eval ?. (source)",
  ];
  const planned = route('Plan an eval for SQL');
  for (const prompt of prompts) {
    assert.doesNotThrow(() => new vm.Script(prompt), prompt);
    assertOffEval(route(prompt), prompt);
    assertPlanCommand(reassessPlan(planned, { corrections: [prompt] }), prompt);
  }
  assert.equal(route('Plan an eval for detecting "eval(source) // comment"').evalMode, 'plan');
  assert.equal(route('eval worksheet generation').evalMode, 'run');
});
