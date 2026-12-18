import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve, delimiter } from 'node:path';

const meaningful = command => typeof command === 'string' && command.trim() &&
  !/^(?:echo|printf|true|false|:|exit)(?:\s|$)/.test(command.trim()) && !/configure|placeholder|TODO/i.test(command);
const fileExists = path => existsSync(path) && statSync(path).isFile();
const commandExists = (repoDir, bin) => {
  const paths = bin.includes('/') ? [resolve(repoDir, bin)] :
    [join(repoDir, 'node_modules/.bin', bin), ...(process.env.PATH ?? '').split(delimiter).filter(Boolean).map(dir => join(dir, bin))];
  return paths.some(path => fileExists(path) && (statSync(path).mode & 0o111) !== 0);
};
const scriptExists = (repoDir, command) => {
  const bin = command.trim().split(/\s+/)[0];
  if (!commandExists(repoDir, bin)) return false;
  const file = /^(?:node|tsx|python3?|bash|sh)\s+([^\s;&|]+)/.exec(command.trim())?.[1];
  return !file || (!file.startsWith('-') && fileExists(resolve(repoDir, file)));
};
const effectiveNpm = (repoDir, scripts, name, seen = []) => {
  const command = scripts[name];
  if (seen.includes(name) || !meaningful(command)) return false;
  const alias = /^(?:npm|pnpm) run ([\w:-]+)(?:\s+--(?:\s+[^;&|]*)?)?\s*$/.exec(command.trim());
  if (/^(?:npm|pnpm)\b/.test(command.trim()) && !alias) return false;
  return alias ? effectiveNpm(repoDir, scripts, alias[1], [...seen, name]) : scriptExists(repoDir, command);
};

// Discover only: never execute a grader, which may spend budget or require owner authority.
export const hasGraderCommand = repoDir => {
  const pkg = join(repoDir, 'package.json');
  if (existsSync(pkg)) {
    const scripts = JSON.parse(readFileSync(pkg, 'utf8')).scripts ?? {};
    if (['gate', 'grade', 'grader', 'review'].some(name => effectiveNpm(repoDir, scripts, name))) return true;
  }
  const make = join(repoDir, 'Makefile');
  if (!existsSync(make)) return false;
  const text = readFileSync(make, 'utf8');
  return ['gate', 'grade', 'grader', 'review'].some(name => {
    const target = new RegExp(`^${name}:[^\\n]*\\n((?:\\t[^\\n]*\\n|\\n)*)`, 'm').exec(text + '\n');
    const commands = target?.[1].split('\n').filter(line => line.startsWith('\t')).map(line => line.trim().replace(/^[@+-]+/, '')) ?? [];
    return commands.length > 0 && commands.every(command => meaningful(command) && scriptExists(repoDir, command));
  });
};
