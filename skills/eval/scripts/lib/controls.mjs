// Prove each code evaluator rejects its known-bad control and accepts its valid one.
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runNode } from './sandbox.mjs';

const CHILD = fileURLToPath(new URL('./control-child.mjs', import.meta.url));

const verdictOf = (root, suite, control) => {
  const path = join(root, 'evals/evaluators', `${control.failureMode}.mjs`);
  const testCase = suite.cases.find((c) => c.id === control.case);
  const child = runNode([CHILD], { cwd: root, input: JSON.stringify({ path, testCase, output: control.output }) });
  try { return JSON.parse(child.output[3]).verdict; } catch { return null; }
};

const outcome = (root, suite, control) => {
  const got = verdictOf(root, suite, control);
  if (got === control.expect) return { status: 'proven', detail: control.id };
  if (got === 'UNPROVEN') return { status: 'unproven', detail: `${control.id}: the evaluator could not decide` };
  return { status: 'failed', detail: `${control.id}: expected ${control.expect}, got ${got ?? 'no verdict (crash or timeout)'}` };
};

const combine = (name, outcomes) => {
  const status = ['failed', 'unproven', 'proven'].find((s) => outcomes.some((o) => o.status === s));
  return { name, status, detail: outcomes.filter((o) => o.status === status).map((o) => o.detail).join('; ') };
};

export const controlChecks = (root, suite, controls) => suite.plan.failureModes.map((mode) => {
  const name = `evaluator ${mode.id}`;
  const { type } = mode.evaluator;
  if (type !== 'code') {
    return { name, status: 'not-run-offline', detail: `a ${type} evaluator needs ${type === 'human' ? 'a person' : 'a model call'}` };
  }
  return combine(name, controls.filter((c) => c.failureMode === mode.id).map((c) => outcome(root, suite, c)));
});
