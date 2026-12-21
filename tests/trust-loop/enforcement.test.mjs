import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, chmodSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { digest } from '../../scripts/trust-loop/evidence.mjs';
import { buildCompletionReport } from '../../scripts/trust-loop/report.mjs';
import { deriveWorkflowPlan } from '../../scripts/trust-loop/routing.mjs';
import { validateCorrectionFix, validateCorrectionEvidence } from '../../scripts/trust-loop/correct-check.mjs';
import { installGlobal, restoreBackup } from '../../scripts/trust-loop/install.mjs';
import { inspectAllClients } from '../../scripts/trust-loop/clients.mjs';
import { diagnose } from '../../scripts/trust-loop/doctor.mjs';
import { bootstrapProject } from '../../scripts/trust-loop/bootstrap.mjs';
import { runPolicyChecks } from '../../scripts/trust-loop/run-policy-checks.mjs';

const commit = 'b'.repeat(40);
const installTypedRunner = repo => copyFileSync(new URL('./fixtures/typed-runner.mjs', import.meta.url), join(repo, 'typed-runner.mjs'));
const typedRunner = 'node typed-runner.mjs';
const makeEnvelope = ({ root, task = 'REFLECT', runId = '20261218T120000Z', stage, id, type, assertions }) => {
  const payload = JSON.stringify({
    schema: 'trust-loop/check-v1', task, runId, commit, stage, id, type, status: 'PASS', assertions,
  });
  const file = `${stage}-${id}.json`;
  writeFileSync(join(root, file), payload);
  return { id, type, status: 'PASS', artifact: file, sha256: digest(payload) };
};

test('G3: report enforces acceptedPlan independently of submitted expectedStages and requires independent grade when requested', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-g3-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const plan = deriveWorkflowPlan({
    prompt: 'Add private daily reflections with concurrent saves and replay privacy tests.',
    changedPaths: ['js/views/review.js', 'js/lib/plan-io.js', 'server/collections.mjs'],
    repoCapabilities: { hasReplay: true },
  });
  const fullChecks = [
    makeEnvelope({ root, stage: 'full', id: 'unit', type: 'unit', assertions: [{ name: 'unit ok', ok: true }] }),
    makeEnvelope({ root, stage: 'full', id: 'static', type: 'static', assertions: [{ name: 'rules ok', ok: true }] }),
    makeEnvelope({ root, stage: 'full', id: 'browser', type: 'browser', assertions: [{ name: 'J19 ok', ok: true }] }),
  ];
  const deepChecks = [
    makeEnvelope({ root, stage: 'deep', id: 'property', type: 'property', assertions: [{ name: 'fuzz 400', ok: true }] }),
    makeEnvelope({ root, stage: 'deep', id: 'model', type: 'model', assertions: [{ name: 'bounded model', ok: true }] }),
    makeEnvelope({ root, stage: 'deep', id: 'mutation', type: 'mutation', assertions: [{ name: 'mutants killed', ok: true }] }),
  ];
  const replayChecks = [
    makeEnvelope({ root, stage: 'replay', id: 'replay', type: 'replay', assertions: [{ name: 'privacy replay', ok: true }] }),
  ];

  // Attempt to weaken submission by only submitting full -> rejected against acceptedPlan
  const weakened = buildCompletionReport({
    task: 'REFLECT', commit, runId: '20261218T120000Z', artifactRoot: root,
    acceptedPlan: plan,
    expectedStages: { full: ['unit', 'static', 'browser'] },
    stages: {
      full: { status: 'PASS', evidence: { task: 'REFLECT', commit, runId: '20261218T120000Z', clean: true, stage: 'full', checks: fullChecks } },
    },
  });
  assert.equal(weakened.overall, 'UNPROVEN');
  assert.ok(weakened.missingProof.some((m) => /deep/i.test(m)));

  // Complete evidence without independent grade when required -> UNPROVEN
  const completeStages = {
    full: { status: 'PASS', evidence: { task: 'REFLECT', commit, runId: '20261218T120000Z', clean: true, stage: 'full', checks: fullChecks } },
    deep: { status: 'PASS', evidence: { task: 'REFLECT', commit, runId: '20261218T120000Z', clean: true, stage: 'deep', checks: deepChecks } },
    replay: { status: 'PASS', evidence: { task: 'REFLECT', commit, runId: '20261218T120000Z', clean: true, stage: 'replay', checks: replayChecks } },
  };
  const noGrade = buildCompletionReport({
    task: 'REFLECT', commit, runId: '20261218T120000Z', artifactRoot: root,
    acceptedPlan: plan, expectedStages: plan.expectedStages, stages: completeStages,
    requireIndependentGrade: true,
  });
  assert.equal(noGrade.overall, 'UNPROVEN');
  assert.ok(noGrade.missingProof.some((m) => /independent/i.test(m)));

  // Complete evidence + independent PASS -> LOCAL_PASS
  const passed = buildCompletionReport({
    task: 'REFLECT', commit, runId: '20261218T120000Z', artifactRoot: root,
    acceptedPlan: plan, expectedStages: plan.expectedStages, stages: completeStages,
    requireIndependentGrade: true,
    independentGrade: { status: 'PASS', independent: true },
  });
  assert.equal(passed.overall, 'LOCAL_PASS');
});

