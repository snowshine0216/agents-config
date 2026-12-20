#!/usr/bin/env node
// Static check class: module syntax, JSON parse and adapter validity under the given roots, as a trust-loop/check-v1 envelope.
// Usage: node static-check.mjs <root>...
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { validateAdapter } from './adapter.mjs';

const SKIP = new Set(['node_modules', '.git']);
const walk = (dir) => (!existsSync(dir) ? [] : statSync(dir).isFile() ? [dir]
  : readdirSync(dir, { withFileTypes: true }).filter((d) => !SKIP.has(d.name))
    .flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)])));

const outcome = (name, fn) => {
  try { const msg = fn(); return msg ? { name, ok: false, skipped: false, failure: { kind: 'assertion', message: msg } } : { name, ok: true, skipped: false }; }
  catch (e) { return { name, ok: false, skipped: false, failure: { kind: 'assertion', message: String(e.message) } }; }
};

const syntax = (rel) => outcome(`syntax: ${rel}`, () => {
  const res = spawnSync(process.execPath, ['--check', rel], { encoding: 'utf8' });
  return res.status === 0 ? null : res.stderr.split('\n').slice(0, 5).join('\n');
});
const json = (rel) => outcome(`json parses: ${rel}`, () => { JSON.parse(readFileSync(rel, 'utf8')); return null; });
const adapter = (rel) => outcome(`adapter valid: ${rel}`, () => {
  const v = validateAdapter(JSON.parse(readFileSync(rel, 'utf8')));
  return v.ok ? null : v.problems.join('; ');
});

export const staticRows = (roots) => roots.flatMap(walk).map((p) => relative('.', p)).sort().flatMap((rel) => [
  ...(/\.m?js$/.test(rel) ? [syntax(rel)] : []),
  ...(rel.endsWith('.json') ? [json(rel)] : []),
  ...(/(?:^|\/)\.trust-loop\/adapter\.json$/.test(rel) ? [adapter(rel)] : []),
]);

const main = (roots) => {
  if (!roots.length) { process.stderr.write('usage: static-check.mjs <root>...\n'); return 2; }
  const context = process.env.TRUST_LOOP_CONTEXT ? JSON.parse(process.env.TRUST_LOOP_CONTEXT) : { task: 'local', runId: 'local', commit: 'local' };
  const stage = process.env.TRUST_LOOP_STAGE ?? 'full';
  const rows = staticRows(roots);
  const status = rows.length > 0 && rows.every((r) => r.ok) ? 'PASS' : 'FAIL';
  const envelope = { schema: 'trust-loop/check-v1', task: context.task, runId: context.runId, commit: context.commit, stage, id: 'static', type: 'static', status, assertions: rows };
  if (process.env.TRUST_LOOP_RESULT_DIR) writeFileSync(join(process.env.TRUST_LOOP_RESULT_DIR, `${stage}-static.json`), JSON.stringify(envelope));
  for (const r of rows.filter((x) => !x.ok)) process.stdout.write(`FAIL ${r.name}\n  ${r.failure.message}\n`);
  process.stdout.write(`static: ${rows.filter((r) => r.ok).length}/${rows.length} ok\n`);
  return status === 'PASS' ? 0 : 1;
};

process.exitCode = main(process.argv.slice(2));
