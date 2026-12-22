// Metrics against examples worked by hand. An undefined number is null with a reason, never 0 or 1.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { LIB, jsonl, node, put, scaffolded } from './eval-suite-helpers.mjs';
import { JUDGE, trust } from './eval-report-helpers.mjs';

const metrics = await import(join(LIB, '../metrics.mjs')).catch(() => ({}));
const { judgeTrust } = await import(join(LIB, 'judge.mjs'));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 5e-4, `${actual} is not ${expected}`);
const rows = (table) => Object.entries(table).flatMap(([pair, n]) => Array.from({ length: n }, () => pair.split('/')));

test('a rate has its counts and a Wilson 95% interval', () => {
  // 8 of 10: centre (0.8 + 3.8415/20) / 1.38415 = 0.71674; half width 1.95996 * sqrt(0.016 + 0.0096037) / 1.38415 = 0.22658.
  const r = metrics.rate(8, 10);
  assert.deepEqual([r.value, r.count, r.total], [0.8, 8, 10]);
  near(r.interval.low, 0.4902);
  near(r.interval.high, 0.9433);
  near(metrics.rate(0, 10).interval.high, 0.2775);
  near(metrics.rate(10, 10).interval.low, 0.7225);
  assert.equal(metrics.rate(0, 10).value, 0);
});

test('a zero denominator is null with a reason', () => {
  const r = metrics.rate(0, 0);
  assert.deepEqual([r.value, r.interval, typeof r.reason], [null, null, 'string']);
});

test('agreement and kappa', () => {
  // 50 items: 20 both PASS, 15 both FAIL, 5 and 10 split. po = 35/50 = 0.7.
  // A passes 25/50, B passes 30/50: pe = 0.5*0.6 + 0.5*0.4 = 0.5. kappa = (0.7 - 0.5) / (1 - 0.5) = 0.4.
  const out = metrics.agreement(rows({ 'PASS/PASS': 20, 'PASS/FAIL': 5, 'FAIL/PASS': 10, 'FAIL/FAIL': 15 }));
  assert.deepEqual([out.raw.value, out.raw.count, out.raw.total], [0.7, 35, 50]);
  near(out.kappa.value, 0.4);
  assert.equal(out.kappa.total, 50);
});

test('all-same labels and no items leave kappa undefined', () => {
  const same = metrics.agreement(rows({ 'PASS/PASS': 10 }));
  assert.deepEqual([same.raw.value, same.kappa.value], [1, null]);
  assert.match(same.kappa.reason, /chance/);
  const none = metrics.agreement([]);
  assert.deepEqual([none.raw.value, none.kappa.value], [null, null]);
});

test('labels that are not binary, or three labelers, are unsupported', () => {
  assert.match(metrics.agreement([['PASS', 'MAYBE']]).unsupported, /binary/);
  assert.match(metrics.judgeMetrics([{ human: 'PASS', judge: 'SKIP' }]).unsupported, /binary/);
  const three = new Map([['a', new Map([['t', 'PASS']])], ['b', new Map([['t', 'PASS']])], ['c', new Map([['t', 'PASS']])]]);
  assert.match(metrics.labelerAgreement(three).unsupported, /three or more/i);
  assert.match(metrics.labelerAgreement(new Map([['a', new Map()]])).unsupported, /two labelers/);
});

test('TPR, TNR and precision on FAIL, with PASS as the positive label', () => {
  // Human PASS 50: judge passes 40. Human FAIL 50: judge fails 45. The judge says FAIL 55 times.
  const list = rows({ 'PASS/PASS': 40, 'PASS/FAIL': 10, 'FAIL/PASS': 5, 'FAIL/FAIL': 45 }).map(([human, judge]) => ({ human, judge }));
  const m = metrics.judgeMetrics(list);
  assert.deepEqual([m.tpr.value, m.tpr.count, m.tpr.total], [0.8, 40, 50]);
  assert.deepEqual([m.tnr.value, m.tnr.count, m.tnr.total, m.tnr.alsoCalled], [0.9, 45, 50, 'recall on FAIL']);
  assert.deepEqual([m.precisionOnFail.count, m.precisionOnFail.total], [45, 55]);
  near(m.precisionOnFail.value, 0.8182);
});

test('a judge that always says PASS has TNR 0, no precision on FAIL, and is not trusted', () => {
  const data = trust({}, { judged: () => 'PASS' });
  const key = { failureMode: JUDGE, version: '0.1', model: 'judge-model-2026-10-01', promptVersion: '1' };
  assert.equal(judgeTrust(data.labels, data.judges.get(JUDGE), key).trusted, false);
  const m = metrics.judgeMetrics(rows({ 'PASS/PASS': 50, 'FAIL/PASS': 50 }).map(([human, judge]) => ({ human, judge })));
  assert.deepEqual([m.tpr.value, m.tnr.value, m.precisionOnFail.value], [1, 0, null]);
});

test('trajectory efficiency and redundancy', () => {
  assert.equal(metrics.trajectoryEfficiency({ shortest: 3, steps: 4 }).value, 0.75);
  for (const bad of [{ shortest: null, steps: 4 }, { steps: 4 }, { shortest: 3, steps: 0 }, { shortest: 5, steps: 4 }]) {
    assert.equal(metrics.trajectoryEfficiency(bad).value, null, JSON.stringify(bad));
  }
  assert.equal(metrics.redundancy({ unneeded: 1, actions: 4 }).value, 0.25);
  assert.equal(metrics.redundancy({ unneeded: 0, actions: 0 }).value, null);
  assert.equal(metrics.redundancy({ unneeded: null, actions: 4 }).value, null);
});

test('the command reports the same trust and test numbers as the report', (t) => {
  const project = scaffolded(t);
  const data = trust({}, { judged: (label) => label });
  const verdicts = data.judges.get(JUDGE);
  put(project, 'evals/labels.jsonl', jsonl(data.labels));
  put(project, `evals/judges/${JUDGE}.jsonl`, jsonl(verdicts));
  const r = node(join(project, 'evals/metrics.mjs'), [], { cwd: project });
  assert.equal(r.code, 0, r.stdout + r.stderr);
  const [judge] = r.json.failureModes.find((m) => m.failureMode === JUDGE).judges;
  assert.deepEqual([judge.trusted, judge.splits.test.tpr.total, judge.splits.test.tnr.total], [true, 50, 50]);
});
