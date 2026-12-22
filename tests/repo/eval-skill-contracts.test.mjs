// The examples in contracts.md are what PR 3 codes against, so they must parse and agree.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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

const byEvent = (events, event) => events.filter((e) => e.event === event);
const roots = () => byEvent(lines('recordings'), 'start').filter((e) => e.parent === null);
const pairs = () => [...cases().keys()].flatMap((id) => Array.from({ length: plan().trials }, (_, i) => `${id}/${i + 1}`)).sort();

test('recordings are complete traces, one for each case and trial', () => {
  const events = lines('recordings');
  const starts = byEvent(events, 'start');
  assert.ok(starts.length > 1);
  for (const s of starts) assert.equal(byEvent(events, 'end').filter((e) => e.span === s.span && e.trace === s.trace).length, 1, s.span);
  for (const s of starts.filter((e) => e.parent)) assert.ok(starts.some((p) => p.span === s.parent && p.trace === s.trace), s.span);
  assert.deepEqual(roots().map((r) => `${r.case}/${r.trial}`).sort(), pairs());
});

test('replay results point at the recording of the same case and trial', () => {
  const results = lines('results');
  const expected = [...cases().values()].flatMap((c) => c.failureModes.map((m) => `${c.id}/${m}`));
  assert.deepEqual(results.map((r) => `${r.case}/${r.failureMode}`).sort(), expected.sort());
  for (const r of results) {
    const root = roots().find((e) => e.trace === r.trace);
    assert.deepEqual([r.mode, root?.case, root?.trial], ['replay', r.case, r.trial]);
    assert.equal(r.evaluator, modes().get(r.failureMode).evaluator.type);
    assert.equal(Object.hasOwn(r.judge ?? {}, 'trusted'), false);
    assert.equal(Object.hasOwn(r.usage, 'cost'), true);
  }
});

test('labels and judge verdicts join on trace, failure mode, split and rubric version', () => {
  const [labels, verdicts] = ['labels', 'judges'].map(lines);
  const judged = [...modes().values()].find((m) => m.evaluator.type === 'judge');
  assert.ok(labels.length > 0 && verdicts.length > 0 && judged);
  const traces = new Set(roots().map((r) => r.trace));
  for (const l of labels) assert.ok(traces.has(l.trace) && modes().has(l.failureMode) && l.rubricVersion === '0.1', l.id);
  for (const v of verdicts) {
    assert.deepEqual(Object.keys(v).sort(), ['at', 'model', 'promptVersion', 'reasoning', 'rubricVersion', 'split', 'trace', 'verdict']);
    const label = labels.find((l) => l.trace === v.trace && l.failureMode === judged.id);
    assert.deepEqual([label?.split, label?.rubricVersion], [v.split, v.rubricVersion]);
  }
});

const canonical = (value) => {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
};

test('the stated digest is the canonical digest of the example plan', () => {
  const stated = /Digest of the example plan: `([0-9a-f]{64})`/.exec(readSkill('references/contracts.md'))?.[1];
  assert.equal(stated, createHash('sha256').update(canonical(plan())).digest('hex'));
});

test('money carries a currency and the evaluator argument is testCase', () => {
  const contracts = readSkill('references/contracts.md');
  assert.deepEqual(Object.keys(plan().ceilings.spend).sort(), ['amount', 'currency']);
  assert.match(plan().ceilings.spend.currency, /^[A-Z]{3}$/);
  assert.doesNotMatch(contracts, /spendUsd|costUsd|judge\.trusted/);
  assert.match(contracts, /evaluate\(\{ testCase, output, trace \}\)/);
});

test('the contract states the trust, label, gate and trace count rules', () => {
  const contracts = readSkill('references/contracts.md');
  for (const phrase of [/in total across train, dev and test/, /computed on test only/, /zero denominator means not trusted/,
    /awaiting label/, /different split means not trusted/, /cases times trials/, /blocked/, /outranks `UNPROVEN`/, /lists every gap/, /never converted/]) assert.match(contracts, phrase);
  assert.match(contracts, /\| `evaluator\.humanLabels` \|[^\n]*0 or more/);
});

test('the contract states the rules the scripts added', () => {
  const contracts = readSkill('references/contracts.md');
  for (const phrase of [/not run offline/, /makes the suite check `UNPROVEN`/, /whose `component` matches/, /more than 64 levels/,
    /must not repeat/, /no case in `cases.jsonl`/, /lacks a required field/, /`call`/, /Zero spend or zero calls blocks every live call/,
    /ends that request, not the run/, /--trace-count/, /case-drift/, /plan-drift/, /rubric-drift/,
    /## What this does not protect against/, /does not stop someone who edits both/, /eval-approved-v1/, /not the current code/, /--digest/]) assert.match(contracts, phrase);
});

test('the contract and SKILL.md state the recording, import and judge prompt rules', () => {
  const contracts = readSkill('references/contracts.md');
  for (const phrase of [/`tracing\.record`/, /\| `dropped` \|/, /\| `lost` \|/, /trace-shortened/, /`evals\/labelled\/`/, /recording-failed/,
    /<failure-mode-id>-v<MAJOR\.MINOR>/, /## Platform export/, /run\(\{ testCase, call, trace \}\)/]) assert.match(contracts, phrase);
  const skill = readSkill('SKILL.md');
  for (const phrase of [/tracing\.record/, /scripts\/judge-prompt\.mjs/, /metrics\.mjs/, /import-traces\.mjs/, /trace\.mjs/, /phoenix\.mjs/,
    /not been run against a Phoenix server/]) assert.match(skill, phrase);
});
