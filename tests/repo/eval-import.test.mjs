// An exported file becomes recordings and labels, and a local run and its export give the same verdict.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { jsonl, put, script, snapshot, tmp } from './eval-suite-helpers.mjs';
import { read, walk } from './eval-skill-helpers.mjs';
import { BAD, GOOD, SQLS, annotation, appRun, exportOf, importFile, platformProject, rootSpan, verdictOf } from './eval-phoenix-helpers.mjs';

const labels = (project) => (existsSync(join(project, 'evals/labels.jsonl'))
  ? read(join(project, 'evals/labels.jsonl')).trim().split('\n').map((l) => JSON.parse(l)) : []);
const recordings = (project) => (existsSync(join(project, 'evals/recordings')) ? readdirSync(join(project, 'evals/recordings')) : []);

for (const [name, sql, verdict] of [['passing', GOOD, 'PASS'], ['failing', BAD, 'FAIL']]) {
  test(`a ${name} run recorded locally and through an export gives the same verdict`, async (t) => {
    const sqls = { ...SQLS(), 'hard-case': sql };
    const [local, imported] = [platformProject(t), platformProject(t)];
    const events = [];
    await appRun((e) => events.push(e), sqls);
    put(local, 'evals/recordings/local.jsonl', jsonl(events));
    const r = importFile(imported, { spans: await exportOf(sqls), annotations: [] });
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.match(r.json.review, /before committing/);
    const [a, b] = [verdictOf(local), verdictOf(imported)];
    assert.deepEqual([a.verdict, a.counts, a.gaps.map((g) => g.kind)], [b.verdict, b.counts, b.gaps.map((g) => g.kind)]);
    assert.equal(a.verdict, verdict, JSON.stringify(a.gaps));
  });
}

test('a missing span rejects its trace, and the report is UNPROVEN', async (t) => {
  const spans = await exportOf();
  const root = rootSpan(spans, 'hard-case');
  const child = spans.find((s) => s.parent_id === root.context.span_id && s.name === 'write');
  for (const gone of [child, root]) {
    const project = platformProject(t);
    const r = importFile(project, { spans: spans.filter((s) => s !== gone), annotations: [annotation(root)] });
    assert.equal(r.code, 1, r.stdout);
    assert.equal(r.json.added.traces, 2);
    assert.equal(labels(project).length, 0);
    assert.equal(verdictOf(project).verdict, 'UNPROVEN');
  }
});

const BROKEN = [
  ['a span with no end', (s) => ({ ...s, end_time: null }), /no end/],
  ['a missing parent', (s) => ({ ...s, parent_id: 'ffffffffffffffff' }), /missing parent|root/],
  ['an unknown span kind', (s) => ({ ...s, span_kind: 'EMBEDDING', attributes: { ...s.attributes, 'eval.kind': undefined } }), /kind/],
  ['a time without a zone', (s) => ({ ...s, start_time: '2026-12-22T10:00:00' }), /time/],
];
for (const [name, edit, reason] of BROKEN) {
  test(`rejects ${name}`, async (t) => {
    const spans = await exportOf();
    const bad = spans.find((s) => s.name === 'write');
    const project = platformProject(t);
    const r = importFile(project, { spans: spans.map((s) => (s === bad ? edit(s) : s)), annotations: [] });
    assert.deepEqual([r.code, r.json.added.traces], [1, 2], r.stdout);
    assert.match(r.json.rejected[0].reason, reason);
  });
}

test('rejects a duplicated span, and two traces for one case and trial', async (t) => {
  const spans = await exportOf();
  const doubled = importFile(platformProject(t), { spans: [...spans, spans.find((s) => s.name === 'write')], annotations: [] });
  assert.match(doubled.json.rejected[0].reason, /twice/);
  const again = spans.map((s) => ({ ...s, context: { ...s.context, trace_id: `a${s.context.trace_id.slice(1)}` } }));
  const project = platformProject(t);
  const two = importFile(project, { spans: [...spans, ...again], annotations: [] });
  assert.deepEqual([two.code, two.json.added.traces, recordings(project)], [1, 0, []], two.stdout);
});

const LABELS = [
  ['a judge or code annotation', { annotator_kind: 'LLM' }, /not a human label/],
  ['an unknown label', { result: { label: 'pass', explanation: 'x' } }, /PASS or FAIL/],
  ['a name without a rubric version', { name: 'wrong-join' }, /version/],
  ['a short version', { name: 'wrong-join-v1' }, /version/],
  ['an unknown failure mode', { name: 'other-mode-v0.1' }, /failure mode/],
  ['a version above the rubric', { name: 'wrong-join-v9.0' }, /newer/],
  ['no note', { result: { label: 'PASS' } }, /note/],
  ['no labeler', { user_id: null }, /labeler/],
];
for (const [name, edit, reason] of LABELS) {
  test(`never makes a label from ${name}`, async (t) => {
    const spans = await exportOf();
    const project = platformProject(t);
    const r = importFile(project, { spans, annotations: [annotation(rootSpan(spans, 'hard-case'), edit)] });
    assert.deepEqual([r.code, labels(project)], [1, []], r.stdout);
    assert.match(JSON.stringify(r.json.rejected), reason);
  });
}

