// The examples in contracts.md are what PR 3 codes against, so they must parse and agree.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readSkill } from './eval-skill-helpers.mjs';

const fences = () => [...readSkill('references/contracts.md').matchAll(/^```(\w+) ?([\w-]*)\n([\s\S]*?)^```/gm)]
  .map(([, lang, tag, body]) => ({ lang, tag, body }));
const body = (tag) => {
  const found = fences().filter((f) => f.tag === tag);
  assert.equal(found.length, 1, `expected one ${tag} example`);
  return found[0].body;
};
const lines = (tag) => body(tag).trim().split('\n').map((l) => JSON.parse(l));
const plan = () => JSON.parse(body('plan'));
const modes = () => new Map(plan().failureModes.map((m) => [m.id, m]));
const cases = () => new Map(lines('cases').map((c) => [c.id, c]));

test('every JSON and JSONL example parses', () => {
  const json = fences().filter((f) => ['json', 'jsonl'].includes(f.lang));
  assert.ok(json.length >= 6, `only ${json.length} examples`);
  for (const f of json) (f.lang === 'json' ? [f.body] : f.body.trim().split('\n')).forEach((t) => JSON.parse(t));
});

test('cases match the plan and point at known failure modes', () => {
  assert.ok(modes().size > 0 && cases().size > 1);
  assert.equal(cases().size, lines('cases').length, 'duplicate case id');
  assert.deepEqual(lines('cases'), plan().cases);
  for (const c of cases().values()) for (const id of c.failureModes) assert.ok(modes().has(id), id);
  for (const mode of modes().values()) {
    const own = [...cases().values()].filter((c) => c.failureModes.includes(mode.id));
    assert.ok(own.some((c) => c.level === 'outcome'), `${mode.id} has no outcome case`);
    if (mode.component) assert.ok(own.some((c) => c.component === mode.component), `${mode.id} has no component case`);
  }
});

test('controls give each failure mode a failing and a passing neighbour', () => {
  const controls = lines('controls');
  assert.deepEqual(controls, plan().controls);
  for (const c of controls) assert.ok(cases().get(c.case)?.failureModes.includes(c.failureMode), c.id);
  for (const id of modes().keys()) {
    const by = (expect) => controls.filter((c) => c.failureMode === id && c.expect === expect).map((c) => c.case);
    assert.ok(by('FAIL').some((c) => by('PASS').includes(c)), `${id} has no neighbour pair`);
  }
});

test('the rubric example has the fixed headings and matches the plan', () => {
  const rubric = body('rubric');
  const id = /^# Rubric: (\S+)$/m.exec(rubric)?.[1];
  const mode = modes().get(id);
  assert.ok(mode, `unknown rubric ${id}`);
  assert.deepEqual([...rubric.matchAll(/^## (.+)$/gm)].map((m) => m[1]),
    ['Definition', 'PASS', 'FAIL', 'Edge cases', 'Examples', 'Ignore', 'Changelog']);
  assert.match(rubric, /^- Version: 0\.1$/m);
  for (const text of [mode.rubric.definition, mode.rubric.pass, mode.rubric.fail]) assert.ok(rubric.includes(text), text);
  for (const e of mode.rubric.examples) assert.ok(rubric.includes(`| ${e.label} |`) && rubric.includes(e.why), e.why);
});

test('results, traces and labels refer to the same run', () => {
  const [results, events, labels] = ['results', 'trace', 'labels'].map(lines);
  const expected = [...cases().values()].flatMap((c) => c.failureModes.map((m) => `${c.id}/${m}`));
  assert.deepEqual(results.map((r) => `${r.case}/${r.failureMode}`).sort(), expected.sort());
  const starts = events.filter((e) => e.event === 'start');
  assert.ok(starts.length > 1);
  for (const s of starts) assert.equal(events.filter((e) => e.event === 'end' && e.span === s.span && e.trace === s.trace).length, 1, s.span);
  for (const s of starts.filter((e) => e.parent)) assert.ok(starts.some((p) => p.span === s.parent && p.trace === s.trace), s.span);
  const traces = new Set(starts.map((s) => s.trace));
  for (const r of results) assert.ok(traces.has(r.trace), `result trace ${r.trace}`);
  assert.ok(labels.length > 0);
  for (const l of labels) assert.ok(traces.has(l.trace) && modes().has(l.failureMode) && l.rubricVersion === '0.1', l.id);
});
