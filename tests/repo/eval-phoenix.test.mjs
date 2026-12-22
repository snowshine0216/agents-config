// The optional Phoenix sink: masked before export, and never in the application's way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { scaffolded } from './eval-suite-helpers.mjs';
import { ROOT, read, readSkill } from './eval-skill-helpers.mjs';
import { approve } from './eval-tamper-helpers.mjs';
import { ALLOW, PLAN, TEMPLATE, createPhoenixSink, createRecorder, fakeOtel } from './eval-phoenix-helpers.mjs';

const work = (sink) => {
  const recorder = createRecorder({ write: sink.write, allow: ['question'] });
  return recorder.run({ name: 'ask', input: { question: 'q', token: 'SECRET-in' } }, async (root) => {
    await recorder.tool('send', { password: 'SECRET-tool' }, async () => 'ok').catch(() => {});
    await assert.rejects(recorder.tool('boom', {}, async () => { throw new Error('SECRET-error'); }));
    root.set({ output: { apiKey: 'SECRET-out' } });
    return 'answer';
  });
};

test('the application works with the package missing, and says so', async () => {
  const sink = await createPhoenixSink({ projectName: 'app-dev' });
  assert.equal(await work(sink), 'answer');
  assert.equal(sink.status().available, false);
  assert.ok(sink.status().failures > 0);
  await sink.shutdown();
});

test('masked fields never reach the exporter, and nothing else is instrumented', async () => {
  const otel = fakeOtel();
  const sink = await createPhoenixSink({ projectName: 'app-dev', load: otel.load });
  assert.equal(await work(sink), 'answer');
  assert.equal(otel.spans.length, 3);
  assert.doesNotMatch(JSON.stringify(otel.spans), /SECRET/);
  assert.deepEqual([otel.registered[0].global, otel.registered[0].batch], [false, true]);
});

test('an exporter that throws never breaks the work', async () => {
  const otel = fakeOtel({ onEnd: () => { throw new Error('collector down'); }, shutdown: async () => { throw new Error('down'); } });
  const sink = await createPhoenixSink({ projectName: 'app-dev', load: otel.load });
  assert.equal(await work(sink), 'answer');
  assert.equal(sink.status().failures, 3);
  await sink.shutdown();
});

test('an exporter that hangs does not hold the work or the shutdown', async () => {
  const otel = fakeOtel({ shutdown: () => new Promise(() => {}) });
  const sink = await createPhoenixSink({ projectName: 'app-dev', load: otel.load, shutdownMs: 30 });
  const began = performance.now();
  assert.equal(await work(sink), 'answer');
  await sink.shutdown();
  assert.ok(performance.now() - began < 2000);
  assert.equal(sink.status().failures, 1);
});

test('only a Phoenix plan gets the Phoenix files', (t) => {
  const files = ['phoenix.mjs', 'import-traces.mjs', 'lib/phoenix-export.mjs', 'lib/phoenix-labels.mjs', 'lib/import-write.mjs'];
  const local = scaffolded(t);
  const phoenix = approve(t, PLAN());
  const langfuse = approve(t, { ...PLAN(), tracing: { mode: 'platform', platform: 'langfuse', instrument: [], record: [] } });
  for (const file of files) {
    assert.deepEqual([local, phoenix, langfuse].map((p) => existsSync(join(p, 'evals', file))), [false, true, false], file);
  }
  assert.ok(ALLOW.length);
});

test('the guide gives the label name, the export fields and the setup rules', () => {
  const guide = readSkill('references/guide/agents-and-traces.md');
  for (const phrase of [/<failure-mode-id>-v<version>/, /span_annotations/, /setup rules below were not tried/,
    /PHOENIX_SECRET/, /PHOENIX_TELEMETRY_ENABLED=false/, /No converter is provided/]) assert.match(guide, phrase);
});

test('the sink, the guide and SKILL.md state what was tried, and what status() cannot see', () => {
  const sources = [read(join(TEMPLATE, 'phoenix.mjs')), readSkill('references/guide/agents-and-traces.md'), readSkill('SKILL.md')];
  for (const text of sources) {
    assert.match(text, /phoenix-otel`? 3\.1\.1/);
    assert.match(text, /local fake collector/);
    assert.match(text, /Phoenix 23\.2\.0/);
    assert.match(text, /without authentication|no authentication/);
    for (const untried of [/(hand labelling|labelling by hand) in the web page/, /API keys/, /other (Phoenix )?versions/]) assert.match(text, untried);
    assert.doesNotMatch(text, /not been run against a Phoenix server|documentation only|Not tried\./);
  }
  for (const text of sources.slice(0, 2)) assert.match(text, /only that the package loaded[\s\S]*may never show[\s\S]*--trace-count/);
  const guide = sources[1];
  for (const phrase of [/`PHOENIX_TELEMETRY_ENABLED`[^.]*unset or `true`[^.]*Scarf and Reo\.dev/, /http:\/\/localhost:6006/, /gRPC/,
    /whole seconds/, /label it again/]) assert.match(guide, phrase);
  for (const name of ['phoenix-export', 'phoenix-labels']) {
    assert.match(read(join(TEMPLATE, `lib/${name}.mjs`)), /Phoenix 23\.2\.0/, name);
  }
  const plan = read(join(ROOT, 'docs/plans/2026-12-22-eval-skill.md'));
  assert.match(plan, /23\.2\.0/);
  assert.doesNotMatch(plan, /wrong-join-v1\b/);
  assert.match(plan, /-v<MAJOR\.MINOR>/);
  assert.match(plan, /`tracing\.record`/);
});
