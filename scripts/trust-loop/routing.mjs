// Automatic skill routing, 7-stage applicability derivation, and policy enforcement (G1, G2).
import { STAGES } from './report.mjs';
import { KNOWN_NON_AUTO, selectAutoSkills } from './skill-registry.mjs';
import { classifyEvalRequest, evalStopsBeforeCode, evalWritesAllowed, readOnlyRestriction, zeroWriteRestriction } from './eval-classify.mjs';
import { evalCommand, evalSkillChoice } from './eval-plan.mjs';
import { mergeReassessment, reassessEvalPlan } from './plan-reassess.mjs';

export const STAGE_DECISIONS = Object.freeze(['required', 'optional', 'excluded', 'pending-authority']);
export const MANUAL_ONLY_SKILLS = KNOWN_NON_AUTO;

const uniq = (list) => [...new Set(list.filter(Boolean))];
const isDocPath = (p) => /(?:^|\/)(?:README|CHANGELOG|HANDOFF|FACTS|LICENSE)(?:\.\w+)?$|\.(?:md|txt)$/i.test(p);
const isUiPath = (p) => /(?:^|\/)(?:views?|components?|pages?|css|styles?|public|index\.html)/i.test(p) || /\.(?:css|scss|html|jsx|tsx|vue|svelte)$/i.test(p);
const isStoragePath = (p) => /(?:^|\/)(?:server|store|db|storage|collections?|io|sync|lock|writer)/i.test(p);
const isTransformPath = (p) => /(?:^|\/)(?:plan-io|parser|format|dates?|schedule|export|import|serialize)/i.test(p);

