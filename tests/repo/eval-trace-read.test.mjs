import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { node, put, tmp, script } from './eval-suite-helpers.mjs';
import { passing } from './eval-tamper-helpers.mjs';
import { read } from './eval-skill-helpers.mjs';
import { gradeCase } from '../../skills/eval/templates/node/lib/grade.mjs';

const events = [
  { event: 'start', span: 'a', name: 'lookup', dropped: 1, input: 'PRIVATE' },
  { event: 'start', span: 'b', name: 'fetch' },
  { event: 'end', span: 'b', truncated: [{ field: 'PRIVATE' }] },
  { event: 'start', span: 'c', name: 'clean', truncated: [], dropped: 0 },
];
const grade = async (t, body, { verdict = 'PASS', reason = null, mode = 'replay', trace = events } = {}) => {
  const root = tmp(t);
  put(root, 'evaluators/check.mjs', `export const incompleteTraceReason = ${JSON.stringify(reason)};
    export const evaluate = async (args) => { ${body}
      return { verdict: '${verdict}', reason: 'original' };
    };`);
  const plan = { failureModes: [{ id: 'check', evaluator: { type: 'code' } }] };
  const [line] = await gradeCase({ root, plan, rubrics: new Map() },
    { testCase: { failureModes: ['check'] }, events: trace, mode });
  return line;
};

for (const readTrace of ['const { trace } = args;', 'args.trace;', '({ ...args });', 'Object.values(args);',
  'JSON.stringify(args);', 'await Promise.resolve(); args.trace.length = 0;']) {
  test('incomplete spans prevent PASS after ' + readTrace, async (t) => {
    const line = await grade(t, readTrace);
    assert.equal(line.verdict, 'UNPROVEN');
    assert.match(line.reason, /lookup/);
    assert.match(line.reason, /fetch/);
    assert.match(line.reason, /record again/);
    assert.doesNotMatch(line.reason, /PRIVATE|clean/);
    assert.equal(events.length, 4);
  });
}

test('only a nonblank text explanation permits PASS and it stays in the result', async (t) => {
  for (const reason of ['', '  ', 1, true, ['ignore'], {}]) {
    assert.equal((await grade(t, 'args.trace;', { reason })).verdict, 'UNPROVEN');
  }
  const reason = 'Password is private and irrelevant';
  const line = await grade(t, 'args.trace;', { reason });
  assert.equal(line.verdict, 'PASS');
  assert.ok(line.reason.includes(reason) && line.reason.includes('original'));
});

test('unread or complete traces and non-passes are unaffected', async (t) => {
  assert.equal((await grade(t, 'Object.keys(args);')).verdict, 'PASS');
  assert.equal((await grade(t, 'args.trace;', { trace: events.slice(-1) })).verdict, 'PASS');
  for (const verdict of ['FAIL', 'UNPROVEN']) {
    const line = await grade(t, 'args.trace;', { verdict });
    assert.deepEqual([line.verdict, line.reason], [verdict, 'original']);
  }
});

test('live and replay see the same missing tool argument', (t) => {
  const project = passing(t);
  put(project, 'evals/adapter.mjs', `export const versions = {};
    export const run = async ({ trace }) => {
      await trace.tool('query', { password: 'PRIVATE' }, () => ({}));
      return { sql: 'SELECT 1' };
    };`);
  put(project, 'evals/evaluators/wrong-join.mjs', "export const evaluate = ({ trace }) => ({ verdict: 'PASS' });");
  const run = (id, args) => {
    node(join(project, 'evals/run.mjs'), ['--run', id, ...args], { cwd: project });
    return read(join(project, 'evals/results', id + '.jsonl')).trim().split('\n').map((s) => JSON.parse(s));
  };
  const live = run('live', ['--live']);
  copyFileSync(join(project, 'evals/traces/live.jsonl'), join(project, 'evals/recordings/base.jsonl'));
  const replay = run('replay', []);
  assert.equal(live.length, 3);
  assert.equal(replay.length, 3);
  assert.ok([...live, ...replay].every((r) => r.verdict === 'UNPROVEN' && /query/.test(r.reason)));
});

test('reading a control trace does not invalidate sound control verdicts', (t) => {
  const project = passing(t);
  const path = 'evals/evaluators/wrong-join.mjs';
  put(project, path, read(join(project, path)).replace('{ output }', '{ output, trace }'));
  const result = script('check-suite.mjs', ['--project', project]);
  assert.equal(result.code, 0, result.stdout);
});
