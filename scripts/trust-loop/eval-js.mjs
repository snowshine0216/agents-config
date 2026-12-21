// Detect JavaScript eval calls after skipping comments outside quoted spans and regex literals.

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

const skipGerman = (src, i, unclosed) => {
  if (!src.startsWith('„', i)) return i;
  if (unclosed.has('„')) return i;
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

const REGEX_PREFIX = /^(?:return|case|throw|typeof|void|delete|new|in|instanceof|yield|await|else|do)$/i;

// Lexical mask: COMMENT reads as whitespace; LITERAL (string or regex) reads as one operand.
const COMMENT = 1;
const LITERAL = 2;

const skipBack = (src, i, mask) => {
  let j = i;
  while (j >= 0 && (mask[j] === COMMENT || /\s/.test(src[j]))) j -= 1;
  return j;
};

const prevToken = (src, i, mask) => {
  const j = skipBack(src, i - 1, mask);
  if (j < 0) return '';
  if (mask[j] === LITERAL) return 'literal';
  if (!/[A-Za-z0-9_]/.test(src[j])) return src[j];
  let k = j;
  while (k >= 0 && /[A-Za-z0-9_]/.test(src[k]) && mask[k] === 0) k -= 1;
  return src.slice(k + 1, j + 1);
};

const openParen = (src, close, mask) => {
  let depth = 0;
  for (let j = close; j >= 0; j -= 1) {
    if (mask[j] !== 0) continue;
    if (src[j] === ')') depth += 1;
    else if (src[j] === '(') {
      depth -= 1;
      if (depth === 0) return j;
    }
  }
  return -1;
};

const controlHeader = (src, i, mask) => {
  const close = skipBack(src, i - 1, mask);
  if (src[close] !== ')' || mask[close] !== 0) return false;
  const open = openParen(src, close, mask);
  return open >= 0 && /^(?:if|while|for|with)$/i.test(prevToken(src, open, mask));
};

const regexAllowed = (src, i, mask) => {
  const token = prevToken(src, i, mask);
  if (!token) return true;
  if (token === ')') return controlHeader(src, i, mask);
  if (token.length === 1) return !/[A-Za-z0-9_\]]/.test(token);
  return REGEX_PREFIX.test(token);
};

const skipRegex = (src, i, mask) => {
  if (src[i] !== '/' || src.startsWith('//', i) || src.startsWith('/*', i)) return i;
  if (!regexAllowed(src, i, mask)) return i;
  let inClass = false;
  for (let j = i + 1; j < src.length; j += 1) {
    if (src[j] === '\\') { j += 1; continue; }
    if (/[\n\r\u2028\u2029]/.test(src[j])) return i;
    if (src[j] === '[') inClass = true;
    else if (src[j] === ']') inClass = false;
    else if (src[j] === '/' && inClass !== true) {
      let k = j + 1;
      while (/[A-Za-z]/.test(src[k] ?? '')) k += 1;
      return k;
    }
  }
  return i;
};

export const withoutJsComments = (text) => {
  const src = String(text ?? '');
  const unclosed = new Set();
  const mask = new Uint8Array(src.length);
  let out = '';
  for (let i = 0; i < src.length; ) {
    const quoted = skipQuoted(src, i, unclosed);
    const literal = quoted !== i ? quoted : skipRegex(src, i, mask);
    if (literal !== i) { mask.fill(LITERAL, i, literal); out += src.slice(i, literal); i = literal; continue; }
    const next = skipJsComment(src, i);
    if (next !== i) { mask.fill(COMMENT, i, next); out += ' '; i = next; continue; }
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