test('G3/correct: replays C10/C11/C22 omissions and C15/C23 invalid evidence controls', () => {
  const good = validateCorrectionEvidence({
    expectedIds: ['C10', 'C15'],
    executed: [
      { id: 'C10', status: 'PASS', ok: true, skipped: false, expectedFailureMatch: true },
      { id: 'C15', status: 'PASS', ok: true, skipped: false, expectedFailureMatch: true },
    ],
  });
  assert.equal(good.ok, true);

  // Missing row (C10/C11/C22)
  assert.equal(validateCorrectionEvidence({
    expectedIds: ['C10', 'C15'],
    executed: [{ id: 'C10', status: 'PASS', ok: true, skipped: false, expectedFailureMatch: true }],
  }).ok, false);

  // Truthy string instead of literal boolean (C23)
  assert.equal(validateCorrectionEvidence({
    expectedIds: ['C15'],
    executed: [{ id: 'C15', status: 'PASS', ok: 'true', skipped: false, expectedFailureMatch: true }],
  }).ok, false);

  // Skipped witness or unrelated mutant failure (C15)
  assert.equal(validateCorrectionEvidence({
    expectedIds: ['C15'],
    executed: [{ id: 'C15', status: 'PASS', ok: true, skipped: true, expectedFailureMatch: true }],
  }).ok, false);
  assert.equal(validateCorrectionEvidence({
    expectedIds: ['C15'],
    executed: [{ id: 'C15', status: 'PASS', ok: true, skipped: false, expectedFailureMatch: false }],
  }).ok, false);

  // Duplicate check name
  assert.equal(validateCorrectionEvidence({
    expectedIds: ['C10'],
    executed: [
      { id: 'C10', status: 'PASS', ok: true, skipped: false, expectedFailureMatch: true },
      { id: 'C10', status: 'PASS', ok: true, skipped: false, expectedFailureMatch: true },
    ],
  }).ok, false);

  // Prose-only rejection still holds
  assert.equal(validateCorrectionFix({
    defect: { kind: 'behavior-regression' },
    appliedLayer: 'prose',
    failedBeforeFix: true,
    passedAfterFix: true,
    ledgerUpdated: true,
  }).ok, false);
});

