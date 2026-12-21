import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveWorkflowPlan, reassessPlan } from '../../scripts/trust-loop/routing.mjs';

const route = (prompt, extra = {}) => deriveWorkflowPlan({ prompt, ...extra });

test('lack of approval to implement an eval stays read-only', () => {
  const plan = route('We lack approval to implement an eval');
  assert.equal(plan.intent, 'eval');
  assert.notEqual(plan.evalMode, 'implement');
  assert.equal(plan.writesAllowed, false);
  assert.equal(plan.stopBeforeCode, true);
  assert.equal(plan.commands.some((command) => command.includes('--mode implement')), false);
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
  assert.equal(route('Please implement an eval').writesAllowed, false);
  assert.equal(reassessPlan(route('Please implement an eval'), { approveImplementation: true }).writesAllowed, true);
});

test('never-write corrections drop approved implement writes', () => {
  const impl = route('Implement an eval for SQL');
  const approved = reassessPlan(impl, { approveImplementation: true });
  const next = reassessPlan(approved, { corrections: ['Never write any files'] });
  assert.equal(next.intent, 'eval');
  assert.equal(next.evalMode, 'plan');
  assert.equal(next.writesAllowed, false);
  assert.equal(next.stopBeforeCode, true);
  assert.ok(next.commands.some((command) => command.includes('--mode plan')));
  assert.equal(next.commands.some((command) => command.includes('--mode implement')), false);
  assert.equal(next.commands.some((command) => command.includes('--mode run')), false);
});

test('negated or descriptive run text keeps a plan on plan', () => {
  const planned = route('Plan an eval for SQL');
  for (const correction of ['Do not run the eval', 'The eval should run on CI']) {
    const next = reassessPlan(planned, { corrections: [correction] });
    assert.equal(next.intent, 'eval', correction);
    assert.equal(next.evalMode, 'plan', correction);
    assert.equal(next.writesAllowed, false, correction);
    assert.ok(next.commands.some((command) => command.includes('--mode plan')), correction);
    assert.equal(next.commands.some((command) => command.includes('--mode run')), false, correction);
  }
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
});

test('trailing evaluate directories, unicode evaluate filenames, and quoted contractions stay off eval', () => {
  for (const prompt of [
    'Open evaluate/',
    'Open evaluate.中文.md',
    "Show 'eval the user's SQL'",
  ]) {
    const plan = route(prompt);
    assert.notEqual(plan.intent, 'eval', prompt);
    assert.equal(plan.autoSkills.includes('eval'), false, prompt);
  }
  assert.equal(route('evaluate the SQL generator').intent, 'eval');
  assert.equal(route('eval worksheet generation').intent, 'eval');
  assert.equal(route("Don't run 'eval SQL'").intent === 'eval', false);
});

test('gerund implement statements and file-modify revocations stay read-only', () => {
  const forbidden = route('Implementing an eval is forbidden');
  assert.equal(forbidden.intent, 'eval');
  assert.notEqual(forbidden.evalMode, 'implement');
  assert.equal(forbidden.writesAllowed, false);
  assert.equal(forbidden.stopBeforeCode, true);
  assert.equal(forbidden.commands.some((command) => command.includes('--mode implement')), false);

  const impl = route('Implement an eval for SQL');
  const approved = reassessPlan(impl, { approveImplementation: true });
  const next = reassessPlan(approved, { corrections: ['Do not modify any files'] });
  assert.equal(next.intent, 'eval');
  assert.equal(next.evalMode, 'plan');
  assert.equal(next.writesAllowed, false);
  assert.ok(next.commands.some((command) => command.includes('--mode plan')));
  assert.equal(next.commands.some((command) => command.includes('--mode implement')), false);
  assert.equal(next.commands.some((command) => command.includes('--mode run')), false);
  assert.equal(route('Implement an eval for my SQL generator. Catch wrong joins.').writesAllowed, false);
  assert.equal(reassessPlan(route('Implement an eval for my SQL generator. Catch wrong joins.'), { approveImplementation: true }).writesAllowed, true);
});

test('unapproved or quoted run text keeps a plan on plan', () => {
  const planned = route('Plan an eval for SQL');
  for (const correction of ['We lack approval to run the eval', 'Show "run the eval"']) {
    const next = reassessPlan(planned, { corrections: [correction] });
    assert.equal(next.intent, 'eval', correction);
    assert.equal(next.evalMode, 'plan', correction);
    assert.equal(next.writesAllowed, false, correction);
    assert.ok(next.commands.some((command) => command.includes('--mode plan')), correction);
    assert.equal(next.commands.some((command) => command.includes('--mode run')), false, correction);
  }
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
});

