// Phoenix keeps annotation times to the whole second and updates an annotation in place, so a changed
// label can arrive with the same ID and time. The import never ignores such a change without saying so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { read } from './eval-skill-helpers.mjs';
import { annotation, exportOf, importFile, platformProject, rootSpan } from './eval-phoenix-helpers.mjs';

const lines = (project) => (existsSync(join(project, 'evals/labels.jsonl'))
  ? read(join(project, 'evals/labels.jsonl')).trim().split('\n').map((l) => JSON.parse(l)) : []);
// The latest line wins; equal times keep file order.
const counting = (project) => [...lines(project)].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).at(-1);
const at = (second) => `2026-12-22T10:00:0${second}+00:00`;

const setup = async (t) => {
  const project = platformProject(t);
  const spans = await exportOf();
  const send = (label, note = 'seen', second = 0, extra = {}) => importFile(project, { spans, annotations: [annotation(
    rootSpan(spans, 'hard-case'), { result: { label, explanation: note }, updated_at: at(second), ...extra })] });
  return { project, send };
};
const assertRefused = (r) => {
  assert.equal(r.code, 1, r.stdout);
  assert.equal(r.json.added.labels, 0, r.stdout);
  assert.match(r.json.rejected[0].reason, /label it again/, r.stdout);
  assert.equal(r.json.rejected[0].annotation, 'wrong-join-v0.1');
};

for (const [name, first, next] of [['PASS to FAIL', ['PASS'], ['FAIL']], ['FAIL to PASS', ['FAIL'], ['PASS']],
  ['a note-only change', ['PASS', 'totals match'], ['PASS', 'totals do not match']]]) {
  test(`${name} within one second is refused, not ignored, and a later second is taken`, async (t) => {
    const { project, send } = await setup(t);
    assert.equal(send(...first).code, 0);
    const before = lines(project);
    assertRefused(send(...next));
    assert.deepEqual(lines(project).slice(0, -1), before);
    assert.equal(counting(project).withdrawn, true);
    assertRefused(send(...next));
    assert.equal(lines(project).length, before.length + 1);
    assert.equal(send(next[0], next[1] ?? 'seen', 1).json.added.labels, 1);
    assert.deepEqual([counting(project).label, counting(project).note], [next[0], next[1] ?? 'seen']);
    assert.deepEqual(lines(project).slice(0, before.length), before, 'append only');
  });
}

test('PASS to FAIL to PASS in one second is never silently wrong', async (t) => {
  const { project, send } = await setup(t);
  send('PASS');
  assertRefused(send('FAIL'));
  const back = send('PASS');
  assertRefused(back);
  assert.deepEqual([lines(project).length, counting(project).withdrawn], [2, true]);
});

test('the same export twice adds nothing and rejects nothing', async (t) => {
  const { project, send } = await setup(t);
  send('PASS');
  const again = send('PASS');
  assert.deepEqual([again.code, again.json.added.labels, again.json.rejected, lines(project).length], [0, 0, [], 1], again.stdout);
});

test('an older export does not bring an old label back, and says that it differs', async (t) => {
  const { project, send } = await setup(t);
  send('PASS', 'seen', 0);
  send('FAIL', 'seen', 1);
  assertRefused(send('PASS', 'seen', 0));
  assert.deepEqual([counting(project).label, lines(project).length], ['FAIL', 2]);
});

test('an older export never imported before is not appended either', async (t) => {
  const { project, send } = await setup(t);
  send('FAIL', 'seen', 1);
  assertRefused(send('PASS', 'seen', 0));
  assert.equal(lines(project).length, 1);
});

test('two rubric versions labelled in one second import once and stay quiet afterwards', async (t) => {
  const project = platformProject(t);
  const spans = await exportOf();
  const root = rootSpan(spans, 'hard-case');
  const data = { spans, annotations: ['wrong-join-v0.1', 'wrong-join-v0.0']
    .map((name, i) => annotation(root, { id: `a${i}`, name })) };
  assert.equal(importFile(project, data).json.added.labels, 2);
  const again = importFile(project, data);
  assert.deepEqual([again.code, again.json.added.labels, counting(project).rubricVersion], [0, 0, '0.1'], again.stdout);
});