test('G1/G4: installer writes auto-routing blocks, never links retired skills, preserves client settings, and doctor strictAutoRouting checks them', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-g4-home-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  const backup = join(root, 'backup');
  mkdirSync(join(home, '.agents/skills/bootstrap-trust-loop'), { recursive: true });
  mkdirSync(join(home, '.agents/skills/correction-guard'), { recursive: true });
  mkdirSync(join(home, '.claude/skills'), { recursive: true });
  mkdirSync(join(home, '.codex'), { recursive: true });
  mkdirSync(join(home, '.gemini'), { recursive: true });
  writeFileSync(join(home, '.agents/AGENTS.md'), '# Shared\nRoute through `using-agent-skills` without waiting for the user to name them. Reassess when scope changes. Plan before substantive edits.\n');
  writeFileSync(join(home, '.claude/CLAUDE.md'), '# Snow prefs\n');
  writeFileSync(join(home, '.codex/AGENTS.md'), '# Codex custom rules\n');

  const applied = installGlobal({ homeDir: home, backupDir: backup, dryRun: false });
  assert.equal(applied.changes.includes('.claude/skills/correction-guard'), false);
  const clients = inspectAllClients({ homeDir: home, which: () => true });
  for (const c of clients) {
    assert.equal(c.status, 'configured');
    assert.equal(c.hasAutoRouting, true, `expected auto-routing for ${c.id}`);
  }
  const strictDoc = diagnose({ homeDir: home, which: () => true, strictAutoRouting: true });
  assert.equal(strictDoc.ok, true, JSON.stringify(strictDoc.issues));

  restoreBackup(backup);
  const afterRestore = diagnose({ homeDir: home, which: () => true, strictAutoRouting: true });
  assert.equal(afterRestore.ok, false);
});

test('G4: runPolicyChecks executes native project runners, emits hashed artifacts, and blocks when required deep runner is missing', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-g4-runner-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, 'repo');
  const art = join(root, 'artifacts');
  mkdirSync(repo, { recursive: true });
  mkdirSync(join(repo, 'verification'), { recursive: true });
  writeFileSync(join(repo, 'verification/feature-map.md'), '| Id | Journey |\n|---|---|\n| J0 | Smoke |\n');
  writeFileSync(join(repo, 'verification/corrections.md'), '| Id | Check |\n|---|---|\n| C1 | test |\n');
  writeFileSync(join(repo, 'verification/criteria.json'), JSON.stringify({ version: 1, tasks: {} }));
  writeFileSync(join(repo, 'package.json'), JSON.stringify({
    scripts: {
      test: 'node -e "console.log(\'unit ok\')"',
      check: 'node -e "console.log(\'static ok\')"',
      'check:fast': 'node -e "console.log(\'fast ok\')"',
      verify: 'node -e "console.log(\'verify ok\')"',
      mutate: 'node -e "console.log(\'mutate ok\')"',
      gate: 'node grade.mjs',
    },
  }));
  writeFileSync(join(repo, 'grade.mjs'), 'console.log("ok");\n');
  execFileSync('git', ['init'], { cwd: repo, stdio: 'ignore' });
  const boot = bootstrapProject({ repoDir: repo, dryRun: true });
  assert.equal(boot.policyWiring.hasCriteria, true);

  installTypedRunner(repo);
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ scripts: { test: typedRunner, check: typedRunner } }));
  // Simple feature without deep risk -> passes locally with unit+static
  const simple = runPolicyChecks({
    repoDir: repo, artifactRoot: join(art, 'simple'),
    task: 'T1', commit, runId: '20261218T120001Z',
    prompt: 'Add a helper greeting function.',
    changedPaths: ['src/greet.js'],
  });
  assert.equal(simple.report.overall, 'LOCAL_PASS', JSON.stringify(simple.report.missingProof));

  // Missing mutate script when deep privacy risk is present -> UNPROVEN (never silently downgraded)
  writeFileSync(join(repo, 'package.json'), JSON.stringify({
    scripts: {
      test: 'node -e "console.log(\'unit ok\')"',
      'check:fast': 'node -e "console.log(\'fast ok\')"',
      verify: 'node -e "console.log(\'verify ok\')"',
      gate: 'node grade.mjs',
    },
  }));
  writeFileSync(join(repo, 'package.json'), JSON.stringify({ scripts: { test: typedRunner, check: typedRunner } }));
  const missingDeep = runPolicyChecks({
    repoDir: repo, artifactRoot: join(art, 'deep'),
    task: 'T2', commit, runId: '20261218T120002Z',
    prompt: 'Add private export exclusion invariant.',
    changedPaths: ['src/export.js'],
  });
  assert.equal(missingDeep.report.overall, 'UNPROVEN');
  assert.ok(missingDeep.report.missingProof.some((m) => /deep|mutation/i.test(m)));
});