test('curly quoted contractions and $eval filenames stay off the eval route', () => {
  for (const prompt of [
    'Show \u2018don\u2019t eval SQL\u2019',
    'Open $eval.md',
  ]) {
    const plan = route(prompt);
    assert.notEqual(plan.intent, 'eval', prompt);
    assert.equal(plan.autoSkills.includes('eval'), false, prompt);
  }
  assert.equal(route('$eval worksheet generation').intent, 'eval');
  assert.equal(route('eval worksheet generation').intent, 'eval');
});

test('Chinese implement refusals stay read-only', () => {
  const plan = route('禁止实现评测');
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

test('change and spaced modify revocations drop approved implement writes', () => {
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  for (const correction of ['Do not change any files', 'Do not   modify any files']) {
    const next = reassessPlan(approved, { corrections: [correction] });
    assert.equal(next.intent, 'eval', correction);
    assert.equal(next.evalMode, 'plan', correction);
    assert.equal(next.writesAllowed, false, correction);
    assert.ok(next.commands.some((command) => command.includes('--mode plan')), correction);
    assert.equal(next.commands.some((command) => command.includes('--mode implement')), false, correction);
    assert.equal(next.commands.some((command) => command.includes('--mode run')), false, correction);
  }
});

test('filename run text keeps a plan on plan', () => {
  const planned = route('Plan an eval for SQL');
  const next = reassessPlan(planned, { corrections: ['Run eval.sh'] });
  assert.equal(route('Run eval.sh').intent === 'eval', false);
  assert.equal(next.intent, 'eval');
  assert.equal(next.evalMode, 'plan');
  assert.equal(next.writesAllowed, false);
  assert.ok(next.commands.some((command) => command.includes('--mode plan')));
  assert.equal(next.commands.some((command) => command.includes('--mode run')), false);
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
});

test('CJK quoted eval text stays off the eval route', () => {
  const plan = route('Show 「eval SQL」');
  assert.notEqual(plan.intent, 'eval');
  assert.equal(plan.autoSkills.includes('eval'), false);
  assert.equal(route('eval worksheet generation').intent, 'eval');
  assert.equal(route('$eval worksheet generation').intent, 'eval');
});

test('Chinese self-implement refusals stay read-only', () => {
  const plan = route('禁止自行实现评测');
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

test('Chinese and make-any-changes revocations drop approved implement writes', () => {
  const approved = reassessPlan(route('Implement an eval for SQL'), { approveImplementation: true });
  for (const correction of ['不要修改任何文件', 'Do not make any changes']) {
    const next = reassessPlan(approved, { corrections: [correction] });
    assert.equal(next.intent, 'eval', correction);
    assert.equal(next.evalMode, 'plan', correction);
    assert.equal(next.writesAllowed, false, correction);
    assert.ok(next.commands.some((command) => command.includes('--mode plan')), correction);
    assert.equal(next.commands.some((command) => command.includes('--mode implement')), false, correction);
    assert.equal(next.commands.some((command) => command.includes('--mode run')), false, correction);
  }
});

test('JavaScript eval run text keeps a plan on plan', () => {
  const planned = route('Plan an eval for SQL');
  const next = reassessPlan(planned, { corrections: ['Run eval()'] });
  assert.equal(route('Run eval()').intent === 'eval', false);
  assert.equal(next.intent, 'eval');
  assert.equal(next.evalMode, 'plan');
  assert.equal(next.writesAllowed, false);
  assert.ok(next.commands.some((command) => command.includes('--mode plan')));
  assert.equal(next.commands.some((command) => command.includes('--mode run')), false);
  assert.equal(reassessPlan(planned, { corrections: ['Run the eval'] }).evalMode, 'run');
});

test('white-bracket quoted eval text stays off the eval route', () => {
  const plan = route('Show 『eval SQL』');
  assert.notEqual(plan.intent, 'eval');
  assert.equal(plan.autoSkills.includes('eval'), false);
  assert.equal(route('eval worksheet generation').intent, 'eval');
  assert.equal(route('$eval worksheet generation').intent, 'eval');
});
