// Portability: the same risks fed to two disposable projects (npm and Make, different trees and command names)
// must produce identical normalized rule verdicts and exit codes from the shared CLI.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DECODER, LEDGER, adapterFor, commitAll, createProject, moveFile, readJson, writeFiles } from './fixtures/portable-project.mjs';

const CLI = join(dirname(fileURLToPath(import.meta.url)), '../../scripts/trust-loop/trust-loop.mjs');
const cli = (...args) => {
  const res = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  return { code: res.status, json: res.stdout.trim().startsWith('{') ? JSON.parse(res.stdout) : null, stderr: res.stderr };
};
const configPath = (l) => join(dirname(l.runner), 'config.json');
const editConfig = (repo, l, patch) => writeFiles(repo, { [configPath(l)]: { ...readJson(repo, configPath(l)), ...patch } });
const editAdapter = (repo, fn) => writeFiles(repo, { '.trust-loop/adapter.json': fn(readJson(repo, '.trust-loop/adapter.json')) });

const correction = (l, base, over = {}) => ({ id: 'R1', ledger: 'R1', original: base, class: 'unit', assertion: 'decodes every field', controls: ['decodes the id'], expectedFailure: 'qty lost', kind: 'behavior-regression', tests: [l.runner], ...over });
const fixCandidate = (over) => (repo, l, base) => {
  writeFiles(repo, { [l.decoder]: DECODER.ok, [l.ledgerDoc]: `| Id | Correction |\n|---|---|\n| R0 | fixture |\n| R1 | decoder kept qty |\n` });
  editAdapter(repo, (a) => ({ ...a, corrections: [correction(l, base, over)] }));
};