test('F3: runPolicyChecks executes dedicated property/model/replay/e2e runners, blocks on failure, and never credits omitted or fallback checks', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-f3-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const pass = 'node -e "process.exit(0)"';
  const fail = 'node -e "process.exit(1)"';

  // 1. Failing property, model, replay must actually run and fail (never fall back to fuzz/mutate/verify)
  const failingRepo = join(root, 'failing');
  mkdirSync(failingRepo, { recursive: true });
  writeFileSync(join(failingRepo, 'package.json'), JSON.stringify({
    scripts: { test: pass, check: pass, mutate: pass, verify: pass, e2e: pass, fuzz: pass, property: fail, model: fail, replay: fail },
  }));
  const failRes = runPolicyChecks({
    repoDir: failingRepo, artifactRoot: join(root, 'art-fail'),
    task: 'REFLECT', commit, runId: '20261218T140000Z',
    prompt: 'Add calendar input with concurrent saves, a browser view and API replay',
  });
  assert.equal(failRes.report.overall, 'FAIL');
  assert.equal(failRes.executed.find((e) => e.check === 'property')?.cmd, 'npm run property');
  assert.equal(failRes.executed.some((e) => e.cmd === 'npm run fuzz'), false);
  assert.equal(failRes.executed.find((e) => e.check === 'property')?.ok, false);
  assert.equal(failRes.executed.find((e) => e.check === 'model')?.cmd, 'npm run model');
  assert.equal(failRes.executed.find((e) => e.check === 'model')?.ok, false);
  assert.equal(failRes.executed.find((e) => e.check === 'replay')?.cmd, 'npm run replay');
  assert.equal(failRes.executed.find((e) => e.check === 'replay')?.ok, false);
  assert.equal(failRes.executed.filter((e) => e.cmd === 'npm run mutate').length, 1);

  // 2. Omitted fuzz/model/replay/e2e must yield UNPROVEN, never silently credit mutate/verify/test
  const omittedRepo = join(root, 'omitted');
  mkdirSync(omittedRepo, { recursive: true });
  writeFileSync(join(omittedRepo, 'package.json'), JSON.stringify({
    scripts: { test: pass, check: pass, mutate: pass, verify: pass },
  }));
  installTypedRunner(omittedRepo);
  writeFileSync(join(omittedRepo, 'package.json'), JSON.stringify({ scripts: { test: typedRunner, check: typedRunner, mutate: typedRunner } }));
  const omitRes = runPolicyChecks({
    repoDir: omittedRepo, artifactRoot: join(root, 'art-omit'),
    task: 'REFLECT', commit, runId: '20261218T140001Z',
    prompt: 'Add calendar input with concurrent saves, a browser view and API replay',
  });
  assert.equal(omitRes.report.overall, 'UNPROVEN');
  assert.equal(omitRes.executed.some((e) => e.check === 'property'), false);
  assert.equal(omitRes.executed.some((e) => e.check === 'model'), false);
  assert.equal(omitRes.executed.some((e) => e.check === 'replay'), false);
  assert.equal(omitRes.executed.some((e) => e.check === 'browser'), false);
  assert.ok(omitRes.report.missingProof.some((m) => /property/.test(m)));
  assert.ok(omitRes.report.missingProof.some((m) => /model/.test(m)));
  assert.ok(omitRes.report.missingProof.some((m) => /replay/.test(m)));
  assert.ok(omitRes.report.missingProof.some((m) => /browser/.test(m)));

  // 3. Combined runner can credit checks ONLY when its explicit proof predicate confirms each claimed check
  const comboRepo = join(root, 'combo');
  mkdirSync(comboRepo, { recursive: true });
  writeFileSync(join(comboRepo, 'package.json'), JSON.stringify({
    scripts: { test: pass, check: pass, mutate: pass, verify: 'node -e "console.log(\'FUZZ_OK MODEL_OK BROWSER_OK\')"' },
  }));
  installTypedRunner(comboRepo);
  writeFileSync(join(comboRepo, 'package.json'), JSON.stringify({ scripts: { test: typedRunner, check: typedRunner, mutate: typedRunner, verify: typedRunner + ' combined' } }));
  const comboMissingReplay = runPolicyChecks({
    repoDir: comboRepo, artifactRoot: join(root, 'art-combo-fail'),
    task: 'REFLECT', commit, runId: '20261218T140002Z',
    prompt: 'Add calendar input with concurrent saves, a browser view and API replay',
    combinedRunners: {
      browser: { cmd: 'npm run verify', assertOutput: /BROWSER_OK/ },
      property: { cmd: 'npm run verify', assertOutput: /FUZZ_OK/ },
      model: { cmd: 'npm run verify', assertOutput: /MODEL_OK/ },
      replay: { cmd: 'npm run verify', assertOutput: /REPLAY_OK/ },
    },
  });
  assert.equal(comboMissingReplay.report.overall, 'FAIL');
  assert.equal(comboMissingReplay.executed.find((e) => e.check === 'replay')?.ok, false);
  assert.equal(comboMissingReplay.executed.find((e) => e.check === 'property')?.ok, true);
});

