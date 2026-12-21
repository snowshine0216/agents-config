// Classify eval requests for the shared router. Negative controls win over trigger words.
import { hasEvalCall, withoutJsComments } from './eval-js.mjs';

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

const jsEval = (text) => {
  const visible = unquoted(withoutJsComments(text)).replace(/\s+/g, ' ');
  return hasEvalCall(visible) || /\bjavascript eval\b/i.test(visible);
};

const isNegative = (text) => jsEval(text)
  || /\beval\.[a-z0-9]+\b/i.test(text)
  || /\bquoted command\b/i.test(text);

const howToAsk = (text) => /\b(?:explain|how|what|why|when|where|should|could|would)\b/i.test(text)
  || /如何|怎么|怎样|是否/.test(text);

const asksHow = (text) => howToAsk(text) || /[?？]\s*$/.test(text);

const hasQuestion = (text) => /[?？]/.test(text);

const APPROVAL = '(?:approv(?:e|es|ed|ing|als?)|permissions?)';
const APPROVAL_WORD = new RegExp(`\\b${APPROVAL}\\b`, 'i');
const HOLD_WORD = '(?:wait(?:ing)?(?:\\s+(?:for|until))?|once|after|until|when|without|if|get|give|need|require|ask(?:ing)?|before|only with)';
const HOLD_BEFORE = new RegExp(`\\b${HOLD_WORD}\\b[\\s\\S]{0,48}\\b${APPROVAL}\\b`, 'i');
const APPROVAL_FIRST = new RegExp(`\\b${APPROVAL}\\s+(?:first|(?:is\\s+|are\\s+)?(?:still\\s+)?(?:required|pending))\\b`, 'i');

// A withheld-approval word anywhere holds authority, however far the approval noun is.
const heldApproval = (text) => /\b(?:pending|await(?:s|ing|ed)?|on hold)\b/i.test(text) && APPROVAL_WORD.test(text);

const pendingAuthority = (text) => heldApproval(text)
  || HOLD_BEFORE.test(text)
  || APPROVAL_FIRST.test(text)
  || /\black(?:s|ing)? approvals?\b/i.test(text)
  || /(?:等|待|未经).{0,12}(?:许可|同意)|批准/.test(text);

const conditionalAuthority = (text) => /\b(?:only after|only if)\b/i.test(text)
  || pendingAuthority(text);

const runEvalDirective = (text) => /(?:^|[.!?]\s+|please\s+)run(?:\s+(?:a|an|the))?\s+\$?evals?\b/i.test(text);

const negatedImplement = (text) => /\b(?:cannot|can't|can’t|can not|did not|do not|don't|don’t|never|not|avoid|without)\b[\s\S]{0,24}\bimplement(?:ing)?\b/i.test(text)
  || /(?:不要|不|勿|禁止).{0,8}(?:实现|编写|写)/.test(text)
  || /(?:实现|编写|写).{0,16}(?:禁止|不允许|未获授权|未授权|未批准)/.test(text);

const statusImplement = (text) => /\b(?:i(?:'m| am)|we(?:'re| are)|will|would|shall|going to|decided to|implemented)\b[\s\S]{0,24}\bimplement(?:ing|ed)?\b/i.test(text)
  || /\b(?:team|they|he|she)\b[\s\S]{0,24}\bimplement(?:ing|ed)?\b/i.test(text)
  || /\bimplement(?:ing|ed)?\b[\s\S]{0,32}\byesterday\b/i.test(text)
  || /已经.{0,8}(?:实现|编写|写)|(?:实现|编写).{0,6}了/.test(text);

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
    && !conditionalAuthority(visible)
    && !/\black(?:s|ing)? approval\b/i.test(visible);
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
  || /\black(?:s|ing)? approval\b[\s\S]{0,24}\brun\b/i.test(text)
  || /\brun\b[\s\S]{0,32}\b(?:not allowed|not authorized|not approved|unauthorized|forbidden|prohibited)\b/i.test(text)
  || (/\brun(?:\s+(?:a|an|the))?\s+\$?evals?\b/i.test(text) && conditionalAuthority(text));

const boundImplement = (text) => /(?:^|[.!?]\s+|please\s+)implement\s+(?:an?\s+|the\s+|this\s+)?evals?\b/i.test(text)
  && !/\b(?:forbidden|prohibited|not allowed|not authorized|unauthorized|not approved)\b/i.test(text);

const wantsImplement = (text) => !asksHow(text) && !hasQuestion(text) && !conditionalAuthority(text)
  && !negatedImplement(text) && !statusImplement(text) && !readOnlyRestriction(text) && (
    boundImplement(text)
    || /(?:实现|编写)(?:一个)?评测|写一个评测/.test(text)
  );

const runDirective = (text) => runEvalDirective(visibleDirective(text));

const implementEvalMention = (text) => /\bimplement(?:ing|ed)?\s+(?:an?\s+|the\s+|this\s+)?evals?\b/i.test(text)
  || /(?:实现|编写)(?:一个)?评测|写一个评测/.test(text);

const modeOf = (visible, sanitized = visible) => {
  if (planningDirective(sanitized) || negatedRun(sanitized)) return 'plan';
  if (wantsImplement(sanitized)) return 'implement';
  if (implementEvalMention(sanitized) && !howToAsk(sanitized) && affirmativeRun(sanitized) !== true) return 'plan';
  if (runDirective(sanitized) && affirmativeRun(sanitized) !== true) return 'plan';
  const bare = visible.replace(/\$/g, '').replace(/[?!.,。！？]/g, '').trim().toLowerCase();
  if (['eval', 'evals', 'evaluate', '评测', '评测一下'].includes(bare)) return 'clarify';
  return 'run';
};

export const evalReassessFlags = (initialPlan, text) => {
  const classified = classifyEvalRequest(text);
  const wantsRun = classified?.mode === 'run' && affirmativeRun(text);
  const holdPlan = initialPlan.evalMode === 'plan' && text.trim() !== ''
    && wantsRun !== true && classified?.mode !== 'implement';
  const forceStop = classified?.mode === 'plan' || zeroWriteRestriction(text) || evalCommandRestriction(text)
    || holdPlan || (initialPlan.evalMode === 'plan' && readOnlyRestriction(text));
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