// name -> { setup options, candidate change, optional post-run step, expected exit code and key verdicts }
const SCENARIOS = {
  'valid internal refactor': { change: (r, l) => writeFiles(r, { [l.decoder]: DECODER.refactor }), code: 0, expect: { 'boundary.validity': 'PASS', 'behavior.proof': 'PASS', 'impact.coverage': 'PASS', 'check.classes': 'PASS' } },
  'boundary: field check removed': { change: (r, l) => writeFiles(r, { [l.decoder]: DECODER.noGuard }), code: 1, expect: { 'boundary.validity': 'FAIL', 'behavior.proof': 'FAIL' } },
  'behavior: broken output': { change: (r, l) => writeFiles(r, { [l.decoder]: DECODER.dropsQty }), code: 1, expect: { 'behavior.proof': 'FAIL', 'impact.coverage': 'FAIL' } },
  'impact: neutral producer-only diff': { change: (r, l) => writeFiles(r, { [l.decoder]: `// neutral\n${DECODER.ok}` }), code: 0, expect: { 'impact.coverage': 'PASS' } },
  'impact: edge removed and consumer result omitted': {
    change: (r, l) => { writeFiles(r, { [l.decoder]: `// neutral\n${DECODER.ok}` }); editAdapter(r, (a) => ({ ...a, edges: [] })); editConfig(r, l, { omit: ['report totals match'] }); },
    code: 2, expect: { 'impact.coverage': 'UNPROVEN' } },
  'model: reviewed change': { setup: { adapter: { reviewedLedger: LEDGER.v2 } }, change: (r, l) => writeFiles(r, { [l.ledger]: LEDGER.v2 }), code: 0, expect: { 'model.scope': 'PASS', 'model.freshness': 'PASS' } },
  'model: broken ledger': { setup: { adapter: { reviewedLedger: LEDGER.v2 } }, change: (r, l) => writeFiles(r, { [l.ledger]: LEDGER.broken }), code: 1, expect: { 'model.scope': 'FAIL', 'model.freshness': 'UNPROVEN' } },
  'model: new event, candidate edits review record': {
    setup: { adapter: { reviewedLedger: LEDGER.v2 } },
    change: (r, l) => { writeFiles(r, { [l.ledger]: LEDGER.v2 }); editAdapter(r, (a) => ({ ...a, capabilities: a.capabilities.map((c) => (c.model ? { ...c, model: { ...c.model, events: ['post', 'refund'], reviewed: { ...c.model.reviewed, events: ['post', 'refund'] } } } : c)) })); },
    code: 2, expect: { 'model.scope': 'PASS', 'model.freshness': 'UNPROVEN' } },
  'correction: failing-first proof': { setup: { decoder: DECODER.dropsQty }, change: fixCandidate({}), code: 0, expect: { 'correction.proof': 'PASS' } },
  'correction: unrelated green test': { setup: { decoder: DECODER.dropsQty }, change: fixCandidate({ assertion: 'decodes the id', controls: ['report totals match'] }), code: 2, expect: { 'correction.proof': 'UNPROVEN' } },
  'unknown boundary': { change: (r, l) => { writeFiles(r, { [l.report]: `${readFileSync(join(r, l.report), 'utf8')}// touched\n` }); editAdapter(r, (a) => ({ ...a, capabilities: a.capabilities.map((c) => (c.id === 'report' ? { ...c, boundaries: ['quantum'] } : c)) })); }, code: 2, expect: { adapter: 'UNPROVEN' } },
  'absent fuzz mapping': { setup: { adapter: { withFuzz: false } }, change: (r, l) => writeFiles(r, { [l.decoder]: DECODER.refactor }), code: 2, expect: { 'check.classes': 'UNPROVEN' } },
  'renamed file': { change: (r, l) => { const to = l.report.replace(/\.mjs$/, '_v2.mjs'); moveFile(r, l.report, to); editConfig(r, l, { report: to }); }, code: 2, expect: { classification: 'UNPROVEN', 'behavior.proof': 'PASS' } },
  'skipped case': { change: (r, l) => { writeFiles(r, { [l.decoder]: DECODER.refactor }); editConfig(r, l, { skip: ['rejects a payload without id'] }); }, code: 2, expect: { 'boundary.validity': 'UNPROVEN' } },
  'case removed from policy and results': {
    change: (r, l) => {
      writeFiles(r, { [l.decoder]: DECODER.refactor });
      editAdapter(r, (a) => { const { 'decoder.invalid': _gone, ...cases } = a.cases; return { ...a, cases, capabilities: a.capabilities.map((c) => ({ ...c, behaviors: (c.behaviors ?? []).filter((b) => b.id !== 'decoder.requires-id') })) }; });
      editConfig(r, l, { omit: ['rejects a payload without id'] });
    },
    code: 2, expect: { 'boundary.validity': 'UNPROVEN' } },
  'stale result': { change: (r, l) => writeFiles(r, { [l.decoder]: DECODER.refactor }), after: (r) => { writeFiles(r, { 'NOTES.md': 'later\n' }); commitAll(r, 'later'); }, code: 2, mismatch: /stale/ },
  'dirty tree': { change: (r, l) => writeFiles(r, { [l.decoder]: DECODER.refactor }), after: (r) => writeFiles(r, { 'scratch.txt': 'x\n' }), code: 2, mismatch: /dirty/ },
};

const runScenario = (root, kind, name, s) => {
  const repo = join(root, `${kind}-${name.replace(/\W+/g, '-')}`);
  const { layout, base } = createProject(repo, kind, s.setup ?? {});
  s.change(repo, layout, base);
  commitAll(repo, 'candidate');
  const args = ['--repo', repo, '--base', base, '--task', 'PORT', '--run-id', 'r1', '--out', join(repo, '..', `${kind}-${name.replace(/\W+/g, '-')}-out`)];
  const run = cli('run', ...args);
  s.after?.(repo, layout);
  const verify = cli('verify', ...args);
  assert.ok(verify.json, `${kind}/${name}: verify printed no JSON: ${verify.stderr}`);
  return { runCode: run.code, code: verify.code, rules: Object.fromEntries(Object.entries(verify.json.rules ?? {}).map(([k, v]) => [k, v.verdict])), mismatches: verify.json.mismatches };
};