test('F7: doctor rejects an unwired policy file with zero callers and reports real callers when wired', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-f7-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repo = join(root, 'repo');
  mkdirSync(join(repo, 'scripts'), { recursive: true });
  mkdirSync(join(repo, 'verification'), { recursive: true });
  writeFileSync(join(repo, 'verification/feature-map.md'), '| Id |\n|---|\n| J0 |\n');
  writeFileSync(join(repo, 'verification/corrections.md'), '| Id |\n|---|\n| C1 |\n');
  writeFileSync(join(repo, 'verification/criteria.json'), '{"version":1,"tasks":{}}\n');
  mkdirSync(join(repo, '.agents/skills/verify-app/features'), { recursive: true });
  writeFileSync(join(repo, '.agents/skills/verify-app/SKILL.md'), '# Verify app\n');
  writeFileSync(join(repo, '.agents/skills/verify-app/features/README.md'), '# Features\n');
  writeFileSync(join(repo, 'scripts/gate-policy.mjs'), 'export const check = () => true;\n');
  writeFileSync(join(repo, 'scripts/gate.mjs'), 'console.log("standalone");\n');
  writeFileSync(join(repo, 'package.json'), JSON.stringify({
    scripts: { test: 'node -e "process.exit(0)"', 'check:fast': 'node -e "process.exit(0)"', verify: 'node -e "process.exit(0)"', gate: 'node scripts/gate.mjs' },
  }));

  const unwired = diagnose({ repoDir: repo });
  assert.equal(unwired.ok, false);
  assert.equal(unwired.policyWiring.enforced, false);
  assert.ok(unwired.issues.some((i) => i.code === 'unwired-policy'));

  // Wire gate.mjs to import gate-policy.mjs -> doctor now detects caller and passes
  writeFileSync(join(repo, 'scripts/gate.mjs'), 'import { check } from "./gate-policy.mjs"; check();\n');
  const wired = diagnose({ repoDir: repo });
  assert.equal(wired.ok, true, JSON.stringify(wired.issues));
  assert.equal(wired.policyWiring.enforced, false);
  assert.equal(wired.policyWiring.staticallyWired, true);
  assert.ok(wired.policyWiring.callers.includes('scripts/gate.mjs'));
  assert.equal(wired.policyWiring.runtimeExecution, 'UNPROVEN');
});


test('F3: dedicated zero-test commands cannot create passing evidence', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-f3-zero-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const scripts = Object.fromEntries(['test', 'check', 'e2e', 'property', 'model', 'mutate', 'replay'].map(id => [id, 'node -e "process.exit(0)"']));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ scripts }));
  execFileSync('git', ['init'], { cwd: root, stdio: 'ignore' });
  execFileSync('git', ['add', 'package.json'], { cwd: root });
  execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-m', 'fixture'], { cwd: root, stdio: 'ignore' });
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
  const result = runPolicyChecks({ repoDir: root, artifactRoot: join(root, 'artifacts'), task: 'F3', commit: sha, runId: 'zero-test-control', prompt: 'Add calendar input with concurrent saves, a browser view and API replay' });
  assert.notEqual(result.report.overall, 'LOCAL_PASS');
  assert.equal(result.executed.length, 7);
  assert.ok(result.executed.every(row => !row.ok));
});

