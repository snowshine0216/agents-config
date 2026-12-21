#!/usr/bin/env node
// Run a test command that writes a JUnit XML report (Vitest `--reporter=junit`, pytest `--junitxml`) and
// translate the report into one trust-loop/check-v1 envelope, like node-check.mjs does for node:test.
// Usage: node junit-check.mjs <class> <report.xml> -- <command> [args...]
// The report is deleted before the command runs, so an earlier file is never replayed. No shell is used.
// Setup failures (pytest <error>, file- or suite-level Vitest failures, import and syntax errors) get
// failure.kind "setup"; other failures are "assertion". Skipped cases stay skipped and never prove a behavior.
// Playwright (root <testsuites id=...>) writes <failure> only for expect() mismatches and <error> for every other
// error (timeouts, thrown errors), which in a browser journey usually means the product broke: there <error> is
// "assertion" unless it is environmental (missing browser, launch or connect failure, refused connection).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHECK_CLASSES } from './adapter.mjs';
import { toEnvelope } from './node-check.mjs';

const ENTITIES = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const SETUP_RE = /\b(SyntaxError|ERR_MODULE_NOT_FOUND|Cannot find module|ModuleNotFoundError|ImportError|ENOENT)\b/;
const PLAYWRIGHT_ENV_RE = /Executable doesn't exist|browserType\.(launch|connect)|net::ERR_CONNECTION_REFUSED/i;
const TESTCASE = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g;

const codePoint = (ref) => String.fromCodePoint(/^#x/i.test(ref) ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10));
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, ref) => (ref[0] === '#' ? codePoint(ref) : ENTITIES[ref] ?? m));
const attrsOf = (s) => Object.fromEntries([...s.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)].map(([, k, a, b]) => [k, decode(a ?? b)]));

const childOf = (body, tag) => {
  const m = new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`).exec(body ?? '');
  if (!m) return null;
  const text = decode((m[2] ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim();
  return { attrs: attrsOf(m[1]), text };
};

const isSuiteLevel = (tc, all) => tc.name === tc.classname
  || all.some((o) => o.classname === tc.classname && o.name.startsWith(`${tc.name} > `));

const isPlaywright = (xml) => 'id' in attrsOf(/<testsuites\b([^>]*)>/.exec(xml)?.[1] ?? '');

const failureOf = (tc, all, playwright) => {
  const error = childOf(tc.body, 'error');
  const failure = error ?? childOf(tc.body, 'failure');
  if (!failure) return null;
  const message = failure.attrs.message || failure.text.split('\n')[0] || failure.attrs.type || 'failed';
  const detail = `${message}\n${failure.text}`;
  const errorIsSetup = !playwright || PLAYWRIGHT_ENV_RE.test(detail);
  const setup = (Boolean(error) && errorIsSetup) || isSuiteLevel(tc, all) || SETUP_RE.test(detail);
  return { kind: setup ? 'setup' : 'assertion', message };
};

const rowOf = (tc, all, playwright) => {
  const failure = failureOf(tc, all, playwright);
  return { name: tc.name, file: tc.file ?? tc.classname ?? null, ok: !failure, skipped: Boolean(childOf(tc.body, 'skipped')), ...(failure ? { failure } : {}) };
};

export const parseJUnit = (xml) => {
  if (!/<testsuites?\b/.test(xml)) return [];
  const all = [...xml.matchAll(TESTCASE)].map(([, a, body]) => ({ ...attrsOf(a), body: body ?? '' }))
    .map((tc) => ({ ...tc, name: tc.name ?? '' }));
  const playwright = isPlaywright(xml);
  return all.map((tc) => rowOf(tc, all, playwright));
};

const readReport = (path) => {
  if (!existsSync(path)) return { rows: [], problems: [`no report at ${path} after the command`] };
  const rows = parseJUnit(readFileSync(path, 'utf8'));
  return { rows, problems: rows.length ? [] : [`zero test cases in ${path}`] };
};

const runCommand = ([cmd, ...args]) => {
  const res = spawnSync(cmd, args, { stdio: ['ignore', 'inherit', 'inherit'] });
  if (res.error) return { status: 1, problems: [`could not run ${cmd}: ${res.error.message}`] };
  const status = res.status ?? 1;
  return { status, problems: status === 0 ? [] : [`command exited ${res.status ?? res.signal}`] };
};

const usage = () => { process.stderr.write(`usage: junit-check.mjs <${CHECK_CLASSES.join('|')}> <report.xml> -- <command> [args...]\n`); return 2; };

export const main = (argv) => {
  const [cls, report] = argv;
  const command = argv.slice(3);
  if (!CHECK_CLASSES.includes(cls) || !report || argv[2] !== '--' || !command.length) return usage();
  const path = resolve(report);
  rmSync(path, { force: true });
  const ran = runCommand(command);
  const { rows, problems } = readReport(path);
  const context = process.env.TRUST_LOOP_CONTEXT ? JSON.parse(process.env.TRUST_LOOP_CONTEXT) : { task: 'local', runId: 'local', commit: 'local' };
  const stage = process.env.TRUST_LOOP_STAGE ?? 'full';
  const all = [...ran.problems, ...problems];
  const envelope = { ...toEnvelope({ cls, context, stage, rows, status: ran.status }), ...(all.length ? { problems: all } : {}) };
  if (process.env.TRUST_LOOP_RESULT_DIR) writeFileSync(join(process.env.TRUST_LOOP_RESULT_DIR, `${stage}-${cls}.json`), JSON.stringify(envelope));
  return envelope.status === 'PASS' ? 0 : Math.max(1, ran.status);
};

const invokedDirectly = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (invokedDirectly()) process.exitCode = main(process.argv.slice(2));
