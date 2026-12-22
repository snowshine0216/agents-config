// An export captured from a real Phoenix server imports and reports as planted. No server, network or
// package is needed. Versions and capture date: fixtures/eval-phoenix/README.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { read } from './eval-skill-helpers.mjs';
import { put } from './eval-suite-helpers.mjs';
import { approve, threeCases } from './eval-tamper-helpers.mjs';
import { annotation, exportOf, importFile, verdictOf } from './eval-phoenix-helpers.mjs';

const FIXTURE = join(import.meta.dirname, 'fixtures/eval-phoenix/real-export.json');
const real = () => JSON.parse(read(FIXTURE));
const IDS = ['case-good', 'case-bad', 'case-long'];

const realPlan = () => {
  const plan = threeCases({ tracing: { mode: 'platform', platform: 'phoenix', instrument: [], record: ['question', 'sql', 'raw'] } });
  const renamed = Object.fromEntries(plan.cases.map((c, i) => [c.id, IDS[i]]));
  return { ...plan,
    cases: plan.cases.map((c, i) => ({ ...c, id: IDS[i], input: { question: IDS[i] === 'case-long' ? 'x'.repeat(4500) : `synthetic ${IDS[i]}` } })),
    controls: plan.controls.map((c) => ({ ...c, case: renamed[c.case] ?? c.case })) };
};

const project = (t) => {
  const made = approve(t, realPlan());
  put(made, 'evals/evaluators/wrong-join.mjs', `export const evaluate = ({ output }) => (typeof output?.sql !== 'string'
  ? { verdict: 'UNPROVEN', reason: 'no sql' } : { verdict: output.sql.includes('o.id = c.id') ? 'FAIL' : 'PASS', reason: 'join' });\n`);
  return made;
};

const jsonlOf = (path) => read(path).trim().split('\n').map((l) => JSON.parse(l));
const recorded = (made) => readdirSync(join(made, 'evals/recordings'))
  .map((file) => jsonlOf(join(made, 'evals/recordings', file)));

test('the captured export imports to three traces and two human labels, and the report fails as planted', (t) => {
  const made = project(t);
  const r = importFile(made, real(), ['--labeler', 'tester']);
  assert.deepEqual(r.json.added, { traces: 3, labels: 2 }, r.stdout);
  assert.deepEqual(r.json.rejected.map((x) => x.reason), ['it is not a human label']);
  assert.deepEqual(jsonlOf(join(made, 'evals/labels.jsonl')).map((l) => [l.case, l.label, l.split]).sort(),
    [['case-bad', 'FAIL', 'dev'], ['case-good', 'PASS', 'dev']]);
  recorded(made).forEach((events) => assert.equal(events.find((e) => e.documents).documents.length, 200));
  const report = verdictOf(made);
  assert.deepEqual([report.verdict, report.counts.pass, report.counts.fail, report.counts.unproven], ['FAIL', 2, 1, 0]);
  const again = importFile(made, real(), ['--labeler', 'tester']);
  assert.deepEqual([again.json.added, again.json.alreadyImported], [{ traces: 0, labels: 0 }, 3], again.stdout);
});

test('without authentication the annotations name no labeler', (t) => {
  const r = importFile(project(t), real());
  assert.equal(r.json.added.labels, 0, r.stdout);
  assert.equal(r.json.rejected.filter((x) => /names no labeler/.test(x.reason)).length, 2);
});

test('the fake exporter and annotation have the fields and time forms of the captured ones', async () => {
  const [span, ...rest] = await exportOf();
  const captured = real();
  const keys = (value) => Object.keys(value).sort();
  const form = (time) => time.replace(/\d/g, '0');
  assert.ok(rest.length);
  assert.deepEqual(keys(span), keys(captured.spans[0]));
  assert.equal(form(span.start_time), form(captured.spans[0].start_time));
  const fake = annotation(span);
  assert.deepEqual(keys(fake), keys(captured.annotations[0]));
  assert.deepEqual(keys(fake.result), keys({ label: 0, score: 0, explanation: 0 }));
  assert.equal(form(fake.updated_at), form(captured.annotations[0].updated_at));
});