test('portability: npm and Make fixtures give identical rule verdicts and exit codes for every control', { timeout: 300_000 }, (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-portability-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const report = {};
  for (const [name, s] of Object.entries(SCENARIOS)) {
    const npm = runScenario(root, 'npm', name, s), make = runScenario(root, 'make', name, s);
    assert.deepEqual(make.rules, npm.rules, `${name}: rule verdicts differ between npm and Make`);
    assert.equal(make.code, npm.code, `${name}: exit codes differ`);
    assert.equal(npm.code, s.code, `${name}: expected exit ${s.code}, got ${npm.code} ${JSON.stringify(npm.rules)} ${JSON.stringify(npm.mismatches)}`);
    for (const [rule, verdict] of Object.entries(s.expect ?? {})) assert.equal(npm.rules[rule], verdict, `${name}: ${rule}`);
    if (s.mismatch) assert.ok(npm.mismatches.some((m) => s.mismatch.test(m)) && make.mismatches.some((m) => s.mismatch.test(m)), `${name}: ${npm.mismatches}`);
    report[name] = { code: npm.code, rules: npm.rules };
  }
  if (process.env.TRUST_LOOP_FIXTURE_REPORT) writeFileSync(process.env.TRUST_LOOP_FIXTURE_REPORT, `${JSON.stringify(report, null, 2)}\n`);
});

test('portability: plan is deterministic and a new unclassified boundary cannot yield an empty green plan', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-plan-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const kind of ['npm', 'make']) {
    const repo = join(root, kind);
    const { layout, base } = createProject(repo, kind);
    writeFiles(repo, { [layout.decoder]: DECODER.refactor, 'src/upload/new_boundary.mjs': 'export const x = 1;\n' });
    commitAll(repo, 'candidate');
    const a = cli('plan', '--repo', repo, '--base', base), b = cli('plan', '--repo', repo, '--base', base);
    assert.deepEqual(a.json, b.json);
    assert.equal(a.code, 2);
    assert.ok(a.json.gaps.some((g) => g.rule === 'classification' && g.id === 'src/upload/new_boundary.mjs'));
    assert.deepEqual(Object.keys(a.json.stages), ['deep', 'full', 'hosted', 'live', 'quick', 'release', 'replay']);
    assert.equal(a.json.stages.live.decision, 'pending-authority');
    assert.ok(a.json.identity.cli.digest.match(/^[a-f0-9]{64}$/));
  }
});

test('portability: plan --worktree includes staged, unstaged and new non-ignored files', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-worktree-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, 'npm');
  const { layout, base } = createProject(repo, 'npm');
  writeFiles(repo, { [layout.ledger]: LEDGER.v2, 'src/fresh.mjs': 'export const y = 2;\n' });
  const committed = cli('plan', '--repo', repo, '--base', base).json;
  const iterating = cli('plan', '--repo', repo, '--base', base, '--worktree').json;
  assert.deepEqual(committed.changedPaths, []);
  assert.deepEqual(iterating.changedPaths, ['src/fresh.mjs', layout.ledger]);
  assert.ok(iterating.changedCapabilities.includes('ledger'));
});

test('portability: retries keep earlier failed attempts visible in the verdict', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-retry-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, 'make');
  const { layout, base } = createProject(repo, 'make');
  writeFiles(repo, { [layout.decoder]: DECODER.dropsQty });
  commitAll(repo, 'broken');
  const args = ['--repo', repo, '--base', base, '--task', 'PORT', '--run-id', 'r1', '--out', join(root, 'out')];
  assert.equal(cli('run', ...args).code, 1);
  writeFiles(repo, { [layout.decoder]: DECODER.refactor });
  commitAll(repo, 'fixed');
  assert.equal(cli('run', ...args).code, 0);
  const verdict = cli('verify', ...args);
  assert.equal(verdict.code, 0);
  assert.equal(verdict.json.history.length, 2);
  assert.ok(verdict.json.history[0].attempts.some((a) => a.status !== 0 && a.status !== null), 'the failed first attempt stays visible');
});
