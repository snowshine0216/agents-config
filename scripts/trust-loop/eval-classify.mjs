// Classify eval requests for the shared router. Negative controls win over trigger words.

const textOf = (prompt) => String(prompt ?? '').trim();

const QUOTED_EVAL = [
  /"[^"]*\b(?:evals?|evaluate)\b[^"]*"/i,
  /'[^']*\b(?:evals?|evaluate)\b[^']*'/i,
  /“[^”]*\b(?:evals?|evaluate)\b[^”]*”/i,
  /‘[^’]*\b(?:evals?|evaluate)\b[^’]*’/i,
  /`[^`]*\b(?:evals?|evaluate|implement)\b[^`]*`/i,
  /"[^"]*评测[^"]*"/,
  /'[^']*评测[^']*'/,
  /“[^”]*评测[^”]*”/,
  /‘[^’]*评测[^’]*’/,
];

const EVAL_FILE = /(?:^|[^\w.-])\/?(?:[\w.-]+\/)*(?:(?:evals?|evaluate)(?:[-./][\w./-]+)|[^\s/]*评测[^\s/]*\.[A-Za-z0-9]+)/i;

const unquoted = (text) => text
  .replace(/```[\s\S]*?```/g, ' ')
  .replace(/``[^`]*``/g, ' ')
  .replace(/`[^`]*`/g, ' ')
  .replace(/"[^"]*"/g, ' ')
  .replace(/'[^']*'/g, ' ')
  .replace(/“[^”]*”/g, ' ')
  .replace(/‘[^’]*’/g, ' ');

const isQuotedEval = (text) => QUOTED_EVAL.some((pattern) => pattern.test(text));

const isEvalFilename = (text) => EVAL_FILE.test(text);

const withoutEvalFiles = (text) => text.replace(/(?:^|[^\w.-])\/?(?:[\w.-]+\/)*(?:(?:evals?|evaluate)(?:[-./][\w./-]+)|[^\s/]*评测[^\s/]*\.[A-Za-z0-9]+)/gi, ' ');

const hasBareEval = (text) => /(?:^|[^\w./-])evals?(?:$|[^\w./-])/i.test(text);

const isExplicitEval = (text) => /(?:^|\s)\$evals?\b/i.test(text);

const hasTrigger = (text) => isExplicitEval(text)
  || /评测/.test(text)
  || /\bevaluate\b/i.test(text)
  || hasBareEval(text);

const hasIndependentTrigger = (text) => isExplicitEval(text) || hasTrigger(withoutEvalFiles(text));

const jsEval = (text) => /\beval\s*\(/i.test(text) || /\bjavascript\s+eval\b/i.test(text);

const isNegative = (text) => jsEval(text) || (!isExplicitEval(text) && (
  /\beval\.[a-z0-9]+$/i.test(text)
  || /\beval\.[a-z0-9]+\b/i.test(text)
  || /\bquoted command\b/i.test(text)
  || isQuotedEval(text)
  || (isEvalFilename(text) && !hasIndependentTrigger(text))
));

const asksHow = (text) => /\b(?:explain|how|what|why|when|where|should|could|would)\b/i.test(text)
  || /[?？]\s*$/.test(text)
  || /如何|怎么|怎样|是否/.test(text);

const negatedImplement = (text) => /\b(?:did not|do not|don't|don’t|never|not)\s+implement(?:ing)?\b/i.test(text);

const wantsImplement = (text) => !asksHow(text) && !negatedImplement(text) && (
  /\bimplement(?:ing)?\b[\s\S]{0,48}\bevals?\b/i.test(text)
  || /(?:实现|编写)(?:一个)?评测|写一个评测/.test(text)
);

const modeOf = (text) => {
  if (/\bplan(?:ning)?\b/i.test(text) || /计划|规划/.test(text)) return 'plan';
  if (wantsImplement(text)) return 'implement';
  const bare = text.replace(/\$/g, '').replace(/[?!.,。！？]/g, '').trim().toLowerCase();
  if (['eval', 'evals', 'evaluate', '评测', '评测一下'].includes(bare)) return 'clarify';
  return 'run';
};

export const classifyEvalRequest = (prompt) => {
  const text = textOf(prompt);
  const visible = unquoted(text).trim();
  if (!text || isNegative(text) || !visible || isNegative(visible) || !hasTrigger(visible)) return null;
  return { mode: modeOf(visible) };
};

export const evalWritesAllowed = (mode) => mode === 'implement';
export const evalStopsBeforeCode = (mode) => mode !== 'implement';
