// A recording made for another input cannot pass the case it is filed under.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { put, jsonl } from './eval-suite-helpers.mjs';
import { approve } from './eval-tamper-helpers.mjs';
import { BAD, GOOD, PLAN, createRecorder, exportOf, importFile, platformProject, verdictOf } from './eval-phoenix-helpers.mjs';
import { read, walk } from './eval-skill-helpers.mjs';

const LONG = `${'x'.repeat(4500)}AAAA`;
const planWith = (input) => {
  const plan = PLAN();
  return { ...plan, cases: plan.cases.map((c, i) => (i === 0 ? { ...c, input } : c)) };
};

// The other cases of the plan have `question` and `schema`.
const OTHERS = ['question', 'schema'];
const record = async (plan, allow, sql = GOOD) => {
  const events = [];
  const recorder = createRecorder({ write: (e) => events.push(e), allow });
  for (const c of plan.cases) {
    await recorder.run({ case: c.id, trial: 1, name: 'ask', input: c.input, versions: { code: 'c' } },
      (root) => root.set({ output: { sql } }));
  }
  return events;
};

// The suite approved for `plan`, replaying `events`.
const replayed = (t, plan, events) => {
  const project = approve(t, plan);
  put(project, 'evals/evaluators/wrong-join.mjs', `export const evaluate = ({ output }) => (
  { verdict: output.sql.includes('o.id = c.id') ? 'FAIL' : 'PASS', reason: 'join' });`);
  put(project, 'evals/recordings/l.jsonl', jsonl(events));
  return { project, ...verdictOf(project) };
};
const gapsOf = (report) => report.gaps.map((g) => `${g.kind} ${g.detail}`).join('; ');

test('a long recorded input states the hash of the full text, and left out fields state none', async () => {
  const [start] = await record(planWith({ question: LONG, secret: 'hunter2' }), ['question', 'sql']);
  assert.deepEqual(start.truncated, [{ field: 'input.question', originalLength: LONG.length,
    sha256: createHash('sha256').update(LONG).digest('hex') }]);
  assert.doesNotMatch(JSON.stringify(start), new RegExp(createHash('sha256').update('hunter2').digest('hex')));
  assert.equal(start.dropped, 1);
});

test('an unchanged long input passes, and a changed tail of the same length does not', async (t) => {
  const plan = planWith({ question: LONG });
  const events = await record(plan, ['question', 'schema', 'sql']);
  assert.equal(replayed(t, plan, events).verdict, 'PASS');
  const changed = replayed(t, planWith({ question: LONG.replace('AAAA', 'BBBB') }), events);
  assert.deepEqual([changed.verdict, changed.counts.pass], ['UNPROVEN', 2], gapsOf(changed));
  assert.match(gapsOf(changed), /trace-input .*question/);
});

const ABSENT = [
  ['the whole field', { topic: 'old' }, { topic: 'new' }, ['sql'], /topic/],
  ['a nested field', { context: { user: 'ada', plan: 'free' } }, { context: { user: 'ada', plan: 'paid' } },
    ['context.user', 'sql'], /context\.plan/],
  ['an item of a list', { rows: [{ a: 1, b: 2 }] }, { rows: [{ a: 1, b: 3 }] }, ['rows.a', 'sql'], /rows\.b/],
  ['a list cut short', { ids: Array.from({ length: 1500 }, () => 1) }, { ids: Array.from({ length: 1500 }, (_, i) => (i < 1200 ? 1 : 2)) },
    ['ids', 'sql'], /ids/],
];
for (const [name, then, now, allow, field] of ABSENT) {
  test(`an input the recording lacks (${name}) gives no PASS, and a FAIL still counts`, async (t) => {
    const events = await record(planWith(then), [...allow, ...OTHERS]);
    const stale = replayed(t, planWith(now), events);
    assert.deepEqual([stale.verdict, stale.counts.pass], ['UNPROVEN', 2], gapsOf(stale));
    assert.match(gapsOf(stale), field);
    assert.match(gapsOf(stale), /tracing\.record/);
    assert.equal(replayed(t, planWith(now), await record(planWith(then), [...allow, ...OTHERS], BAD)).verdict, 'FAIL');
  });
}

test('an import keeps the hash of a cut input', async (t) => {
  const project = platformProject(t);
  const spans = await exportOf();
  const hash = 'a'.repeat(64);
  const root = spans.find((s) => s.parent_id === null);
  root.attributes = { ...root.attributes, 'eval.start_truncated': JSON.stringify([{ field: 'input.question', originalLength: 9000,
    sha256: hash }, { field: 'input.schema', originalLength: 9000, sha256: 'not a hash' }]) };
  importFile(project, { spans, annotations: [] });
  const all = walk(`${project}/evals/recordings`).map(read).join('');
  assert.ok(all.includes(`"sha256":"${hash}"`));
  assert.ok(!all.includes('not a hash'));
  });

test('a case shortened to what was recorded of a longer input does not pass', async (t) => {
  for (const [then, now] of [[{ question: LONG }, { question: LONG.slice(0, 4000) }],
    [{ rows: [{ a: LONG }, { a: 'x'.repeat(4000) }] }, { rows: [{ a: 'x'.repeat(4000) }, { a: 'x'.repeat(4000) }] }]]) {
    const events = await record(planWith(then), ['question', 'schema', 'rows.a', 'sql']);
    const report = replayed(t, planWith(now), events);
    assert.deepEqual([report.verdict, report.counts.pass], ['UNPROVEN', 2], gapsOf(report));
  }
});
