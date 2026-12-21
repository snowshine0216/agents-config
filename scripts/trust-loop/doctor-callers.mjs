// Static detection of real adapter invocations. Inert strings, logs and comments never count.
const REF = String.raw`(?:trust-loop\.mjs|\.trust-loop\/adapter\.json)`;
const EXEC_JS = String.raw`(?:spawn|spawnSync|exec|execSync|execFile|execFileSync|execa|fork)`;
const EXEC_PY = String.raw`(?:subprocess\.\w+|os\.system|os\.exec\w+|os\.spawn\w+)`;
const GAP = String.raw`[\s\S]{0,300}?`;

const stripJs = (text) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/[^\n]*/g, '$1');
const stripHash = (text) => text.split(/\r?\n/).map((line) => line.replace(/(^|\s)#.*$/, '')).join('\n');

// Names bound to a literal that mentions the runner, so `const r = '.../trust-loop.mjs'; exec('node', [r])` counts.
const boundNames = (text) => [...text.matchAll(new RegExp(String.raw`\b(\w+)\s*=\s*(['"\x60])[^'"\x60\n]*${REF}[^'"\x60\n]*\2`, 'g'))].map((m) => m[1]);

const execCall = (text, execPattern) => {
  const target = [REF, ...boundNames(text).map((n) => String.raw`\b${n}\b`)].join('|');
  return new RegExp(`\\b${execPattern}\\s*\\(${GAP}(?:${target})`).test(text);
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
