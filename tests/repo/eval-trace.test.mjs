// The recorder: what happened is visible, and recording never changes the wrapped work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { put, tmp } from './eval-suite-helpers.mjs';
import { ROOT_META, TRACE, byTrace, createRecorder, endOf, events, starts, traceProblems } from './eval-trace-helpers.mjs';

const recorder = (t, options = {}) => {
  const path = join(tmp(t), 'traces/run.jsonl');
  return { path, ...createRecorder({ path, ...options }) };
};
const problems = (path) => [...byTrace(events(path)).values()].flatMap(traceProblems);

test('a thrown error is recorded and rethrown, without its message', async (t) => {
  const r = recorder(t);
  const boom = new TypeError('token sk-SECRET-1 rejected');
  await assert.rejects(r.run(ROOT_META, () => r.tool('lookup', {}, async () => { throw boom; })), (e) => e === boom);
  const end = endOf(events(r.path), 'lookup');
  assert.deepEqual([end.status, end.error.type], ['error', 'TypeError']);
  assert.doesNotMatch(JSON.stringify(events(r.path)), /SECRET/);
  assert.deepEqual(problems(r.path), []);
});

test('a timeout is recorded as a timeout', async (t) => {
  const r = recorder(t);
  const late = Object.assign(new Error('late'), { timedOut: true });
  await assert.rejects(r.run(ROOT_META, () => r.span({ kind: 'model', name: 'slow' }, async () => { throw late; })));
  assert.equal(endOf(events(r.path), 'slow').status, 'timeout');
});

test('a process killed mid-span leaves a start without an end', (t) => {
  const path = join(tmp(t), 'run.jsonl');
  const code = `import { createRecorder } from ${JSON.stringify(pathToFileURL(TRACE).href)};
    const r = createRecorder({ path: ${JSON.stringify(path)} });
    r.run({ case: 'c1', trial: 1 }, () => r.tool('send', {}, () => process.kill(process.pid, 'SIGKILL')));`;
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', code], { timeout: 20000 });
  assert.equal(child.signal, 'SIGKILL');
  assert.equal(starts(events(path)).length, 2);
  assert.match(problems(path).join(), /does not have exactly one end/);
});

test('an unreadable reply is a failed parse after a saved raw reply', async (t) => {
  const r = recorder(t, { allow: ['raw'] });
  await assert.rejects(r.run(ROOT_META, async () => {
    const raw = await r.span({ kind: 'model', name: 'write' }, async (s) => { s.set({ output: { raw: '{oops' } }); return '{oops'; });
    return r.parse('read', raw, JSON.parse);
  }), SyntaxError);
  const all = events(r.path);
  assert.deepEqual([endOf(all, 'write').status, endOf(all, 'write').output.raw], ['ok', '{oops']);
  assert.equal(endOf(all, 'read').status, 'error');
  assert.ok(all.indexOf(endOf(all, 'write')) < all.findIndex((e) => e.kind === 'parse'));
});

test('a parser that gives nothing back is a failed parse, and its value is unchanged', async (t) => {
  const r = recorder(t);
  assert.equal(await r.run(ROOT_META, () => r.parse('read', 'x', () => undefined)), undefined);
  assert.equal(endOf(events(r.path), 'read').status, 'error');
});

test('parallel and nested calls keep their own parents, and retries name what they retry', async (t) => {
  const r = recorder(t);
  const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
  const branch = (name, ms) => r.tool(name, {}, async () => { await wait(ms); return r.tool(`${name}-child`, {}, () => name); });
  await r.run(ROOT_META, async () => {
    await Promise.all([branch('a', 5), branch('b', 1)]);
    const first = await r.span({ kind: 'model', name: 'try1' }, (s) => s.id);
    return r.span({ kind: 'model', name: 'try2', retryOf: first }, () => 1);
  });
  const by = Object.fromEntries(starts(events(r.path)).map((s) => [s.name, s]));
  assert.deepEqual([by['a-child'].parent, by['b-child'].parent], [by.a.span, by.b.span]);
  assert.deepEqual([by.a.parent, by.b.parent, by.try2.retryOf], [by.request.span, by.request.span, by.try1.span]);
  assert.deepEqual(problems(r.path), []);
});

test('a span with no parent context is visible as broken, and counted', async (t) => {
  const r = recorder(t);
  assert.equal(r.tool('lonely', {}, () => 7), 7);
  assert.equal(r.stats().orphans, 1);
  assert.match(problems(r.path).join(), /missing parent/);
});

