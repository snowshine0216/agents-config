// Detect JavaScript eval calls after skipping comments outside quoted spans.

const QUOTES = [
  ['```', '```', false], ['``', '``', false], ['`', '`', false],
  ['"', '"', false], ["'", "'", true],
  ['“', '”', false], ['‘', '’', true],
  ['「', '」', false], ['『', '』', false], ['«', '»', false], ['‹', '›', false],
];

const isWord = (ch) => ch != null && /[A-Za-z0-9_]/.test(ch);

const skipJsComment = (src, i) => {
  if (src.startsWith('//', i)) {
    const end = src.slice(i + 2).search(/[\n\r\u2028\u2029]/);
    return end < 0 ? src.length : i + 2 + end;
  }
  if (!src.startsWith('/*', i)) return i;
  const end = src.indexOf('*/', i + 2);
  return end < 0 ? src.length : end + 2;
};

const findClose = (src, i, close, letters) => {
  for (let j = i; j < src.length; j += 1) {
    if (src[j] === '\\') { j += 1; continue; }
    if (!src.startsWith(close, j)) continue;
    if (letters && /[A-Za-z]/.test(src[j + close.length] ?? '')) continue;
    return j + close.length;
  }
  return -1;
};

const skipGerman = (src, i) => {
  if (!src.startsWith('„', i)) return i;
  const ends = [src.indexOf('“', i + 1), src.indexOf('”', i + 1)].filter((n) => n >= 0);
  return ends.length ? Math.min(...ends) + 1 : i;
};

const skipQuoted = (src, i) => {
  const german = skipGerman(src, i);
  if (german !== i) return german;
  for (const [open, close, letters] of QUOTES) {
    if (!src.startsWith(open, i)) continue;
    if (open === "'" && /[A-Za-z]/.test(src[i - 1] ?? '')) return i;
    const end = findClose(src, i + open.length, close, letters);
    return end < 0 ? i : end;
  }
  return i;
};

export const withoutJsComments = (text) => {
  const src = String(text ?? '');
  let out = '';
  for (let i = 0; i < src.length; ) {
    const quoted = skipQuoted(src, i);
    if (quoted !== i) { out += src.slice(i, quoted); i = quoted; continue; }
    const next = skipJsComment(src, i);
    if (next !== i) { out += ' '; i = next; continue; }
    out += src[i];
    i += 1;
  }
  return out;
};

export const hasEvalCall = (visible) => {
  const src = String(visible ?? '');
  for (let i = 0; i <= src.length - 4; i += 1) {
    if (src.slice(i, i + 4).toLowerCase() !== 'eval') continue;
    if (isWord(src[i - 1]) || isWord(src[i + 4])) continue;
    let j = i + 4;
    while (src[j] === ' ' || src[j] === ')') j += 1;
    if (src[j] === '?' && src[j + 1] === '.') {
      j += 2;
      while (src[j] === ' ') j += 1;
    }
    if (src[j] === '(') return true;
  }
  return false;
};
