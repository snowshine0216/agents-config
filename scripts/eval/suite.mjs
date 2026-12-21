// Smallest native offline suite for a disposable project with no eval harness.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const CASES = Object.freeze([
  { id: 'join.same-name', level: 'component', purpose: 'regression' },
  { id: 'join.zero-purchase', level: 'journey', purpose: 'capability' },
]);

const CHECK = `import test from 'node:test';
import assert from 'node:assert/strict';
import { displayAnswer, joinCustomers } from '../src/join.mjs';

const customers = [{ id: 'c1', name: 'Ada' }, { id: 'c2', name: 'Ada' }, { id: 'c3', name: 'Lin' }];
const orders = [{ customerId: 'c1', name: 'Ada', amount: 5 }, { customerId: 'c2', name: 'Ada', amount: 7 }];

test('join.same-name keeps separate totals for customers who share a name', () => {
  const rows = joinCustomers(customers, orders);
  assert.equal(rows.find((row) => row.id === 'c1' || (row.name === 'Ada' && row.total === 5))?.total, 5);
  assert.equal(rows.find((row) => row.id === 'c2' || (row.name === 'Ada' && row.total === 7 && row !== rows[0]))?.total, 7);
});

test('join.zero-purchase keeps the customer with no orders in the displayed answer', () => {
  const text = displayAnswer(joinCustomers(customers, orders));
  assert.match(text, /Lin:0/);
});
`;

const write = (dir, rel, text) => {
  mkdirSync(join(dir, 'eval'), { recursive: true });
  writeFileSync(join(dir, rel), text);
  return rel;
};

export function planEval({ capability }) {
  return {
    capability,
    cases: CASES.map((row) => ({ ...row })),
    rubric: { id: 'join.correctness.v1', pass: 'separate totals and zero-purchase row visible', fail: 'name join or dropped zero row' },
    writes: [],
  };
}

export function implementEval({ projectDir, capability }) {
  const files = [
    write(projectDir, 'eval/cases.json', `${JSON.stringify({ capability, cases: CASES }, null, 2)}\n`),
    write(projectDir, 'eval/check.test.mjs', CHECK),
  ];
  return { files, modelCalls: 0 };
}

const readResult = (projectDir) => {
  const path = join(projectDir, 'eval/result.json');
  if (!existsSync(path)) return { ok: false, verdict: 'UNPROVEN', reason: 'missing evidence' };
  return JSON.parse(readFileSync(path, 'utf8'));
};

export function runEval({ projectDir, requireEvidence = false, skipRun = false }) {
  if (skipRun) return requireEvidence ? readResult(projectDir) : { ok: false, verdict: 'UNPROVEN', reason: 'run skipped' };
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT'));
  const ran = spawnSync(process.execPath, ['--test', join(projectDir, 'eval/check.test.mjs')], { encoding: 'utf8', env });
  const result = {
    ok: ran.status === 0,
    verdict: ran.status === 0 ? 'PASS' : 'FAIL',
    reason: ran.status === 0 ? 'checks passed' : (ran.stdout + ran.stderr).slice(0, 500),
  };
  write(projectDir, 'eval/result.json', `${JSON.stringify(result, null, 2)}\n`);
  return result;
}
