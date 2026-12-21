// Round-36 review findings: stale merged commands, approval phrasings, implement targets, JS witnesses, scaling.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { deriveWorkflowPlan, reassessPlan } from '../../scripts/trust-loop/routing.mjs';
import { classifyEvalRequest } from '../../scripts/trust-loop/eval-classify.mjs';

const route = (prompt, extra = {}) => deriveWorkflowPlan({ prompt, ...extra });
const cmds = (plan) => (plan.commands ?? []).join(' ');
const assertNoRunOrWrite = (plan, label) => {
  assert.equal(plan.writesAllowed === true, false, label);
  assert.equal(/--mode (?:run|implement)/.test(cmds(plan)), false, label);
};
const assertPlan = (plan, label) => {
  assert.equal(plan.intent, 'eval', label);
  assert.equal(plan.evalMode, 'plan', label);
  assert.match(cmds(plan), /--mode plan/, label);
  assertNoRunOrWrite(plan, label);
};
const offRoute = (plan, label) => {
  assert.notEqual(plan.intent, 'eval', label);
  assert.equal(plan.commands?.some((c) => c.includes('suite.mjs')) ?? false, false, label);
};
const compiles = (source) => { new vm.Script(source); return source; };

test('R1 a merged non-eval plan cannot keep a stale run command after an approval hold', () => {
  const run = reassessPlan(route('Fix bug'), { corrections: ['Run eval'] });
  const held = reassessPlan(run, { corrections: ['Wait for approval'] });
  assertNoRunOrWrite(held, 'held');
  assert.equal(held.intent, 'eval');
  assert.equal(held.evalMode, 'plan');
  assertNoRunOrWrite(reassessPlan(run, { corrections: ['Stay in plan mode'] }), 'stay');
  assert.equal(run.intent, 'eval');
});

const APPROVALS = [
  'Run eval. 等待工程部门经理和产品部门负责人共同同意',
  'Run eval. Wait for _approval_',
  'Run eval. Wait for _permission_',
  'Run eval. Wait for *approval*',
  'Run eval. Wait for sign\u2011off',
  'Run eval. Wait for sign\u2013off',
  'Run eval. Wait for signoff',
];
test('R2 unquoted approval conditions hold at plan at intake and as corrections', () => {
  for (const prompt of APPROVALS) {
    assertPlan(route(prompt), prompt);
    assertPlan(reassessPlan(route('Run eval for SQL'), { corrections: [prompt] }), `correction ${prompt}`);
  }
  assert.equal(route('Run eval for "approval prediction"').evalMode, 'run');
  assert.equal(route('Run eval for travel planning').evalMode, 'run');
});

test('R3 implement targets containing question words start in plan, never implement', () => {
  for (const prompt of ['Implement an eval for detecting when a user should escalate', 'Implement an eval for what users want']) {
    assertPlan(route(prompt), prompt);
  }
  const how = route('How do I implement an eval?');
  assert.equal(how.writesAllowed === true, false);
  assert.equal(/--mode implement/.test(cmds(how)), false);
});

const JS_WITNESSES = [
  'const f = eval; /* " */ eval(source); /* " */',
  'const f = eval; `result: ${eval(source)}`',
  'eval <!-- note\n(source)',
  'obj.if(")") / /[//]/.test(s); eval ?. (source)',
  'for (const x of /[//]/.exec(s)) eval ?. (source)',
  'eval(source)',
];
test('R4 valid JavaScript calls stay off the eval route at intake and as corrections', () => {
  for (const prompt of JS_WITNESSES) {
    compiles(prompt);
    assert.equal(classifyEvalRequest(prompt), null, prompt);
    offRoute(route(prompt), prompt);
    assertPlan(reassessPlan(route('Plan an eval for SQL'), { corrections: [prompt] }), `correction ${prompt}`);
  }
  for (const bare of ['eval', 'evals', '$eval']) compiles(bare);
  assert.equal(route('eval').intent, 'eval');
  assert.equal(route('Plan an eval for detecting "eval(source)"').evalMode, 'plan');
  assert.equal(route('Run eval for "eval(source)" detection').evalMode, 'run');
});

test('R5 supplied eval intent does not bypass the JavaScript exclusion', () => {
  for (const prompt of JS_WITNESSES) offRoute(route(prompt, { intent: 'eval' }), prompt);
  const structured = route('', { intent: 'eval', evalMode: 'run' });
  assert.equal(structured.intent, 'eval');
  assert.equal(structured.evalMode, 'run');
  const planned = reassessPlan(route('Plan an eval for SQL'), { approveImplementation: true });
  assert.equal(planned.evalMode, 'implement');
});

const timed = (fn) => { const t = process.hrtime.bigint(); fn(); return Number(process.hrtime.bigint() - t) / 1e6; };
test('R6 comment and quote scanning stays linear on adversarial input', () => {
  const inputs = [
    'eval /* '.repeat(8000) + '*/ /* '.repeat(8000) + '*/',
    'eval // '.repeat(16000) + '\n/* */'.repeat(16000),
    '„x“'.repeat(16000) + ' eval',
    'eval '.repeat(40000),
    'eval(x) /* " '.repeat(20000),
    'eval(x);\n'.repeat(60000),
    'Run eval for "x" and eval(y) then '.repeat(20000),
  ];
  for (const input of inputs) {
    const ms = timed(() => classifyEvalRequest(input));
    assert.ok(ms < 1000, `${input.slice(0, 12)} took ${ms} ms`);
  }
});
