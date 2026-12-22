// Shared fixtures for the eval script tests: the contracts.md examples and temporary projects.
import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { SKILL, readSkill } from './eval-skill-helpers.mjs';

export const SCRIPTS = join(SKILL, 'scripts');
export const LIB = join(SKILL, 'templates/node/lib');
const fence = (tag) => new RegExp('^```\\w+ ' + tag + '\\n([\\s\\S]*?)^```', 'm').exec(readSkill('references/contracts.md'))[1];
export const example = (tag) => fence(tag);
export const examplePlan = () => JSON.parse(fence('plan'));
export const exampleLines = (tag) => fence(tag).trim().split('\n').map((l) => JSON.parse(l));
export const DIGEST = () => /Digest of the example plan: `([0-9a-f]{64})`/.exec(readSkill('references/contracts.md'))[1];

export const tmp = (t, name = 'eval-') => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), name)));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};
export const put = (root, path, text) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
};
export const jsonl = (rows) => rows.map((r) => `${JSON.stringify(r)}\n`).join('');

const entries = (root, dir) => readdirSync(dir).flatMap((name) => {
  const path = join(dir, name);
  const s = lstatSync(path);
  const body = s.isSymbolicLink() ? readlinkSync(path) : s.isFile() ? readFileSync(path, 'base64') : '';
  const row = [relative(root, path), s.mode, s.mtimeMs, s.nlink, body].join('|');
  return s.isDirectory() ? [row, ...entries(root, path)] : [row];
});
// File list, contents and modification times of a folder.
export const snapshot = (root) => entries(root, root).sort();

export const node = (script, args = [], { input = '', env = process.env, cwd } = {}) => {
  const r = spawnSync(process.execPath, [script, ...args], { input, env, cwd, encoding: 'utf8', timeout: 60000 });
  const json = (() => { try { return JSON.parse(r.stdout); } catch { return null; } })();
  return { code: r.status, json, stdout: r.stdout, stderr: r.stderr };
};
export const script = (name, args, options) => node(join(SCRIPTS, name), args, options);
export const scaffold = (project, plan = examplePlan(), digest = DIGEST()) =>
  script('scaffold.mjs', ['--project', project, '--digest', digest], { input: JSON.stringify(plan) });
export const scaffolded = (t, plan = examplePlan(), digest = DIGEST()) => {
  const project = tmp(t);
  const r = scaffold(project, plan, digest);
  if (r.code !== 0) throw new Error(`scaffold failed: ${r.stdout}${r.stderr}`);
  return project;
};
export const addRecordings = (project) => put(project, 'evals/recordings/base.jsonl', fence('recordings'));

// A code evaluator that reads the join condition of the example suite.
export const JOIN_CHECK = `export const evaluate = ({ output }) => {
  if (typeof output?.sql !== 'string') return { verdict: 'UNPROVEN', reason: 'no sql' };
  const ok = !output.sql.includes('o.id = c.id');
  return { verdict: ok ? 'PASS' : 'FAIL', reason: ok ? 'joins on the key' : 'joins on the wrong column' };
};
`;
