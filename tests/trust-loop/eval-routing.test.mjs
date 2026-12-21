import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveWorkflowPlan, reassessPlan, validatePlanPolicy } from '../../scripts/trust-loop/routing.mjs';

const FEATURE_SKILLS = ['spec-driven-development', 'planning-and-task-breakdown', 'incremental-implementation'];

const route = (prompt) => deriveWorkflowPlan({ prompt });

const assertEvalRoute = (prompt, mode) => {
  const plan = route(prompt);
  assert.equal(plan.intent, 'eval', prompt);
  assert.equal(plan.evalMode, mode, prompt);
  assert.ok(plan.autoSkills.includes('eval'), prompt);
  for (const skill of FEATURE_SKILLS) assert.equal(plan.autoSkills.includes(skill), false, `${skill} for ${prompt}`);
  assert.equal(plan.allowPaidCalls, false, prompt);
  assert.equal(validatePlanPolicy(plan).ok, true, prompt);
  return plan;
};

test('the four observed eval misses select the eval route instead of feature work', () => {
  assertEvalRoute('eval', 'clarify');
  assertEvalRoute('eval the SQL generator', 'run');
  assertEvalRoute('eval worksheet generation', 'run');
  assertEvalRoute('eval AGENTS.md, CLAUDE.md and GEMINI.md', 'run');
});

test('Chinese and explicit $eval invocations select the eval route', () => {
  assertEvalRoute('评测一下', 'clarify');
  assertEvalRoute('评测 worksheet generation', 'run');
  assertEvalRoute('$eval worksheet generation', 'run');
  assertEvalRoute('evaluate the SQL generator', 'run');
});

test('plan and implement eval requests stay in eval mode with the matching write policy', () => {
  const planned = assertEvalRoute('Plan an eval for my SQL generator', 'plan');
  assert.equal(planned.stopBeforeCode, true);
  assert.equal(planned.writesAllowed, false);

  const asked = assertEvalRoute('Implement an eval for my SQL generator. Catch wrong joins.', 'plan');
  assert.equal(asked.stopBeforeCode, true);
  assert.equal(asked.writesAllowed, false);
  const impl = reassessPlan(asked, { approveImplementation: true });
  assert.equal(impl.evalMode, 'implement');
  assert.equal(impl.stopBeforeCode, false);
  assert.equal(impl.writesAllowed, true);
  assert.equal(impl.autoSkills.includes('incremental-implementation'), false);
});

test('run mode stays read-only apart from run artifacts', () => {
  const plan = assertEvalRoute('eval worksheet generation', 'run');
  assert.equal(plan.stopBeforeCode, true);
  assert.equal(plan.writesAllowed, false);
});

test('negative controls do not launch the eval route', () => {
  for (const prompt of [
    'Explain JavaScript eval()',
    'What does eval() do in this file?',
    'Rename eval.js to runner.js',
    'Run the quoted command "eval worksheet generation"',
    'Open src/eval.ts and fix the parser',
    'eval-report.md',
    'Open eval-report.md',
    'src/eval/report.md',
    '"EVAL worksheet generation"',
    "'EVAL worksheet generation'",
    'Run the quoted command "EVAL worksheet generation"',
    '"evaluate worksheet generation"',
    "'evaluate worksheet generation'",
    '\u201cevaluate worksheet generation\u201d',
    '\u2018evaluate worksheet generation\u2019',
    'evaluate.md',
    'Open evaluate.md',
    '\u8bc4\u6d4b.md',
    'Open \u8bc4\u6d4b.md',
  ]) {
    const plan = route(prompt);
    assert.notEqual(plan.intent, 'eval', prompt);
    assert.equal(plan.autoSkills.includes('eval'), false, prompt);
  }
});

test('evaluating an implementation stays read-only run mode', () => {
  for (const prompt of ['评测一下这个实现', '评测这个实现', 'evaluate this implementation', 'eval this implementation']) {
    const plan = assertEvalRoute(prompt, 'run');
    assert.equal(plan.stopBeforeCode, true, prompt);
    assert.equal(plan.writesAllowed, false, prompt);
  }
});

test('asking to implement an eval plans first and writes only after approval', () => {
  for (const prompt of ['实现一个评测', '编写评测', 'Implement an eval for my SQL generator. Catch wrong joins.']) {
    const plan = assertEvalRoute(prompt, 'plan');
    assert.equal(plan.writesAllowed, false, prompt);
    assert.equal(reassessPlan(plan, { approveImplementation: true }).writesAllowed, true, prompt);
  }
});

test('evaluating whether to implement a product change stays read-only', () => {
  const plan = assertEvalRoute('Evaluate whether to implement caching', 'run');
  assert.equal(plan.stopBeforeCode, true);
  assert.equal(plan.writesAllowed, false);
});

