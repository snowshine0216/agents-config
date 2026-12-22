// One failed request costs its own case, not the run. Spend and calls still stop the run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { node, put } from './eval-suite-helpers.mjs';
import { passing, threeCases } from './eval-tamper-helpers.mjs';
import { read } from './eval-skill-helpers.mjs';

const adapter = (first, around = 'await ask()') => `export const versions = {};
let n = 0;
export const run = async ({ call }) => {
  const mine = ++n;
  const ask = () => call({ worstCost: { amount: 1, currency: 'USD' }, send: async () => {
    if (mine === 1) return ${first};
    return { value: 'SELECT 1', usage: { inputTokens: 1, outputTokens: 1, cost: { amount: 1, currency: 'USD' } } };
  } });
  return { sql: ${around} };
};
`;
const SWALLOW = `await ask().catch(() => 'SELECT 1')`;
const rows = (project, dir, run) => read(join(project, 'evals', dir, `${run}.jsonl`)).trim().split('\n').map((l) => JSON.parse(l));

const live = (t, source, ceilings = {}) => {
  const limits = { spend: { amount: 10, currency: 'USD' }, calls: 10, retries: 0, requestTimeoutMs: 50, ...ceilings };
  const project = passing(t, { plan: threeCases({ ceilings: limits }) });
  put(project, 'evals/adapter.mjs', source);
  const r = node(join(project, 'evals/run.mjs'), ['--live', '--run', 'l'], { cwd: project });
  return { project, ...r };
};

const FAILURES = [
  ['an error', `Promise.reject(new Error('503'))`, undefined, 'error'],
  ['a timeout', `new Promise(() => {})`, undefined, 'timeout'],
  ['an error the adapter swallows', `Promise.reject(new Error('503'))`, SWALLOW, 'error'],
  ['a timeout the adapter swallows', `new Promise(() => {})`, SWALLOW, 'timeout'],
];

for (const [name, first, around, status] of FAILURES) {
  test(`${name} leaves that case UNPROVEN and the run goes on`, (t) => {
    const r = live(t, adapter(first, around));
    assert.deepEqual([r.code, r.json.written, r.json.stopped], [0, 3, null], r.stdout);
    assert.deepEqual(rows(r.project, 'results', 'l').map((x) => x.verdict), ['UNPROVEN', 'PASS', 'PASS']);
    // s1 is the case's own span; each attempt now has a model span under it.
    const ends = rows(r.project, 'traces', 'l').filter((e) => e.event === 'end' && e.span === 's1');
    assert.deepEqual(ends.map((e) => e.status), [status, 'ok', 'ok']);
    const report = node(join(r.project, 'evals/report.mjs'), ['--run', 'l']);
    assert.deepEqual([report.json.verdict, report.json.counts.pass, report.json.modes], ['UNPROVEN', 2, ['live']]);
    assert.doesNotMatch(report.json.summary, /recorded outputs/);
  });
}

test('a blocked call stops the run even when the adapter catches it', (t) => {
  const r = live(t, adapter(`Promise.resolve({ value: 'SELECT 1', usage: {} })`, SWALLOW), { calls: 1 });
  assert.deepEqual([r.code, r.json.written, r.json.stopped], [2, 1, 'calls']);
  assert.equal(readdirSync(join(r.project, 'evals/results')).length, 1);
});
