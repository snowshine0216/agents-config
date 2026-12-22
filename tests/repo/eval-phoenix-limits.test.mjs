// Per-item attributes must not push anything out of a span.
import test from 'node:test';
import assert from 'node:assert/strict';
import { walk, read } from './eval-skill-helpers.mjs';
import { createPhoenixSink, createRecorder, exportOf, fakeOtel, importFile, platformProject } from './eval-phoenix-helpers.mjs';

const IDS = Array.from({ length: 200 }, (_, i) => `doc-${i}`);
const spansWith = async (documents) => {
  const otel = fakeOtel();
  const sink = await createPhoenixSink({ projectName: 'app-dev', load: otel.load });
  const recorder = createRecorder({ write: sink.write, allow: ['question'] });
  await recorder.run({ name: 'ask', versions: { code: 'c' } }, () => recorder.retrieval('search', { question: 'q' }, (s) => {
    s.set({ documents, output: { found: 1 } });
  }));
  return otel.spans;
};
const retrievalOf = (spans) => spans.find((s) => s.attributes['eval.kind'] === 'retrieval');

test('200 documents all leave the application, and nothing set after them is lost', async () => {
  const span = retrievalOf(await spansWith(IDS));
  assert.deepEqual(JSON.parse(span.attributes['eval.documents']), IDS);
  const flat = Object.keys(span.attributes).filter((k) => k.startsWith('retrieval.documents.'));
  assert.ok(flat.length > 0 && flat.length <= 50, `${flat.length} per-document attributes`);
  assert.ok(Object.keys(span.attributes).length < 100);
  for (const key of ['eval.status', 'output.value', 'retrieval.documents.19.document.id']) assert.ok(key in span.attributes, key);
});

const importedDocuments = async (t, edit) => {
  const spans = await exportOf();
  const root = spans.find((s) => s.parent_id === null);
  const child = spans.find((s) => s.parent_id === root.context.span_id);
  child.attributes = { ...child.attributes, ...edit };
  const project = platformProject(t);
  importFile(project, { spans, annotations: [] });
  const events = walk(`${project}/evals/recordings`).flatMap((f) => read(f).trim().split('\n').map((l) => JSON.parse(l)));
  return events.find((e) => e.event === 'end' && e.span === child.context.span_id);
};

test('the importer prefers the full list over the per-document attributes', async (t) => {
  const end = await importedDocuments(t, { 'eval.documents': JSON.stringify(IDS), 'retrieval.documents.0.document.id': 'doc-0' });
  assert.deepEqual(end.documents, IDS);
});

test('an unreadable document list is counted, not taken from the partial attributes as complete', async (t) => {
  const end = await importedDocuments(t, { 'eval.documents': '["doc-0", "do', 'retrieval.documents.0.document.id': 'doc-0' });
  assert.equal(end.documents, undefined);
  assert.ok(end.dropped > 0);
});