test('an eval request that names an eval file stays on the eval route', () => {
  const plan = assertEvalRoute('eval eval-report.md', 'run');
  assert.equal(plan.stopBeforeCode, true);
  assert.equal(plan.writesAllowed, false);
});

test('asking how to implement an eval stays read-only', () => {
  for (const prompt of ['Explain how to implement an eval', 'How do I implement an eval?']) {
    const plan = assertEvalRoute(prompt, 'run');
    assert.equal(plan.stopBeforeCode, true, prompt);
    assert.equal(plan.writesAllowed, false, prompt);
  }
});

test('a planning restriction still dominates an eval request', () => {
  const plan = route('Plan an eval for my SQL generator. Stop before coding.');
  assert.equal(plan.intent, 'plan-only');
  assert.equal(plan.stopBeforeCode, true);
  assert.equal(plan.autoSkills.includes('eval'), false);
});

test('approving an eval plan stays on the eval route instead of feature work', () => {
  const planned = route('Plan an eval for my SQL generator');
  const approved = reassessPlan(planned, { approveImplementation: true });
  assert.equal(approved.intent, 'eval');
  assert.equal(approved.evalMode, 'implement');
  assert.equal(approved.stopBeforeCode, false);
  assert.equal(approved.writesAllowed, true);
  assert.equal(approved.autoSkills.includes('eval'), true);
  for (const skill of FEATURE_SKILLS) assert.equal(approved.autoSkills.includes(skill), false, skill);
});

test('reassessing an unchanged implement eval plan keeps implement writes', () => {
  const impl = reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true });
  const next = reassessPlan(impl, { changedPaths: [] });
  assert.equal(next.intent, 'eval');
  assert.equal(next.evalMode, 'implement');
  assert.equal(next.stopBeforeCode, false);
  assert.equal(next.writesAllowed, true);
});

test('a disabled eval registration is not named by the shared route', () => {
  const plan = deriveWorkflowPlan({
    prompt: 'eval worksheet generation',
    repoCapabilities: { skillCatalog: { eval: { status: 'disabled' }, 'using-agent-skills': { status: 'auto' } } },
  });
  assert.equal(plan.intent, 'eval');
  assert.equal(plan.autoSkills.includes('eval'), false);
  assert.ok(plan.skillRejections.some((row) => row.name === 'eval' && row.reason === 'disabled'));
});

test('a hidden manual eval registration is still named by the shared eval route', () => {
  const plan = deriveWorkflowPlan({
    prompt: 'eval worksheet generation',
    repoCapabilities: { skillCatalog: { eval: { status: 'manual' }, 'using-agent-skills': { status: 'auto' } } },
  });
  assert.equal(plan.intent, 'eval');
  assert.equal(plan.autoSkills.includes('eval'), true);
});

test('reassessment drops a newly disabled eval registration', () => {
  const initial = route('eval worksheet generation');
  const next = reassessPlan(initial, {
    repoCapabilities: { skillCatalog: { eval: { status: 'disabled' }, 'using-agent-skills': { status: 'auto' } } },
  });
  assert.equal(next.intent, 'eval');
  assert.equal(next.autoSkills.includes('eval'), false);
  assert.ok(next.skillRejections.some((row) => row.name === 'eval' && row.reason === 'disabled'));
});

test('an unapproved plan-only stop survives a correction that mentions implementing an eval', () => {
  const planOnly = deriveWorkflowPlan({ prompt: 'Plan only for a new UI. Stop before coding.' });
  const next = reassessPlan(planOnly, { corrections: ['Implement an eval'] });
  assert.equal(next.intent, 'plan-only');
  assert.equal(next.stopBeforeCode, true);
  assert.notEqual(next.writesAllowed, true);
  assert.equal(next.autoSkills.includes('incremental-implementation'), false);
});

test('a plan-only correction stops writes on an implement eval', () => {
  const impl = route('Implement an eval for my SQL generator. Catch wrong joins.');
  const next = reassessPlan(impl, { corrections: ['Plan only'] });
  assert.equal(next.intent, 'eval');
  assert.equal(next.stopBeforeCode, true);
  assert.equal(next.writesAllowed, false);
});

test('a later reassessment without a catalog keeps a disabled eval rejected', () => {
  const initial = route('eval worksheet generation');
  const disabled = reassessPlan(initial, {
    repoCapabilities: { skillCatalog: { eval: { status: 'disabled' }, 'using-agent-skills': { status: 'auto' } } },
  });
  const next = reassessPlan(disabled, {});
  assert.equal(next.intent, 'eval');
  assert.equal(next.autoSkills.includes('eval'), false);
  assert.ok(next.skillRejections.some((row) => row.name === 'eval' && row.reason === 'disabled'));
});
