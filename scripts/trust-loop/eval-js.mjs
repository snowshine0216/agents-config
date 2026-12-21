// Conservative JavaScript eval detection. Any `eval` outside prose quotes that is followed by a call
// (after whitespace, closing parens, `?.` or comments) counts, wherever it sits in the code.

const QUOTES = [
  ['```', '```', false], ['``', '``', false], ['`', '`', false],
  ['"', '"', false], ["'", "'", true],
  ['“', '”', false], ['‘', '’', true],
  ['「', '」', false], ['『', '』', false], ['«', '»', false], ['‹', '›', false],
];

const isWord = (ch) => ch != null && /[A-Za-z0-9_]/.test(ch);

const findClose = (src, i, close, letters) => {
  for (let j = i; j < src.length; j += 1) {
    if (src[j] === '\\') { j += 1; continue; }
    if (!src.startsWith(close, j)) continue;
    if (letters && /[A-Za-z]/.test(src[j + close.length] ?? '')) continue;
    return j + close.length;
  }
  return -1;
};

const skipGerman = (src, i, unclosed) => {
  if (!src.startsWith('„', i) || unclosed.has('„')) return i;
  const ends = [src.indexOf('“', i + 1), src.indexOf('”', i + 1)].filter((n) => n >= 0);
  if (ends.length) return Math.min(...ends) + 1;
  unclosed.add('„');
  return i;
};

const skipQuoted = (src, i, unclosed) => {
  const german = skipGerman(src, i, unclosed);
  if (german !== i) return german;
  for (const [open, close, letters] of QUOTES) {
    if (!src.startsWith(open, i)) continue;
    if (open === "'" && /[A-Za-z]/.test(src[i - 1] ?? '')) return i;
    if (unclosed.has(open)) return i;
    const end = findClose(src, i + open.length, close, letters);
    if (end < 0) unclosed.add(open);
    return end < 0 ? i : end;
  }
  return i;
};

// Next `*/` start and next line break at or after each index, built once so comment skips stay linear.
const nextIndex = (src, found) => {
  const next = new Int32Array(src.length + 1).fill(-1);
  for (let i = src.length - 1; i >= 0; i -= 1) next[i] = found(i) ? i : next[i + 1];
  return next;
};

const scanContext = (src) => ({
  src,
  closes: nextIndex(src, (i) => src.startsWith('*/', i)),
  breaks: nextIndex(src, (i) => /[\n\r\u2028\u2029]/.test(src[i])),
});

const skipComment = ({ src, closes, breaks }, j) => {
  if (src.startsWith('/*', j)) return closes[j + 2] < 0 ? src.length : closes[j + 2] + 2;
  if (!src.startsWith('//', j)) return j;
  return breaks[j + 2] < 0 ? src.length : breaks[j + 2];
};

const skipFiller = (ctx, j) => {
  if (/[\s)]/.test(ctx.src[j] ?? '')) return j + 1;
  if (ctx.src.startsWith('?.', j)) return j + 2;
  return skipComment(ctx, j);
};

const callFollows = (ctx, start) => {
  let j = start;
  for (let next = skipFiller(ctx, j); next !== j; next = skipFiller(ctx, j)) j = next;
  return ctx.src[j] === '(';
};

const evalAt = (src, i) => src.slice(i, i + 4).toLowerCase() === 'eval'
  && !isWord(src[i - 1]) && !isWord(src[i + 4]);

export const hasEvalCall = (text) => {
  const src = String(text ?? '');
  if (!/eval/i.test(src)) return false;
  const ctx = scanContext(src);
  const unclosed = new Set();
  for (let i = 0; i < src.length; ) {
    const quoted = skipQuoted(src, i, unclosed);
    if (quoted !== i) { i = quoted; continue; }
    if (evalAt(src, i) && callFollows(ctx, i + 4)) return true;
    i += 1;
  }
  return false;
};
