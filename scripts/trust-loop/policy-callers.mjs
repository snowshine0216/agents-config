// Conservative static discovery. A syntactic caller is not proof of execution.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const tokens = source => [...source.matchAll(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|[A-Za-z_$][\w$]*|[^\s]/g)]
  .map(match => match[0]).filter(token => !token.startsWith('//') && !token.startsWith('/*'));
const quoted = token => /^['"]/.test(token ?? '');

const callsImport = (source, target, callerPath) => {
  const parts = tokens(source);
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] !== 'import' || parts[i + 1] === '(') continue;
    const end = parts.indexOf('from', i + 1);
    if (end < 0 || parts.slice(i + 1, end).includes(';')) continue;
    const module = parts[end + 1];
    if (!quoted(module) || !module.slice(1, -1).startsWith('.')) continue;
    if (resolve(dirname(callerPath), module.slice(1, -1)) !== resolve(target)) continue;
    const bindings = parts.slice(i + 1, end);
    const names = bindings.filter((token, n) => /^[A-Za-z_$][\w$]*$/.test(token) && token !== 'as' && bindings[n + 1] !== 'as');
    const rest = parts.slice(end + 2);
    if (names.some(name => rest.some((token, n) => token === name && (rest[n + 1] === '(' || (rest[n + 1] === '.' && rest[n + 3] === '('))))) return true;
  }
  return false;
};

export const findPolicyCallers = (repoDir, target) => {
  const candidates = ['scripts/gate.mjs', 'scripts/complete.mjs', 'scripts/verify.mjs', 'scripts/publication.mjs'];
  return candidates.filter(rel => {
    const path = join(repoDir, rel);
    return existsSync(path) && statSync(path).isFile() && callsImport(readFileSync(path, 'utf8'), target, path);
  });
};