const planningRestriction = text => /\b(?:stop (?:when|at|before)|plan(?:ning)?[- ]only|only (?:draft )?(?:a )?plan|no (?:implementation|coding|code changes)|for (?:me to )?review|before coding)\b/i.test(text)
  || /\b(?:do not|don't|don’t|never)\s+(?:implement|code|(?:edit|write|change|modify) (?:any |the )?code|start (?:coding|implementation))\b/i.test(text)
  || /(?:只|仅)(?:(?:写|做|制定|输出|提供)(?:计划|规划)|规划)|(?:先|暂时|暂)?(?:不要|不|勿)(?:实现|实施|编码|改代码|写代码|修改代码)/u.test(text);
const detectIntent = (prompt, paths, explicitIntent, repo) => {
  const text = String(prompt ?? '').trim();
  if (planningRestriction(text)) return 'plan-only';
  if (explicitIntent === 'plan-only' || explicitIntent === 'clarification') return explicitIntent;
  if (classifyEvalRequest(text)) return 'eval';
  if (explicitIntent) return explicitIntent;
  if (repo?.missingVerificationSetup) return 'bootstrap';
  if (/\b(?:you missed|you forgot|missed|omitted|forgot|regressed|mistake|wrong behavior|still fails|broke the|regression in|not caught|defect)\b/i.test(text)) return 'correction';
  if (/^\s*(?:why|how|what|where|when|does|do|is|are|can you explain)\b/i.test(text) && !/\b(?:implement|add|fix|build|create|change|update|enhance)\b/i.test(text)) return 'clarification';
  if (paths.length > 0 && paths.every(isDocPath) && !/\b(?:code|script|ui|server|test|bug|fix behavior)\b/i.test(text)) return 'docs';
  if (/\b(?:fix|bug|broken|crash|error|failing test|doesn't work|does not work)\b/i.test(text)) return 'bug';
  if (/\b(?:close task|ready to close|final verification|run gate|grade)\b/i.test(text)) return 'closure';
  return 'feature';
};

const detectRisks = (prompt, paths, extraRisks) => {
  const text = String(prompt ?? '');
  const risks = [...(extraRisks ?? [])];
  if (/\b(?:ui|frontend|view|modal|dialog|layout|mobile|desktop|browser|css|button|form|page|screen|reflect|planner|card)\b/i.test(text) || paths.some(isUiPath)) risks.push('ui');
  if (/\b(?:untrusted|malformed|hostile|adversarial|decod\w*|user[- ]supplied|uploaded|external input)\b/i.test(text)) risks.push('untrusted-input');
  if (/\b(?:pars\w*|input|unicode|chinese|emoji|export\w*|import\w*|date\w*|calendar|recurring|schedul\w*|transform\w*|serializ\w*)\b/i.test(text) || paths.some(isTransformPath)) risks.push('variable-input');
  if (/\b(?:concurren\w*|two tabs|stale|conflict\w*|retr\w*|lock\w*|state transition\w*|reopen\w*|race\w*|persist\w*|reload\w*|crash\w*|atomic)\b/i.test(text) || paths.some(isStoragePath)) risks.push('concurrency');
  if (/\b(?:privat\w*|privac\w*|secret\w*|redac\w*|invariant\w*|gate|auth\w*|security|permission\w*|never leak|exclud\w*)\b/i.test(text)) risks.push('critical-invariant');
  if (/\b(?:llm|provider|api|webhook|replay|trace\w*|coach|brief\w*|external)\b/i.test(text)) risks.push('external-integration');
  return uniq(risks);
};

const deriveCheckClasses = (intent, risks, repo, evalMode = null) => {
  if (intent === 'plan-only' || intent === 'clarification' || intent === 'bootstrap') return [];
  if (intent === 'eval' && evalMode !== 'implement') return [];
  if (intent === 'docs') return ['static'];
  const classes = ['unit', 'static'];
  if (risks.includes('untrusted-input')) classes.push('integration', 'property', 'fuzz');
  if (risks.includes('variable-input')) classes.push('property');
  if (risks.includes('concurrency')) classes.push('model');
  if (risks.includes('critical-invariant') || risks.includes('concurrency')) classes.push('mutation');
  if (risks.includes('ui')) classes.push('browser');
  if (risks.includes('external-integration') || (repo?.hasReplay && risks.includes('critical-invariant'))) classes.push('replay');
  return uniq(classes);
};

const deriveSkills = (intent, risks, repo) => {
  const verifySkills = selectAutoSkills(repo?.verifySkills ?? [], repo?.skillCatalog ?? null).selected;
  const skills = ['using-agent-skills'];
  if (intent === 'bootstrap') return skills;
  if (intent === 'clarification') return skills;
  if (intent === 'docs') return uniq([...skills, 'documentation-and-adrs']);
  if (intent === 'eval') return evalSkillChoice(repo).select ? uniq([...skills, 'eval']) : skills;
  if (intent === 'plan-only') {
    skills.push('spec-driven-development', 'planning-and-task-breakdown');
    if (risks.includes('ui')) skills.push('frontend-design');
    return uniq(skills);
  }
  if (intent === 'correction') {
    skills.push('debugging-and-error-recovery', 'test-driven-development');
  } else if (intent === 'bug') {
    skills.push('debugging-and-error-recovery', 'test-driven-development');
  } else if (intent === 'closure') {
    skills.push('code-review-and-quality', ...verifySkills);
  } else {
    skills.push('spec-driven-development', 'planning-and-task-breakdown', 'incremental-implementation', 'test-driven-development');
  }
  if (risks.includes('ui')) skills.push('frontend-design', 'playwright', ...verifySkills);
  return uniq(skills).filter((s) => !MANUAL_ONLY_SKILLS.includes(s));
};

const buildStages = (intent, classes, evalMode = null) => {
  const noCode = intent === 'plan-only' || intent === 'clarification' || intent === 'bootstrap'
    || (intent === 'eval' && evalMode !== 'implement');
  const deepChecks = classes.filter((c) => ['property', 'fuzz', 'model', 'mutation'].includes(c));
  const fullChecks = classes.filter((c) => ['unit', 'static', 'integration', 'browser'].includes(c));
  const replayChecks = classes.filter((c) => c === 'replay');
  return {
    quick: noCode || intent === 'docs'
      ? { decision: 'excluded', checks: [], reason: `no runtime iteration required for ${intent}` }
      : { decision: 'optional', checks: ['unit'], reason: 'fast non-closing iteration loop' },
    full: noCode
      ? { decision: 'excluded', checks: [], reason: `${intent} does not modify runtime behavior` }
      : intent === 'docs'
        ? { decision: 'optional', checks: ['static'], reason: 'documentation-only change excludes runtime suites' }
        : { decision: 'required', checks: fullChecks, reason: 'deterministic full verification required before closure' },
    deep: deepChecks.length && !noCode && intent !== 'docs'
      ? { decision: 'required', checks: deepChecks, reason: `derived from scope risks (${deepChecks.join(', ')})` }
      : { decision: 'excluded', checks: [], reason: 'no untrusted-input, variable-input, state-transition, or critical-invariant risk detected' },
    replay: replayChecks.length && !noCode && intent !== 'docs'
      ? { decision: 'required', checks: replayChecks, reason: 'external integration or privacy replay boundary in scope' }
      : { decision: 'excluded', checks: [], reason: 'no external integration replay path in scope' },
    live: { decision: 'pending-authority', checks: [], reason: 'paid live probes require explicit owner authorization and budget' },
    hosted: noCode
      ? { decision: 'excluded', checks: [], reason: `no branch publication for ${intent}` }
      : { decision: 'pending-authority', checks: [], reason: 'requires push/PR publication and observed remote CI evidence' },
    release: { decision: 'pending-authority', checks: [], reason: 'protected merge and release require explicit owner go-ahead' },
  };
};

const toExpectedStages = (stages) => Object.fromEntries(
  ['full', 'deep', 'replay']
    .filter((s) => stages[s]?.decision === 'required')
    .map((s) => [s, [...stages[s].checks]]),
);

export const BOOTSTRAP_COMMANDS = Object.freeze(['node ~/.agents/scripts/trust-loop/bootstrap.mjs --repo . --dry-run', 'node ~/.agents/scripts/trust-loop/doctor.mjs --repo .']);
const SETUP_REQUEST = /\b(?:set ?up|bootstrap|scaffold|initiali[sz]e|create|add)\b[^.]*\b(?:verification|records?|trust[- ]loop|feature map|ledger|criteria)\b/i;

const resolvedEvalMode = (prompt, requestedEvalMode) => {
  const classified = classifyEvalRequest(prompt);
  if (classified?.mode === 'plan' || zeroWriteRestriction(String(prompt ?? ''))) return 'plan';
  const blockedWrite = readOnlyRestriction(String(prompt ?? ''))
    || (classified != null && classified.mode !== 'implement');
  const requested = blockedWrite && requestedEvalMode === 'implement' ? null : requestedEvalMode;
  return requested ?? classified?.mode ?? 'run';
};

export const deriveWorkflowPlan = ({ prompt = '', intent = null, evalMode: requestedEvalMode = null, changedPaths = [], risks = [], repoCapabilities = {} } = {}) => {
  const paths = uniq(changedPaths);
  const resolvedIntent = detectIntent(prompt, paths, intent, repoCapabilities);
  const evalMode = resolvedIntent === 'eval' ? resolvedEvalMode(prompt, requestedEvalMode) : null;
  const detectedRisks = detectRisks(prompt, paths, risks);
  const requiredCheckClasses = deriveCheckClasses(resolvedIntent, detectedRisks, repoCapabilities, evalMode);
  const autoSkills = deriveSkills(resolvedIntent, detectedRisks, repoCapabilities);
  const evalChoice = resolvedIntent === 'eval' ? evalSkillChoice(repoCapabilities) : { rejection: null };
  const skillRejections = [
    ...selectAutoSkills(repoCapabilities.verifySkills ?? [], repoCapabilities.skillCatalog ?? null).rejected,
    ...(evalChoice.rejection ? [evalChoice.rejection] : []),
  ];
  const stages = buildStages(resolvedIntent, requiredCheckClasses, evalMode);
  return {
    intent: resolvedIntent,
    ...(evalMode ? { evalMode } : {}),
    ...(resolvedIntent === 'bootstrap' ? { commands: [...BOOTSTRAP_COMMANDS], writesAllowed: SETUP_REQUEST.test(String(prompt)) } : {}),
    ...(resolvedIntent === 'eval' ? { writesAllowed: evalWritesAllowed(evalMode), commands: [evalCommand(evalMode)] } : {}),
    correctionProof: resolvedIntent === 'correction',
    stopBeforeCode: resolvedIntent === 'plan-only' || resolvedIntent === 'clarification'
      || (resolvedIntent === 'eval' && evalStopsBeforeCode(evalMode)),
    risks: detectedRisks,
    autoSkills,
    skillRejections,
    requiredCheckClasses,
    stages,
    expectedStages: toExpectedStages(stages),
    allowPaidCalls: false,
    allowPushOrRelease: false,
  };
};

const mergePlan = (initialPlan, next, opts) => mergeReassessment(initialPlan, next, {
  ...opts,
  manualOnly: MANUAL_ONLY_SKILLS,
  toExpectedStages,
});

export const reassessPlan = (initialPlan, { changedPaths = [], addedRisks = [], corrections = [], repoCapabilities = {}, approveImplementation = false } = {}) => {
  if (initialPlan.intent === 'eval') {
    const text = corrections.join(' ');
    const classified = classifyEvalRequest(text);
    const wantsRun = classified?.mode === 'run' && /\brun\b/i.test(text);
    const holdPlan = initialPlan.evalMode === 'plan' && text.trim() !== ''
      && wantsRun !== true && classified?.mode !== 'implement';
    const forceStop = planningRestriction(text) || classified?.mode === 'plan' || zeroWriteRestriction(text)
      || holdPlan || (initialPlan.evalMode === 'plan' && readOnlyRestriction(text));
    const forceRun = (wantsRun || readOnlyRestriction(text) || (classified?.mode === 'run' && initialPlan.evalMode !== 'plan'))
      && forceStop !== true;
    return reassessEvalPlan(initialPlan, { changedPaths, addedRisks, repoCapabilities, approveImplementation, forceStop, forceRun }, deriveWorkflowPlan, mergePlan);
  }
  const stayStopped = initialPlan.stopBeforeCode === true && approveImplementation !== true;
  const deltaIntent = stayStopped
    ? initialPlan.intent
    : (corrections.length
      ? 'correction'
      : (initialPlan.stopBeforeCode && approveImplementation
        ? 'feature'
        : (initialPlan.intent === 'docs' && changedPaths.some((p) => !isDocPath(p)) ? 'feature' : initialPlan.intent)));
  const next = deriveWorkflowPlan({
    prompt: corrections.join(' '),
    intent: deltaIntent,
    changedPaths,
    risks: [...initialPlan.risks, ...addedRisks],
    repoCapabilities,
  });
  return mergePlan(initialPlan, next, { intent: deltaIntent, stayStopped });
};

export const validatePlanPolicy = (plan) => {
  const problems = [];
  if (!plan || typeof plan !== 'object' || !plan.stages) return { ok: false, problems: ['missing workflow plan or stages'] };
  for (const s of STAGES) {
    const entry = plan.stages[s];
    if (!entry || !STAGE_DECISIONS.includes(entry.decision) || typeof entry.reason !== 'string' || !entry.reason.trim()) {
      problems.push(`stage ${s}: missing valid decision or reason`);
      continue;
    }
    if (['full', 'deep', 'replay'].includes(s) && entry.decision === 'required' && (!Array.isArray(entry.checks) || !entry.checks.length)) {
      problems.push(`stage ${s}: required stage must declare non-empty checks`);
    }
    if (['live', 'release'].includes(s) && entry.decision === 'required' && entry.authorized !== true) {
      problems.push(`stage ${s}: cannot require ${s} without explicit owner authorization`);
    }
  }
  const manualHit = (plan.autoSkills ?? []).filter((s) => MANUAL_ONLY_SKILLS.includes(s));
  if (manualHit.length) problems.push(`manual-only skill cannot be auto-selected: ${manualHit.join(', ')}`);
  return { ok: problems.length === 0, problems };
};

export const checkPolicyAgainstSubmission = ({ acceptedPlan, submittedExpectedStages = {} }) => {
  const valid = validatePlanPolicy(acceptedPlan);
  if (!valid.ok) return valid;
  const problems = [];
  for (const [stage, requiredChecks] of Object.entries(acceptedPlan.expectedStages ?? {})) {
    const submitted = submittedExpectedStages[stage];
    if (!Array.isArray(submitted) || !submitted.length) {
      problems.push(`undeclared reduction: required stage ${stage} omitted from submission`);
      continue;
    }
    for (const checkId of requiredChecks) {
      if (!submitted.includes(checkId)) problems.push(`undeclared reduction: required check ${checkId} omitted from ${stage}`);
    }
  }
  return { ok: problems.length === 0, problems };
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = (f) => { const i = process.argv.indexOf(f); return i > 0 ? process.argv[i + 1] : null; };
  const prompt = arg('--prompt') ?? '';
  const intent = arg('--intent') ?? null;
  const changedPaths = arg('--paths') ? arg('--paths').split(',').filter(Boolean) : [];
  const risks = arg('--risks') ? arg('--risks').split(',').filter(Boolean) : [];
  console.log(JSON.stringify(deriveWorkflowPlan({ prompt, intent, changedPaths, risks }), null, 2));
}