test('an annotation below the root span, or on an unknown span, is rejected', async (t) => {
  const spans = await exportOf();
  const child = spans.find((s) => s.name === 'write');
  const r = importFile(platformProject(t), { spans, annotations: [annotation(child),
    annotation(child, { span_id: 'eeeeeeeeeeeeeeee' })] });
  assert.match(r.json.rejected[0].reason, /root span/);
  assert.match(r.json.rejected[1].reason, /not in the export/);
});

test('importing twice adds nothing, and a relabel is appended', async (t) => {
  const spans = await exportOf();
  const root = rootSpan(spans, 'hard-case');
  const project = platformProject(t);
  const data = { spans, annotations: [annotation(root)] };
  assert.deepEqual(importFile(project, data).json.added, { traces: 3, labels: 1 });
  const before = snapshot(join(project, 'evals'));
  const again = importFile(project, data);
  assert.deepEqual([again.code, again.json.added], [0, { traces: 0, labels: 0 }], again.stdout);
  assert.deepEqual(snapshot(join(project, 'evals')), before);
  const relabel = annotation(root, { result: { label: 'FAIL', explanation: 'wrong' }, updated_at: '2026-12-22T11:00:00+00:00' });
  assert.equal(importFile(project, { spans, annotations: [relabel] }).json.added.labels, 1);
  assert.deepEqual(labels(project).map((l) => [l.label, l.case, l.rubricVersion]), [['PASS', 'hard-case', '0.1'], ['FAIL', 'hard-case', '0.1']]);
});

test('an existing recording is never overwritten', async (t) => {
  const project = platformProject(t);
  importFile(project, { spans: await exportOf(), annotations: [] });
  const before = snapshot(join(project, 'evals'));
  const changed = await exportOf({ ...SQLS(), 'hard-case': BAD });
  const r = importFile(project, { spans: changed, annotations: [] });
  assert.equal(r.code, 1);
  assert.match(JSON.stringify(r.json.rejected), /not overwritten/);
  assert.deepEqual(snapshot(join(project, 'evals')), before);
});

test('only allowed fields enter the suite, and a cut output cannot give PASS', async (t) => {
  const spans = await exportOf();
  const root = rootSpan(spans, 'hard-case');
  root.attributes = { ...root.attributes, 'output.value': JSON.stringify({ sql: GOOD, apiKey: 'SECRET-1' }), 'llm.input_messages.0': 'SECRET-2' };
  const project = platformProject(t);
  importFile(project, { spans, annotations: [] });
  const all = recordings(project).map((f) => read(join(project, 'evals/recordings', f))).join('');
  assert.doesNotMatch(all, /SECRET/);
  const report = verdictOf(project);
  assert.deepEqual([report.verdict, report.gaps.map((g) => g.kind)], ['UNPROVEN', ['trace-shortened']]);
});

test('a trace with no case is kept apart from the recordings', async (t) => {
  const project = platformProject(t);
  const spans = (await exportOf()).map((s) => ({ ...s, attributes: { ...s.attributes, 'eval.case': undefined, 'eval.trial': undefined } }));
  const root = spans.find((s) => s.parent_id === null);
  const r = importFile(project, { spans, annotations: [annotation(root)] }, ['--labeler', 'owner']);
  assert.equal(r.code, 0, r.stdout);
  assert.deepEqual([recordings(project), readdirSync(join(project, 'evals/labelled')).length, labels(project).length], [[], 3, 1]);
});

test('a partial page, another shape or a linked folder is refused', async (t) => {
  const spans = await exportOf();
  const project = platformProject(t);
  for (const data of [{ spans, annotations: [], next_cursor: 'abc' }, { data: spans }, [], { spans: 1, annotations: [] }]) {
    assert.equal(importFile(project, data).code, 2, JSON.stringify(data).slice(0, 40));
  }
  const outside = tmp(t);
  symlinkSync(outside, join(project, 'evals/recordings'));
  assert.equal(importFile(project, { spans, annotations: [] }).code, 2);
  assert.deepEqual(readdirSync(outside), []);
});

test('a negative count in the export cannot hide that fields were left out', async (t) => {
  const spans = await exportOf();
  const root = rootSpan(spans, 'hard-case');
  root.attributes = { ...root.attributes, 'eval.end_dropped': -9, 'output.value': JSON.stringify({ sql: GOOD, note: 'x' }) };
  const project = platformProject(t);
  importFile(project, { spans, annotations: [] });
  assert.equal(verdictOf(project).verdict, 'UNPROVEN');
});

test('a span ID used in two traces takes no label', async (t) => {
  const spans = await exportOf();
  const root = rootSpan(spans, 'hard-case');
  const other = { ...root, context: { trace_id: 'ab', span_id: root.context.span_id } };
  const project = platformProject(t);
  const r = importFile(project, { spans: [...spans, other], annotations: [annotation(root)] });
  assert.deepEqual([r.code, labels(project)], [1, []], r.stdout);
  assert.match(JSON.stringify(r.json.rejected), /more than one span/);
});

test('a Phoenix suite passes the suite check and imports nothing outside itself', async (t) => {
  const project = platformProject(t);
  importFile(project, { spans: await exportOf(), annotations: [] });
  const checked = script('check-suite.mjs', ['--project', project]);
  assert.equal(checked.code, 0, checked.stdout);
  for (const file of walk(join(project, 'evals')).filter((p) => p.endsWith('.mjs'))) {
    assert.doesNotMatch(read(file), /\.agents|skills\/eval/, file);
    for (const [, from] of read(file).matchAll(/from '([^']+)'/g)) assert.match(from, /^(node:|\.\.?\/)/, file);
  }
});
