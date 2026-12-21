// Conservative JavaScript eval detection. Any `eval` outside prose quotes that is followed by a call
// (after whitespace, closing parens, `?.` or comments) counts, wherever it sits in the code.
import vm from 'node:vm';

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

const skipGerman = ({ src, germanEnds }, i, unclosed) => {
  if (!src.startsWith('„', i) || unclosed.has('„')) return i;
  if (germanEnds[i + 1] >= 0) return germanEnds[i + 1] + 1;
  unclosed.add('„');
  return i;
};

const skipQuoted = (ctx, i, unclosed) => {
  const { src } = ctx;
  const german = skipGerman(ctx, i, unclosed);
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

// Next marker position at or after each index, built once so every scan below stays linear.
const nextIndex = (src, found) => {
  const next = new Int32Array(src.length + 2).fill(-1);
  for (let i = src.length - 1; i >= 0; i -= 1) next[i] = found(i) ? i : next[i + 1];
  return next;
};

const LINE_COMMENTS = ['//', '<!--', '-->'];

const scanContext = (src) => ({
  src,
  closes: nextIndex(src, (i) => src.startsWith('*/', i)),
  breaks: nextIndex(src, (i) => /[\n\r\u2028\u2029]/.test(src[i])),
  germanEnds: nextIndex(src, (i) => src[i] === '“' || src[i] === '”'),
});

const skipComment = ({ src, closes, breaks }, j) => {
  if (src.startsWith('/*', j)) return closes[j + 2] < 0 ? src.length : closes[j + 2] + 2;
  const marker = LINE_COMMENTS.find((m) => src.startsWith(m, j));
  if (!marker) return j;
  return breaks[j + marker.length] < 0 ? src.length : breaks[j + marker.length];
};

const skipFiller = (ctx, j) => {
  if (/[\s)]/.test(ctx.src[j] ?? '')) return j + 1;
  if (ctx.src.startsWith('?.', j)) return j + 2;
  return skipComment(ctx, j);
};

// End of the filler run starting at each index, computed once right to left (every step moves right).
const fillerEnds = (ctx) => {
  const ends = new Int32Array(ctx.src.length + 1);
  ends[ctx.src.length] = ctx.src.length;
  for (let j = ctx.src.length - 1; j >= 0; j -= 1) {
    const next = skipFiller(ctx, j);
    ends[j] = next === j ? j : ends[Math.min(next, ctx.src.length)];
  }
  return ends;
};

const callFollows = (ctx, start) => ctx.src[ctx.ends[start]] === '(';

const evalAt = (src, i) => src.slice(i, i + 4).toLowerCase() === 'eval'
  && !isWord(src[i - 1]) && !isWord(src[i + 4]);

const compiles = (src) => {
  try { new vm.Script(src); return true; } catch { return false; }
};

const evalPositions = (src) => [...src.matchAll(/eval/gi)].map((m) => m.index).filter((i) => evalAt(src, i));

const quoteAwareCall = (ctx) => {
  const { src } = ctx;
  const unclosed = new Set();
  for (let i = 0; i < src.length; ) {
    const quoted = skipQuoted(ctx, i, unclosed);
    if (quoted !== i) { i = quoted; continue; }
    if (evalAt(src, i) && callFollows(ctx, i + 4)) return true;
    i += 1;
  }
  return false;
};

// Text that compiles as a script and holds an eval call anywhere, ignoring quote state, is JavaScript.
// Compile only: the text is never run.
const rawCall = (ctx) => evalPositions(ctx.src).some((i) => callFollows(ctx, i + 4)) && compiles(ctx.src);

export const hasEvalCall = (text) => {
  const src = String(text ?? '');
  if (!/eval/i.test(src)) return false;
  const ctx = scanContext(src);
  ctx.ends = fillerEnds(ctx);
  return rawCall(ctx) || quoteAwareCall(ctx);
};
