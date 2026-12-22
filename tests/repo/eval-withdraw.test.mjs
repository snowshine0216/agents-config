import { addRecordings, jsonl, put, scaffolded, script } from './eval-suite-helpers.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { assess, JUDGE, label, suite } from './eval-report-helpers.mjs';
import { mergeLabels } from '../../skills/eval/templates/node/lib/phoenix-labels.mjs';
import { byLabeler, currentLabels, labelCounts } from '../../skills/eval/templates/node/lib/labels.mjs';
import { suiteMetrics } from '../../skills/eval/templates/node/metrics.mjs';

const merge = (lines, ...values) => mergeLabels(lines, values.map((value) => ({ label: value })));
const counts = (lines) => labelCounts(currentLabels(lines, JUDGE, '0.1'));
const later = label({ id: 'later', at: '2026-12-22T10:00:01Z' });

for (const change of [{ label: 'FAIL' }, { note: 'revised' }, { split: 'dev' }, { rubricVersion: '0.0' }]) {
  test('withdraw until strictly later for ' + JSON.stringify(change), () => {
    const original = [label({ split: 'train' }), label({ id: 'other', labeler: 'other' })];
    const edit = label({ split: 'train', ...change });
    const first = merge(original, edit);
    assert.equal(first.rejected.length, 1);
    const lines = [...original, ...first.added];
    assert.deepEqual(counts(lines), { pass: 0, fail: 0 });
    assert.equal(counts([...lines, label()]).pass, 0);
    assert.equal(byLabeler(lines, JUDGE, '0.1').size, 0);
    assert.equal(merge(lines, edit).added.length, 0);
    assert.equal(merge(lines, edit).rejected.length, 1);
    assert.equal(counts([...lines, ...merge(lines, later).added]).pass, 1);
  });
}

test('older identical export is refused and a newer annotation supersedes an earlier clash', () => {
  assert.equal(merge([later], label()).rejected.length, 1);
  const result = merge([label()], later, label({ label: 'FAIL' }));
  assert.deepEqual(result.added, [later]);
  assert.deepEqual(result.rejected, []);
});

test('a withdrawal removes a test trace from trust and metrics', () => {
  const data = suite();
  const first = data.labels[0];
  const added = merge(data.labels, { ...first, note: 'changed' }).added;
  const edited = { ...data, labels: [...data.labels, ...added] };
  const judge = suiteMetrics(edited).find((m) => m.failureMode === JUDGE).judges[0];
  assert.equal(judge.splits.test.tpr.total, 49);
  assert.equal(judge.trusted, false);
  assert.equal(assess(edited).verdict, 'UNPROVEN');
});

test('a human result asks for another label', () => {
  const data = suite((d) => {
    d.plan.failureModes.find((m) => m.id === JUDGE).evaluator = { type: 'human' };
    d.results = d.results.map(({ judge, ...r }) => r.failureMode === JUDGE ? { ...r, evaluator: 'human' } : r);
    d.labels = [label(), ...merge([label()], label({ label: 'FAIL' })).added];
  });
  assert.ok(assess(data).gaps.some((g) => /label.*again/.test(g.detail)));
});

const prompt = (project, labels) => {
  put(project, 'evals/labels.jsonl', jsonl([...suite().labels, ...labels]));
  return script('judge-prompt.mjs', ['--project', project, '--failure-mode', JUDGE, '--trace', label().trace]);
};

test('the prompt excludes a withdrawn train example and never reuses a held-out trace', (t) => {
  const project = scaffolded(t);
  addRecordings(project);
  for (const split of ['train', 'test', 'dev']) {
    const first = label({ split });
    const history = [first, ...merge([first], { ...first, note: 'changed' }).added];
    const refused = prompt(project, history);
    assert.equal(refused.code, 1, refused.stdout);
    assert.match(refused.json.refused.join(), /train/);
    const restored = prompt(project, [...history, { ...later, split: 'train' }]);
    assert.equal(restored.code, split === 'train' ? 0 : 1, restored.stdout);
  }
});

test('malformed withdrawals cannot enter the label history', (t) => {
  const project = scaffolded(t);
  const [row] = merge([label()], label({ note: 'changed' })).added;
  for (const edit of [{ withdrawn: false }, { withdrawn: 1 }, { at: '' }, { labeler: null }, { label: 'PASS' }, { id: [] }]) {
    const result = prompt(project, [label(), { ...row, ...edit }]);
    assert.equal(result.code, 2, result.stdout);
    assert.match(result.stdout, /labels.jsonl/);
  }
});
