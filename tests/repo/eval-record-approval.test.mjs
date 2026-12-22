// The recorded fields are part of the approved plan: they decide what private data is saved and sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { examplePlan, node, put, scaffolded, script, snapshot } from './eval-suite-helpers.mjs';
import { approve, editJson, threeCases } from './eval-tamper-helpers.mjs';
import { PLAN, exportOf, importFile, platformProject } from './eval-phoenix-helpers.mjs';
import { read } from './eval-skill-helpers.mjs';

const check = (tracing) => script('check-plan.mjs', [], { input: JSON.stringify({ ...examplePlan(), tracing }) });
const LOCAL = { mode: 'local', instrument: [] };

test('a plan must state the recorded fields, and may state none', () => {
  assert.equal(check({ ...LOCAL, record: [] }).code, 0);
  assert.equal(check({ ...LOCAL, record: ['question', 'user.id'] }).code, 0);
  for (const record of [undefined, 'question', [''], [1]]) {
    const r = check({ ...LOCAL, record });
    assert.equal(r.code, 1, JSON.stringify(record));
    assert.match(JSON.stringify(r.json.problems), /tracing\.record/);
  }
});

test('the summary the owner approves names the fields and where they go', () => {
  const local = check({ ...LOCAL, record: ['question', 'sql'] }).json.summary;
  assert.match(local, /question, sql.*saved to files/);
  assert.doesNotMatch(local, /sent to Phoenix/);
  const phoenix = check({ mode: 'platform', platform: 'phoenix', instrument: [], record: ['question'] }).json.summary;
  assert.match(phoenix, /question.*saved to files.*sent to Phoenix/);
  assert.match(check({ ...LOCAL, record: [] }).json.summary, /Recorded fields: none/);
});

test('a suite has no allowlist file of its own', (t) => {
  assert.equal(existsSync(join(scaffolded(t), 'evals/allow.json')), false);
});

const ADAPTER = `import { writeFileSync } from 'node:fs';
writeFileSync('loaded', '1');
export const versions = {};
export const run = async () => ({ sql: 'SELECT 1', password: 'PWLEAK' });
`;
const widen = (project) => editJson(project, 'evals/plan.json', (p) => ({ ...p, tracing: { ...p.tracing, record: [...p.tracing.record, 'password'] } }));
const live = (project) => node(join(project, 'evals/run.mjs'), ['--live', '--run', 'l'], { cwd: project });

test('live records exactly the fields of the approved plan', (t) => {
  const plan = threeCases({ tracing: { ...LOCAL, record: ['sql'] },
    ceilings: { spend: { amount: 1, currency: 'USD' }, calls: 1, retries: 0, requestTimeoutMs: 1000 } });
  const project = approve(t, plan);
  put(project, 'evals/adapter.mjs', ADAPTER);
  assert.equal(live(project).code, 0);
  const trace = read(join(project, 'evals/traces/l.jsonl'));
  assert.ok(trace.includes('SELECT 1'));
  assert.doesNotMatch(trace, /PWLEAK|Revenue/);
});

test('a field added after approval stops the live run before the adapter loads, and shows as drift', (t) => {
  const project = approve(t, threeCases());
  put(project, 'evals/adapter.mjs', ADAPTER);
  widen(project);
  assert.equal(live(project).code, 2);
  assert.equal(existsSync(join(project, 'loaded')), false);
  assert.equal(existsSync(join(project, 'evals/traces')), false);
  node(join(project, 'evals/run.mjs'), ['--run', 'r'], { cwd: project });
  const report = node(join(project, 'evals/report.mjs'), ['--run', 'r'], { cwd: project }).json;
  assert.ok(report.gaps.some((g) => g.kind === 'plan-drift'));
});

test('an import is refused when the plan is not the approved one, before anything is written', async (t) => {
  const spans = await exportOf();
  for (const edit of [widen, (project) => put(project, 'evals/approved.json',
    JSON.stringify({ schema: 'eval-approved-v1', digest: '0'.repeat(64) }))]) {
    const project = platformProject(t);
    edit(project);
    const before = snapshot(join(project, 'evals'));
    const r = importFile(project, { spans, annotations: [] });
    assert.equal(r.code, 2, r.stdout);
    assert.match(r.json.error, /not the approved plan/);
    assert.deepEqual(snapshot(join(project, 'evals')), before);
  }
  assert.ok(PLAN && readdirSync);
});