test('only named fields are recorded, at every depth, and planted secrets never reach the file', (t) => {
  const r = recorder(t, { allow: ['question', 'user.id', 'rows', 'answer', 'raw'] });
  const input = { question: 'q', user: { id: 'u1', token: 'SECRET-a' }, apiKey: 'SECRET-b', rows: [{ password: 'SECRET-c' }] };
  const output = { answer: 'ok', thinking: 'SECRET-d', raw: '<thinking>SECRET-e</thinking>done', header: 'SECRET-f' };
  const out = r.run({ ...ROOT_META, input }, (s) => { s.set({ output, endState: { cookie: 'SECRET-g' } }); return output; });
  assert.equal(out, output);
  const text = JSON.stringify(events(r.path));
  assert.doesNotMatch(text, /SECRET/);
  const [start, end] = events(r.path);
  assert.deepEqual([start.input.question, start.input.user, end.output.answer, end.output.raw], ['q', { id: 'u1' }, 'ok', 'done']);
  assert.ok(start.dropped >= 3 && end.dropped >= 2);
});

test('nothing is recorded when no field is named', (t) => {
  const r = recorder(t);
  r.run({ ...ROOT_META, input: { question: 'SECRET' } }, () => 1);
  assert.doesNotMatch(JSON.stringify(events(r.path)), /SECRET/);
});

test('long text is shortened with its original length', (t) => {
  const r = recorder(t, { allow: ['text', 'list'], maxChars: 10 });
  r.run({ ...ROOT_META, input: { text: 'x'.repeat(5_000_000), list: Array.from({ length: 5000 }, () => 1) } }, () => 1);
  const [start] = events(r.path);
  assert.equal(start.input.text.length, 10);
  assert.equal(start.input.list.length, 1000);
  const sha256 = createHash('sha256').update('x'.repeat(5_000_000)).digest('hex');
  assert.deepEqual(start.truncated, [{ field: 'input.text', originalLength: 5_000_000, sha256 }, { field: 'input.list', originalLength: 5000 }]);
});

test('circular, unserializable and hostile values never break the work', (t) => {
  const r = recorder(t, { allow: ['a', 'a.self', 'big', 'fn', 'bad', 'n'] });
  const a = {};
  a.self = a;
  let read = 0;
  const input = { a, big: 10n, fn: () => 1, n: NaN, get bad() { read += 1; return 'x'; } };
  const out = r.run({ ...ROOT_META, input }, () => input);
  assert.equal(out, input);
  assert.equal(read, 0, 'a getter of the work is never run by the recorder');
  assert.equal(events(r.path).length, 2);
  const proxy = new Proxy({}, { ownKeys: () => { throw new Error('no'); } });
  assert.equal(r.run({ ...ROOT_META, input: proxy }, () => 3), 3);
});

test('an unwritable folder leaves the work and its value alone, and is counted', async (t) => {
  const dir = tmp(t);
  put(dir, 'file', 'x');
  const r = createRecorder({ path: join(dir, 'file/run.jsonl') });
  assert.equal(await r.run(ROOT_META, async () => 42), 42);
  assert.equal(r.stats().failures, 2);
});

test('a lost event marks the trace as incomplete', (t) => {
  const written = [];
  const write = (e) => { if (e.event === 'start' && e.kind === 'tool') throw new Error('disk full'); written.push(e); };
  const failingBoth = (e) => { if (e.span === 's2') throw new Error('disk full'); written.push(e); };
  for (const writer of [write, failingBoth]) {
    written.length = 0;
    const r = createRecorder({ write: writer });
    assert.equal(r.run(ROOT_META, () => r.tool('send', {}, () => 'sent')), 'sent');
    assert.ok(r.stats().failures > 0);
    assert.notDeepEqual(traceProblems(written), []);
  }
});

test('a Map or Set in an output is counted as left out, not recorded as empty', (t) => {
  const r = recorder(t, { allow: ['found'] });
  r.run(ROOT_META, (s) => s.set({ output: { found: new Map([['a', 1]]) } }));
  r.run(ROOT_META, (s) => s.set({ output: new Set([1]) }));
  const ends = events(r.path).filter((e) => e.event === 'end');
  assert.deepEqual(ends.map((e) => [e.output?.found, e.dropped > 0]), [[undefined, true], [undefined, true]]);
});

test('something thrown that is not an Error still has a type', async (t) => {
  const r = recorder(t);
  for (const thrown of ['SECRET text', undefined]) {
    await assert.rejects(r.run(ROOT_META, async () => { throw thrown; }), (e) => e === thrown);
  }
  assert.deepEqual(events(r.path).filter((e) => e.event === 'end').map((e) => [e.status, e.error.type]), [['error', 'Error'], ['error', 'Error']]);
  assert.doesNotMatch(JSON.stringify(events(r.path)), /SECRET/);
});
