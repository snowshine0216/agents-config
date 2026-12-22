// report.mjs judge trust and human labels.
import test from 'node:test';
import assert from 'node:assert/strict';
import { JUDGE, assess, kinds, label, suite, trust } from './eval-report-helpers.mjs';

test('a trusted judge counts, and reports TPR and TNR', () => {
  const r = assess(suite());
  assert.deepEqual(r.judges.map((j) => [j.failureMode, j.trusted, j.tpr, j.tnr]), [[JUDGE, true, 1, 1]]);
});

const UNTRUSTED = [
  ['too few PASS labels', (d) => trust(d, { pass: 49 }), /50 PASS/],
  ['too few FAIL labels', (d) => trust(d, { fail: 49 }), /50 FAIL/],
  ['no test labels', (d) => trust(d, { split: 'dev' }), /zero denominator/],
  ['always says PASS', (d) => trust(d, { judged: () => 'PASS' }), /TNR/],
  ['always says FAIL', (d) => trust(d, { judged: () => 'FAIL' }), /TPR/],
  ['a test trace without a judge line', (d) => { d.judges.set(JUDGE, d.judges.get(JUDGE).slice(1)); }, /without a judge line/],
  ['a different split on a judge line', (d) => { d.judges.get(JUDGE)[0].split = 'dev'; }, /different split/],
  ['another judge model', (d) => { d.judges.set(JUDGE, d.judges.get(JUDGE).map((v) => ({ ...v, model: 'other' }))); }, /without a judge line/],
  ['another prompt version', (d) => { d.results[1].judge.promptVersion = '2'; }, /without a judge line/],
  ['no judge record on the result', (d) => { delete d.results[1].judge; }, /no judge model/],
  ['labelers disagree', (d) => { d.labels = [...d.labels, { ...d.labels[0], id: 'x', labeler: 'other', label: 'FAIL' }]; }, /50 PASS/],
  ['labelers split differently', (d) => { d.labels = [...d.labels, { ...d.labels[0], id: 'x', labeler: 'other', split: 'dev' }]; }, /50 PASS/],
];

for (const [name, edit, reason] of UNTRUSTED) {
  test(`judge is not trusted: ${name}`, () => {
    const r = assess(suite(edit));
    assert.equal(r.judges[0].trusted, false);
    assert.match(r.judges[0].reasons.join('; '), reason);
    assert.deepEqual([r.verdict, kinds(r).includes('judge-untrusted')], ['UNPROVEN', true]);
  });
}

test('zero denominators are undefined, never zero or one', () => {
  const r = assess(suite((d) => trust(d, { pass: 100, fail: 0 })));
  assert.deepEqual([r.judges[0].tnr, r.judges[0].trusted], [null, false]);
});

test('a judge never overrules a failed code check', () => {
  const r = assess(suite((d) => { d.results[0].verdict = 'FAIL'; }));
  assert.equal(r.verdict, 'FAIL');
});

const human = (labels) => (d) => {
  d.plan.failureModes[1].evaluator = { type: 'human', check: 'Read the note' };
  d.results[1] = { ...d.results[1], evaluator: 'human', verdict: 'UNPROVEN', reason: 'awaiting label' };
  delete d.results[1].judge;
  d.labels = labels;
};

test('the label decides a human result, whatever the result line says', () => {
  assert.equal(assess(suite(human([label()]))).verdict, 'PASS');
  assert.equal(assess(suite(human([label({ label: 'FAIL' })]))).verdict, 'FAIL');
});

test('agreeing labelers decide, disagreement and no label stay UNPROVEN', () => {
  assert.equal(assess(suite(human([label(), label({ id: 'h2', labeler: 'b' })]))).verdict, 'PASS');
  for (const labels of [[], [label(), label({ id: 'h2', labeler: 'b', label: 'FAIL' })]]) {
    const r = assess(suite(human(labels)));
    assert.deepEqual([r.verdict, kinds(r).includes('unproven')], ['UNPROVEN', true]);
  }
});

test('the latest line of a labeler wins, and a stale latest line counts for nothing', () => {
  const later = label({ id: 'h2', label: 'FAIL', at: '2026-12-22T12:00:00Z' });
  assert.equal(assess(suite(human([later, label()]))).verdict, 'FAIL');
  const r = assess(suite(human([label(), { ...later, rubricVersion: '0.0' }])));
  assert.deepEqual([r.verdict, kinds(r)], ['UNPROVEN', ['stale-label', 'unproven']]);
});
