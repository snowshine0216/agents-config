// Static detection of real adapter invocations. Inert strings, logs and comments never count.
const REF = String.raw`(?:trust-loop\.mjs|\.trust-loop\/adapter\.json)`;
const EXEC_JS = String.raw`(?:spawn|spawnSync|exec|execSync|execFile|execFileSync|execa|fork)`;
const EXEC_PY = String.raw`(?:subprocess\.\w+|os\.system|os\.exec\w+|os\.spawn\w+)`;

const stripJs = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const stripHash = (text) => text.split(/\r?\n/).map((line) => line.replace(/(^|\s)#.*$/, '')).join('\n');

// Names bound to a literal that mentions the runner, so `const r = '.../trust-loop.mjs'; exec('node', [r])` counts.
const boundNames = (text) => [...text.matchAll(new RegExp(String.raw`\b(\w+)\s*=\s*(['"\x60])[^'"\x60\n]*${REF}[^'"\x60\n]*\2`, 'g'))].map((m) => m[1]);

// Text between the parentheses of a call, honoring nesting and quoted strings.
const argsFrom = (text, open) => {
  const walk = (i, depth, quote) => {
    if (i >= text.length) return text.slice(open + 1);
    const c = text[i];
    if (quote) return walk(i + (c === '\\' ? 2 : 1), depth, c === quote ? null : quote);
    if (/['"\x60]/.test(c)) return walk(i + 1, depth, c);
    if (c === '(') return walk(i + 1, depth + 1, null);
    return c === ')' && depth === 1 ? text.slice(open + 1, i) : walk(i + 1, c === ')' ? depth - 1 : depth, null);
  };
  return walk(open, 0, null);
};

const callArguments = (text, execPattern) => [...text.matchAll(new RegExp(`\\b${execPattern}\\s*\\(`, 'g'))].map((m) => argsFrom(text, m.index + m[0].length - 1));

// Only the call's own argument list counts: the runner literal, or a name bound to it, must appear inside it.
const execCall = (text, execPattern) => {
  const target = new RegExp([REF, ...boundNames(text).map((n) => String.raw`\b${n}\b`)].join('|'));
  return callArguments(text, execPattern).some((args) => target.test(args));
};

const jsWired = (raw) => {
  const text = stripJs(raw);
  const imported = new RegExp(String.raw`\bimport\s*(?:[^'"\x60;]*?\bfrom\s*)?\(?\s*['"][^'"]*${REF}['"]`).test(text);
  const shell = new RegExp(String.raw`\$\x60[^\x60]*\bnode\b[^\x60]*${REF}`).test(text);
  return imported || shell || execCall(text, EXEC_JS);
};

const pyWired = (raw) => execCall(stripHash(raw), EXEC_PY);

// Shell-like text (Makefile, hooks, workflows): an interpreter invocation on a line that is not echoed or commented.
const shellWired = (raw) => stripHash(raw).split(/\r?\n/)
  .filter((line) => !/^\s*(?:echo|printf)\b/.test(line.replace(/^\t/, '')))
  .some((line) => new RegExp(String.raw`\b(?:node|nodejs|bun|deno|tsx|npx|python3?)\b[^\n]*${REF}`).test(line));

export const commandWired = (command) => shellWired(String(command));

export const referencesAdapterText = (rel, text) => {
  if (/\.(?:mjs|js|ts)$/.test(rel)) return jsWired(text);
  if (/\.py$/.test(rel)) return pyWired(text);
  return shellWired(text);
};
