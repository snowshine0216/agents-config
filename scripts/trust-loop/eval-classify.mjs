// Classify eval requests for the shared router. Negative controls win over trigger words.

const textOf = (prompt) => String(prompt ?? '').trim();

const isQuotedEval = (text) => /"[^"]*\b(?:evals?|evaluate)\b[^"]*"/i.test(text)
  || /'[^']*\b(?:evals?|evaluate)\b[^']*'/i.test(text);

const isEvalFilename = (text) => /(?:^|[^\w./-])(?:[\w.-]+\/)*(?:evals?|evaluate)(?:[-./][\w./-]+)/i.test(text);

const isNegative = (text) => /\beval\s*\(/i.test(text)
  || /\bjavascript\s+eval\b/i.test(text)
  || /\beval\.[a-z0-9]+$/i.test(text)
  || /\beval\.[a-z0-9]+\b/i.test(text)
  || /\bquoted command\b/i.test(text)
  || isQuotedEval(text)
  || (isEvalFilename(text) && !/(?:^|\s)\$evals?\b/i.test(text) && !/评测/.test(text));

const hasBareEval = (text) => /(?:^|[^\w./-])evals?(?:$|[^\w./-])/i.test(text);

const hasTrigger = (text) => /(?:^|\s)\$evals?\b/i.test(text)
  || /评测/.test(text)
  || /\bevaluate\b/i.test(text)
  || hasBareEval(text);

const wantsImplement = (text) => /\bimplement(?:ing)?\b[\s\S]{0,48}\bevals?\b/i.test(text)
  || /(?:实现|编写)(?:一个)?评测|写一个评测/.test(text);

const modeOf = (text) => {
  if (/\bplan(?:ning)?\b/i.test(text) || /计划|规划/.test(text)) return 'plan';
  if (wantsImplement(text)) return 'implement';
  const bare = text.replace(/\$/g, '').replace(/[?!.,。！？]/g, '').trim().toLowerCase();
  if (['eval', 'evals', 'evaluate', '评测', '评测一下'].includes(bare)) return 'clarify';
  return 'run';
};

export const classifyEvalRequest = (prompt) => {
  const text = textOf(prompt);
  if (!text || isNegative(text) || !hasTrigger(text)) return null;
  return { mode: modeOf(text) };
};

export const evalWritesAllowed = (mode) => mode === 'implement';
export const evalStopsBeforeCode = (mode) => mode !== 'implement';
