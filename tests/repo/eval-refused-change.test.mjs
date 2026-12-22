import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { annotation, exportOf, importFile, PLAN, rootSpan, verdictOf } from './eval-phoenix-helpers.mjs';
import { approve } from './eval-tamper-helpers.mjs';
import { read } from './eval-skill-helpers.mjs';
import { currentLabels } from '../../skills/eval/templates/node/lib/labels.mjs';
import { convertAnnotations, mergeLabels } from '../../skills/eval/templates/node/lib/phoenix-labels.mjs';

const at = (second) => new Date(Date.UTC(2026, 11, 22, 10, 0, second)).toISOString();
const change = (second, edit = {}) => ({ updated_at: at(second), ...edit });
const blank = { result: { label: 'FAIL', explanation: ' ' } };
const cleared = { result: { label: null, explanation: 'removed' } };
const fail = { result: { label: 'FAIL', explanation: 'wrong table' } };

const human = (t) => {
  const plan = PLAN();
  const [mode] = plan.failureModes;
  const more = mode.rubric.examples.map((e) => ({ ...e, borderline: true, output: e.output + ' LIMIT 1' }));
  const rubric = { ...mode.rubric, owner: 'owner', examples: [...mode.rubric.examples, ...more] };
  return approve(t, { ...plan, failureModes: [{ ...mode, rubric, evaluator: { type: 'human', check: 'Check rows' } }] });
};

const setup = async (t) => {
  const project = human(t);
  const spans = await exportOf();
  const root = rootSpan(spans, 'hard-case');
  const send = (...annotations) => importFile(project, { spans, annotations });
  const roots = spans.filter((s) => !s.parent_id);
  const first = send(...roots.map((s) => annotation(s, { ...change(5), id: s.context.span_id })));
  assert.equal(first.code, 0, first.stdout);
  assert.equal(verdictOf(project, 'before').verdict, 'PASS');
  return { project, send: (...edits) => send(...edits.map((edit) => annotation(root, edit))),
    history: () => read(join(project, 'evals/labels.jsonl')).trim().split('\n').map((s) => JSON.parse(s)) };
};

for (const [second, edits, reason] of [[8, [blank], /no note/], [9, [cleared], /PASS or FAIL/],
  [10, [{}, { ...fail, id: 'other' }], /two different labels/], [5, [blank], /no note/]]) {
  test('a refused edit at second ' + second + ' stops a human PASS until relabelled', async (t) => {
    const { project, send, history } = await setup(t);
    const attempt = () => send(...edits.map((e) => change(second, e)));
    for (const result of [attempt(), attempt()]) {
      assert.equal(result.code, 1, result.stdout);
      assert.match(result.json.rejected[0].reason, reason);
    }
    const report = verdictOf(project, 'after');
    assert.equal(report.verdict, 'UNPROVEN');
    assert.match(report.gaps.find((g) => g.kind === 'label-withdrawn').detail, /label.*again/i);
    assert.deepEqual(history().filter((l) => l.withdrawn).map((l) => l.at), [at(second)]);
    assert.equal(send(change(12, fail)).code, 0);
    assert.equal(verdictOf(project, 'settled').verdict, 'FAIL');
  });
}

const context = { spans: new Map([['s', { trace: 'tr', isRoot: true }], ['child', { trace: 'tr' }],
  ['unknown', { trace: 'lost', isRoot: true }]]), traces: new Map([['tr', {}]]),
  rubrics: new Map([['wrong-join', { version: '0.1' }]]) };
const merge = (lines, ...edits) => {
  const raw = edits.map((e) => annotation({ context: { span_id: 's' } }, e));
  const { entries, rejected } = convertAnnotations(raw, context);
  const result = mergeLabels(lines, entries);
  return { lines: [...lines, ...result.added], rejected: [...rejected, ...result.rejected] };
};
const original = merge([], change(5)).lines;
const verdict = (lines) => currentLabels(lines, 'wrong-join', '0.1').get('tr')?.label;

test('a refusal blocks an earlier or simultaneous complete edit in either file order', () => {
  for (const base of [[], original]) {
    for (const second of [7, 8, 9]) {
      const pair = [change(second), change(8, cleared)];
      for (const edits of [pair, [...pair].reverse()]) {
        const { lines, rejected } = merge(base, ...edits);
        assert.equal(rejected.length, 1);
        assert.equal(verdict(lines), second > 8 ? 'PASS' : undefined);
        assert.deepEqual(merge(lines, ...edits).lines, lines);
      }
    }
  }
});

test('ineligible, unrelated and stale refusals leave the counting label alone', () => {
  const exceptions = [{ annotator_kind: 'LLM' }, { span_id: 'child' }, { span_id: 'unknown' }, { id: null }, { id: '' },
    { updated_at: 'invalid' }, { user_id: null }, { user_id: 'other' }, { name: 'wrong-join' }, { name: 'other-v0.1' },
    { name: 'wrong-join-v0.2' }, change(4)];
  for (const extra of exceptions) {
    const result = merge(original, change(8, { ...blank, ...extra }));
    assert.equal(result.rejected.length, 1);
    assert.deepEqual(result.lines, original, JSON.stringify(extra));
  }
  assert.deepEqual(merge([], change(8, blank)).lines, []);
});

test('missing, nonbinary and nontext content withdraws only once', () => {
  for (const result of [null, {}, { label: 'maybe' }, { label: 'PASS', explanation: 42 }]) {
    const edit = change(8, { result });
    const { lines } = merge(original, edit);
    assert.equal(lines.at(-1).withdrawn, true);
    assert.deepEqual(merge(lines, edit).lines, lines);
    assert.deepEqual(merge(lines, change(10, blank)).lines, lines);
  }
});

test('one export with a newer refusal withdraws fresh history and preserves the refusal time', async (t) => {
  const { project, send, history } = await setup(t);
  const edits = [change(9, cleared), change(7, fail)];
  assert.equal(send(...edits).code, 1);
  const rows = history();
  assert.deepEqual([rows.at(-1).withdrawn, rows.at(-1).at], [true, at(9)]);
  assert.equal(send(...edits).code, 1);
  assert.deepEqual(history(), rows);
  assert.equal(verdictOf(project, 'pending').verdict, 'UNPROVEN');
  assert.equal(send(change(8)).code, 1);
  assert.equal(send(...edits, change(11)).code, 1);
  assert.equal(verdictOf(project, 'later').verdict, 'PASS');
});

test('a stale rubric label does not count and needs no withdrawal for a malformed edit', () => {
  const stale = merge([], change(5, { name: 'wrong-join-v0.0' })).lines;
  assert.equal(verdict(stale), undefined);
  assert.deepEqual(merge(stale, change(8, blank)).lines, stale);
});