test('F7: comments, unused strings, unrelated filenames and unused imports do not establish wiring or enforcement', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-f7-reference-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'scripts'));
  writeFileSync(join(root, 'scripts/gate-policy.mjs'), 'export const check = () => true;');
  mkdirSync(join(root, 'fixtures'));
  writeFileSync(join(root, 'fixtures/gate-policy.mjs'), 'export const check = () => true;');
  const negatives = ['import { check } from "../fixtures/gate-policy.mjs"; check();', '// Unused example: gate-policy.mjs', '/* import { check } from "./gate-policy.mjs"; check(); */', 'const unused = "gate-policy.mjs";', 'const example = `import { check } from "./gate-policy.mjs"; check();`;', 'import { check } from "./other-gate-policy.mjs"; check();', 'import { check } from "./gate-policy.mjs";'];
  for (const source of negatives) {
    writeFileSync(join(root, 'scripts/verify.mjs'), source);
    const result = diagnose({ repoDir: root }).policyWiring;
    assert.deepEqual(result.callers, [], source);
    assert.equal(result.enforced, false, source);
  }
  writeFileSync(join(root, 'scripts/verify.mjs'), 'import { check as enforce } from "./gate-policy.mjs"; enforce();');
  const wired = diagnose({ repoDir: root }).policyWiring;
  assert.deepEqual(wired.callers, ['scripts/verify.mjs']);
  assert.equal(wired.staticallyWired, true);
  assert.equal(wired.enforced, false);
  assert.equal(wired.runtimeExecution, 'UNPROVEN');
});


test('F3: typed dedicated results require real named unskipped assertions and exact check/run identity', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-f3-typed-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  installTypedRunner(root);
  const base = { repoDir: root, task: 'F3', commit, prompt: 'Add calendar input with concurrent saves, a browser view and API replay' };
  for (const mode of ['valid', 'empty', 'skipped', 'unrelated', 'stale', 'wrong-type', 'truthy', 'missing']) {
    const scripts = Object.fromEntries(['test', 'check', 'e2e', 'property', 'model', 'mutate', 'replay'].map(id => [id, `${typedRunner} ${mode}`]));
    writeFileSync(join(root, 'package.json'), JSON.stringify({ scripts }));
    const result = runPolicyChecks({ ...base, runId: mode, artifactRoot: join(root, mode) });
    assert.equal(result.report.overall === 'LOCAL_PASS', mode === 'valid', mode);
    if (mode === 'valid') assert.ok(result.executed.every(row => row.ok));
    else assert.ok(result.report.missingProof.length > 0, mode);
  }
});

test('F3: combined regex and boolean callbacks cannot replace typed per-check evidence', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-f3-combined-proof-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ scripts: { verify: 'node -e "console.log(\'UNIT_OK STATIC_OK\')"' } }));
  const result = runPolicyChecks({ repoDir: root, artifactRoot: join(root, 'art'), task: 'F3', commit, runId: 'combined-no-results', prompt: 'Add greeting helper', combinedRunners: { unit: { cmd: 'npm run verify', assertOutput: /UNIT_OK/ }, static: { cmd: 'npm run verify', verifyResult: () => true } } });
  assert.notEqual(result.report.overall, 'LOCAL_PASS');
  assert.ok(result.executed.every(row => !row.ok));
});


test('F3: one dedicated runner cannot supply evidence for another zero-test runner', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'trust-f3-isolated-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  installTypedRunner(root);
  writeFileSync(join(root, 'package.json'), JSON.stringify({ scripts: { test: typedRunner + ' combined', check: 'node -e "process.exit(0)"' } }));
  const result = runPolicyChecks({ repoDir: root, artifactRoot: join(root, 'art'), task: 'F3', commit, runId: 'runner-isolation', prompt: 'Add greeting helper' });
  assert.notEqual(result.report.overall, 'LOCAL_PASS');
  assert.equal(result.executed.find(row => row.check === 'static').ok, false);
});
