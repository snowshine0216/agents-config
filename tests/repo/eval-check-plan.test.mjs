// Every check-plan rule: a plan that breaks only that rule, and a valid neighbour.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { SCRIPTS, examplePlan } from './eval-suite-helpers.mjs';
import { RULES } from './eval-plan-rules-table.mjs';

const { checkPlan } = await import(join(SCRIPTS, 'lib/plan.mjs'));
const edited = (edit) => {
  const plan = examplePlan();
  edit(plan);
  return checkPlan(JSON.stringify(plan));
};

for (const [name, broken, path, valid] of RULES) {
  test(`check-plan rejects: ${name}`, () => {
    const bad = edited(broken);
    assert.equal(bad.exit, 1, JSON.stringify(bad.problems));
    assert.ok(bad.problems.length > 0 && bad.problems.every((p) => p.path.startsWith(path)), `${path}: ${JSON.stringify(bad.problems)}`);
    assert.equal(bad.digest, null);
    const good = edited(valid);
    assert.deepEqual(good.problems, []);
    assert.equal(good.exit, 0);
  });
}
