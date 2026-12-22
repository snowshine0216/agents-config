// Classify eval requests for the shared router. Negative controls win over trigger words.
// Prompt text can only select plan, run or clarify; implement needs a separate approval (see plan-reassess.mjs).
import { hasEvalCall } from './eval-js.mjs';

const textOf = (prompt) => String(prompt ?? '').trim();

const EVAL_NAME = '(?:[^\\s/]*(?:evaluate|evals?|评测)[^\\s/]*)\\.[^\\s/]+';
const EVAL_FILE_ALL = new RegExp(`(?:^|[^\\w.-])\\/?(?:[^/\\s]+\\/)*${EVAL_NAME}`, 'gi');
const EVAL_PATH_ALL = /(?:^|[^\w.-])\/?(?:[^/\s]+\/)+[^/\s]*(?:evaluate|evals?|评测)[^/\s]*/gi;
const EVAL_DIR_ALL = /(?:^|[^\w.-])\/?(?:evaluate|evals?|评测)(?:\/[^\s]*)+/gi;

const stripIf = (text, closer, pattern, replacement = ' ') => (closer.test(text) ? text.replace(pattern, replacement) : text);

const unquoted = (text) => {
  const ascii = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/``[^`]*``/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/"(?:\\.|[^"\\])*"/g, ' ')
    .replace(/(^|[^A-Za-z])'(?:[^']|'(?=[A-Za-z]))*'(?![A-Za-z])/g, '$1 ');
  const german = stripIf(ascii, /[“”]/, /„[^“”]*[“”]/g);
  const curly = stripIf(german, /”/, /“[^”]*”/g);
  const single = stripIf(curly, /’/, /‘(?:[^’]|’(?=[A-Za-z]))*’/g);
  const corner = stripIf(single, /」/, /「[^」]*」/g);
  const white = stripIf(corner, /』/, /『[^』]*』/g);
  const guille = stripIf(white, /»/, /«[^»]*»/g);
  return stripIf(guille, /›/, /‹[^›]*›/g);
};

const withoutEvalFiles = (text) => text.replace(EVAL_FILE_ALL, ' ').replace(EVAL_PATH_ALL, ' ').replace(EVAL_DIR_ALL, ' ');

const visibleText = (text) => withoutEvalFiles(unquoted(text)).replace(/\s+/g, ' ').trim();

const hasBareEval = (text) => /(?:^|[^\w./-])evals?(?=$|[^\w./-]|[.!?](?:\s|$))/i.test(text);

const isExplicitEval = (text) => /(?:^|\s)\$evals?(?=$|[^\w./-])/i.test(text);

const hasTrigger = (text) => isExplicitEval(text)
  || /评测/.test(text)
  || /\bevaluate\b/i.test(text)
  || hasBareEval(text);

export const jsEval = (text) => hasEvalCall(text) || /\bjavascript eval\b/i.test(unquoted(text).replace(/\s+/g, ' '));

const isNegative = (text) => jsEval(text)
  || /\beval\.[a-z0-9]+\b/i.test(text)
  || /\bquoted command\b/i.test(text);

// Any unquoted approval or permission word holds eval authority, whatever the phrasing or distance.
// Boundaries are letters only, so markdown underscores and asterisks never hide the word.
// Quote a target such as "approval prediction" to run it.
const approvalMention = (text) => {
  const visible = unquoted(String(text ?? ''));
  return /(?<![a-z])(?:approv[a-z]*|permissions?|sign[\s\p{Pd}_]*offs?)(?![a-z])/iu.test(visible)
    || /批准|审批|许可|授权|同意/.test(visible);
};

const conditionalAuthority = (text) => /\b(?:only after|only if)\b/i.test(text)
  || approvalMention(text);

const runEvalDirective = (text) => /(?:^|[.!?]\s+|please\s+)run(?:\s+(?:a|an|the))?\s+\$?evals?\b/i.test(text);

const spaced = (text) => String(text ?? '').replace(/\s+/g, ' ');

const fileWriteRevocation = (text) => {
  const visible = spaced(text);
  return /\b(?:do not|don't|don’t|never)\s+(?:(?:edit|write|modify|change|create|touch|add)|make\s+(?:any\s+)?(?:file\s+)?changes?)\b/i.test(visible)
    || /\bno file changes?\b/i.test(visible)
    || /(?:不要|勿|禁止|不)(?:写入|创建|新增|新建|添加|修改|改写|改|写)(?:任何)?文件/.test(visible);
};

export const readOnlyRestriction = (text) => fileWriteRevocation(text)
  || /\b(?:run[- ]only|only run(?: it| the eval)?|no edits?|no writes?|read[- ]only)\b/i.test(spaced(text));

export const zeroWriteRestriction = (text) => fileWriteRevocation(text)
  || /\b(?:no writes?|never writes?)\b/i.test(spaced(text));

const visibleDirective = (text) => visibleText(String(text ?? ''));

export const affirmativeRun = (text) => {
  const visible = visibleDirective(text);
  return runEvalDirective(visible)
    && !jsEval(visible)
    && !/[?？]/.test(visible)
    && !/\b(?:do not|don't|don’t|never|not)\s+run\b/i.test(visible)
    && !/\b(?:not allowed|not authorized|not approved|unauthorized|forbidden|prohibited)\b/i.test(visible)
    && !conditionalAuthority(visible);
};

const runRevocation = (text) => /\b(?:do not|don't|don’t|never|not)\s+(?:run|execute)\b/i.test(spaced(text))
  || /(?:不要|勿|禁止|不)(?:运行|执行)/.test(spaced(text));

export const evalCommandRestriction = (text) => {
  const visible = spaced(text);
  return runRevocation(visible)
    || conditionalAuthority(visible)
    || /\b(?:not allowed|not authorized|not approved|unauthorized|forbidden|prohibited)\b/i.test(visible)
    || /未获授权|未授权|未批准|禁止/.test(visible)
    || planningDirective(visible);
};

const planningDirective = (text) => {
  const visible = spaced(text)
    .replace(/\b(?:query|execution|explain)\s+plans?\b/gi, ' ')
    .replace(/查询计划|执行计划/g, ' ');
  return /\b(?:just|only|please)\s+plan(?:ning)?\b/i.test(visible)
    || /\bplan(?:ning)?\s+(?:it|this|that|first|only|instead)\b/i.test(visible)
    || /\bplan\s+(?:an?\s+|the\s+)?evals?\b/i.test(visible)
    || /(?:^|[.!?]\s+)plan\b/i.test(visible)
    || /\b(?:remain|stay|keep|switch|go|return)(?:\s+back)?\s+(?:in|into|to)\s+plan(?:ning)?(?:\s+mode)?\b/i.test(visible)
    || /计划|规划/.test(visible);
};

const negatedRun = (text) => runRevocation(text)
  || /\brun\b[\s\S]{0,32}\b(?:not allowed|not authorized|not approved|unauthorized|forbidden|prohibited)\b/i.test(text)
  || (/\brun(?:\s+(?:a|an|the))?\s+\$?evals?\b/i.test(text) && conditionalAuthority(text));

const runDirective = (text) => runEvalDirective(visibleDirective(text));

// Only a prompt that opens as a question is explanatory; a question word inside an implement target is not.
const howToAsk = (text) => /^\s*(?:please\s+)?(?:explain|how|what|why|when|where|should|could|would|can you)\b/i.test(text)
  || /^\s*请?(?:如何|怎么|怎样|是否)/.test(text);

const implementEvalMention = (text) => /\bimplement(?:ing|ed)?\s+(?:an?\s+|the\s+|this\s+)?evals?\b/i.test(text)
  || /(?:实现|编写)(?:一个)?评测|写一个评测/.test(text);

const modeOf = (visible, sanitized = visible) => {
  if (planningDirective(sanitized) || negatedRun(sanitized)) return 'plan';
  if (implementEvalMention(sanitized) && !howToAsk(sanitized) && affirmativeRun(sanitized) !== true) return 'plan';
  if (runDirective(sanitized) && affirmativeRun(sanitized) !== true) return 'plan';
  const bare = visible.replace(/\$/g, '').replace(/[?!.,。！？]/g, '').trim().toLowerCase();
  if (['eval', 'evals', 'evaluate', '评测', '评测一下'].includes(bare)) return 'clarify';
  return 'run';
};

export const evalReassessFlags = (initialPlan, text) => {
  const classified = classifyEvalRequest(text);
  const wantsRun = classified?.mode === 'run' && affirmativeRun(text);
  const spoke = text.trim() !== '';
  const holdPlan = initialPlan.evalMode === 'plan' && spoke && wantsRun !== true;
  // New text on an implement plan always drops writes; only a fresh text-free approval restores them.
  const dropWrites = initialPlan.evalMode === 'implement' && spoke;
  const forceStop = classified?.mode === 'plan' || zeroWriteRestriction(text) || evalCommandRestriction(text)
    || holdPlan || dropWrites || (initialPlan.evalMode === 'plan' && readOnlyRestriction(text));
  const forceRun = (wantsRun || readOnlyRestriction(text) || (classified?.mode === 'run' && initialPlan.evalMode !== 'plan'))
    && forceStop !== true;
  return { forceStop, forceRun };
};

export const classifyEvalRequest = (prompt) => {
  const text = textOf(prompt);
  if (!text || jsEval(text)) return null;
  const visible = unquoted(text).trim();
  if (!visible) return null;
  const remainder = visibleText(text);
  if (isExplicitEval(visible)) return { mode: modeOf(visible, remainder || visible) };
  if (!remainder || isNegative(remainder) || !hasTrigger(remainder)) return null;
  return { mode: modeOf(visible, remainder) };
};

export const evalWritesAllowed = (mode) => mode === 'implement';
export const evalStopsBeforeCode = (mode) => mode !== 'implement';
