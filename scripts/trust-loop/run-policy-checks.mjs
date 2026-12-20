// Portable policy-driven check runner (G2, G3, G4).
// Executes only authorized local native runners derived from accepted scope and emits hashed trust-loop/check-v1 artifacts.
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { readRunnerResult } from './runner-result.mjs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { discoverRunners } from './verify-map.mjs';
import { deriveWorkflowPlan } from './routing.mjs';
import { digest } from './evidence.mjs';
import { buildCompletionReport } from './report.mjs';

const runNative = (cmdStr, cwd, env) => {
  const parts = cmdStr.split(/\s+/).filter(Boolean);
  const res = spawnSync(parts[0], parts.slice(1), { cwd, encoding: 'utf8', env: { ...process.env, ...env }, timeout: 300_000 });
  return { ok: res.status === 0, status: res.status ?? 1, output: `${res.stdout ?? ''}${res.stderr ?? ''}`.trim() };
};

const pickRunner = (checkClass, runners, combinedRunners = {}) => {
  if (combinedRunners[checkClass]?.cmd) {
    const spec = combinedRunners[checkClass];
    return { cmd: spec.cmd, combined: true, assertOutput: spec.assertOutput ?? null, verifyResult: spec.verifyResult ?? null };
  }
  const direct = {
    unit: runners.test ?? null,
    static: runners.check ?? runners.typecheck ?? null,
    browser: runners.e2e ?? null,
    mutation: runners.mutate ?? null,
    property: runners.property ?? null,
    fuzz: runners.fuzz ?? null,
    integration: runners.integration ?? runners.contract ?? null,
    model: runners.model ?? null,
    replay: runners.replay ?? null,
  }[checkClass] ?? null;
  return direct ? { cmd: direct, combined: false, assertOutput: null, verifyResult: null } : null;
};

const checkRunnerProof = (spec, res, request) => {
  if (!res.ok) return { proved: false, detail: `${spec.cmd} exited ${res.status}` };
  try {
    const proof = readRunnerResult(request);
    if (spec.verifyResult && spec.verifyResult(res) !== true) throw Error('custom proof missing');
    if (spec.assertOutput && !spec.assertOutput.test(res.output)) throw Error('output proof missing');
    return { proved: true, detail: spec.cmd, bytes: proof.bytes };
  } catch (error) {
    return { proved: false, detail: `${spec.cmd}: ${error.message}` };
  }
};

const writeArtifact = ({ artifactRoot, stage, id, type, proof }) => {
  if (!proof.proved) return null;
  const file = `${stage}-${id}.json`;
  writeFileSync(join(artifactRoot, file), proof.bytes);
  return { id, type, status: 'PASS', artifact: file, sha256: digest(proof.bytes) };
};

export const runPolicyChecks = ({
  repoDir, artifactRoot, task, commit, runId, prompt = '', intent = null,
  changedPaths = [], risks = [], repoCapabilities = {}, clean = true, combinedRunners = {},
}) => {
  const absRepo = resolve(repoDir);
  const absArt = resolve(artifactRoot);
  mkdirSync(absArt, { recursive: true });
  const runners = discoverRunners(absRepo);
  const plan = deriveWorkflowPlan({ prompt, intent, changedPaths, risks, repoCapabilities });
  const context = { task, runId, commit, expectedStages: plan.expectedStages };
  const stages = {
    live: { status: 'UNPROVEN', detail: plan.stages.live.reason },
    hosted: { status: plan.stages.hosted.decision === 'excluded' ? 'SKIPPED' : 'PENDING', detail: plan.stages.hosted.reason },
    release: { status: 'PENDING', detail: plan.stages.release.reason },
  };
  const executed = [];
  const missingProof = [];
  const runCache = new Map();

  for (const stage of ['full', 'deep', 'replay']) {
    const decision = plan.stages[stage];
    if (decision.decision !== 'required') {
      stages[stage] = { status: decision.decision === 'excluded' ? 'SKIPPED' : 'UNPROVEN', detail: decision.reason };
      continue;
    }
    const checks = [];
    let failed = false;
    let missingRunner = false;
    for (const cls of decision.checks) {
      const spec = pickRunner(cls, runners, combinedRunners);
      if (!spec) {
        missingRunner = true;
        missingProof.push(`${stage}:${cls} dedicated runner missing`);
        continue;
      }
      const cached = spec.combined ? runCache.get(spec.cmd) : null;
      const resultDir = cached?.resultDir ?? mkdtempSync(join(absArt, 'runner-results-'));
      const res = cached?.res ?? runNative(spec.cmd, absRepo, { E2E_LIVE: '0', TRUST_LOOP_RESULT_DIR: resultDir, TRUST_LOOP_CONTEXT: JSON.stringify(context), TRUST_LOOP_STAGE: stage, TRUST_LOOP_CHECK: cls });
      if (spec.combined) runCache.set(spec.cmd, { res, resultDir });
      const proof = checkRunnerProof(spec, res, { resultDir, identity: { task, runId, commit, stage }, id: cls, type: cls });
      writeFileSync(join(absArt, `${stage}-${cls}.log`), res.output + '\n');
      executed.push({ stage, check: cls, cmd: spec.cmd, ok: proof.proved, status: res.status, combined: spec.combined });
      const artifact = writeArtifact({ artifactRoot: absArt, stage, id: cls, type: cls, proof });
      if (artifact) checks.push(artifact);
      if (!proof.proved) { failed = true; missingProof.push(`${stage}:${cls} ${proof.detail}`); }
    }
    if (failed) {
      stages[stage] = { status: 'FAIL', detail: `${stage} check failed` };
    } else if (missingRunner) {
      stages[stage] = { status: 'UNPROVEN', detail: `${stage} runner unavailable` };
    } else {
      stages[stage] = {
        status: 'PASS',
        detail: `${checks.length} check(s) passed`,
        evidence: { task, runId, commit, clean, stage, checks },
      };
    }
  }

  const report = buildCompletionReport({
    task, commit, runId, artifactRoot: absArt,
    acceptedPlan: plan, expectedStages: plan.expectedStages, stages, missingProof,
  });
  return { plan, runners, executed, report };
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (f) => { const i = process.argv.indexOf(f); return i > 0 ? process.argv[i + 1] : null; };
  const res = runPolicyChecks({
    repoDir: arg('--repo') ?? process.cwd(),
    artifactRoot: arg('--artifact-root') ?? join(process.cwd(), '.trust-loop-artifacts'),
    task: arg('--task') ?? 'TASK',
    commit: arg('--commit') ?? '0'.repeat(40),
    runId: arg('--run-id') ?? new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z'),
    prompt: arg('--prompt') ?? '',
    changedPaths: arg('--paths') ? arg('--paths').split(',').filter(Boolean) : [],
  });
  console.log(res.report.markdown);
  process.exit(res.report.overall === 'LOCAL_PASS' ? 0 : 1);
}
