import { validateEvidence } from './evidence.mjs';
import { checkPolicyAgainstSubmission } from './routing.mjs';
// Evidence-based completion summary generator (G08, G3).
// Keeps quick, full, deep, replay, live, hosted and release outcomes distinct; never hides missing proof or failed retries.
export const STAGES = Object.freeze(['quick', 'full', 'deep', 'replay', 'live', 'hosted', 'release']);

const normalizeStage = (entry) => {
  if (!entry) return { status: 'UNPROVEN', detail: 'not executed' };
  const status = ['PASS', 'FAIL', 'UNPROVEN', 'PENDING', 'SKIPPED'].includes(entry.status) ? entry.status : 'UNPROVEN';
  return { status, detail: entry.detail ?? '', artifact: entry.artifact ?? null };
};

export const buildCompletionReport = ({
  task, commit, runId = null, stages = {}, retries = [], missingProof = [], artifactRoot,
  expectedStages = { full: [] }, acceptedPlan = null, requireIndependentGrade = false, independentGrade = null,
}) => {
  const gaps = [...missingProof];
  let effectiveExpected = expectedStages;
  if (acceptedPlan) {
    const check = checkPolicyAgainstSubmission({ acceptedPlan, submittedExpectedStages: expectedStages });
    if (!check.ok) gaps.push(...check.problems);
    effectiveExpected = { ...expectedStages, ...(acceptedPlan.expectedStages ?? {}) };
  }
  const normalized = Object.fromEntries(STAGES.map((s) => {
    const entry = normalizeStage(stages[s]);
    if (entry.status === 'PASS') {
      const proof = validateEvidence({ evidence: stages[s]?.evidence, artifactRoot, task, commit, runId, expectedChecks: effectiveExpected[s], stage: s });
      if (!proof.ok) { entry.status = 'UNPROVEN'; entry.detail = proof.problems.join('; '); gaps.push(`${s}: ${entry.detail}`); }
    }
    return [s, entry];
  }));
  for (const s of Object.keys(effectiveExpected)) if (!STAGES.includes(s) || normalized[s].status !== 'PASS') gaps.push(`${s}: required stage unproven`);
  let gradeFailed = false;
  if (requireIndependentGrade || independentGrade) {
    if (!independentGrade || independentGrade.independent !== true || independentGrade.status !== 'PASS') {
      gradeFailed = independentGrade?.status === 'FAIL';
      gaps.push(gradeFailed ? 'independent grade failed' : 'independent read-only grade missing or UNPROVEN');
    }
  }
  missingProof = gaps;
  const failedStages = STAGES.filter((s) => normalized[s].status === 'FAIL');
  const fullRequired = !acceptedPlan || acceptedPlan.stages?.full?.decision === 'required';
  const localReady = (!fullRequired || normalized.full.status === 'PASS') && failedStages.length === 0 && !gradeFailed && missingProof.length === 0;
  const overall = (failedStages.length || gradeFailed) ? 'FAIL' : (localReady ? 'LOCAL_PASS' : 'UNPROVEN');

  const lines = [
    `# Completion Summary — ${task}`,
    '',
    `- **Commit:** \`${commit}\`${runId ? ` · **Run:** \`${runId}\`` : ''}`,
    `- **Overall local readiness:** **${overall}**`,
    '',
    '| Stage | Status | Detail |',
    '|---|---|---|',
    ...STAGES.map((s) => `| ${s} | ${normalized[s].status} | ${normalized[s].detail}${normalized[s].artifact ? ` (${normalized[s].artifact})` : ''} |`),
  ];
  if (retries.length) {
    lines.push('', '## Failed retries retained', ...retries.map((r) => `- Attempt ${r.attempt}: **${r.status}** — ${r.reason}`));
  }
  if (missingProof.length) {
    lines.push('', '## Missing or unverified proof', ...missingProof.map((m) => `- ${m}`));
  }
  return { overall, stages: normalized, retries, missingProof, markdown: lines.join('\n') + '\n' };
};
