// Disposable fixture projects for the portability suite. Same risks, different trees, runners and command names.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { createHash } from 'node:crypto';

export const LAYOUTS = {
  npm: {
    decoder: 'src/decoder/decode.mjs', report: 'src/report.mjs', ledger: 'src/ledger.mjs', runner: 'checks/run.mjs', ledgerDoc: 'docs/corrections.md',
    commands: { unit: 'test', static: 'check', integration: 'contract', property: 'property', fuzz: 'fuzz', model: 'model', mutation: 'mutate' },
  },
  make: {
    decoder: 'lib/codec/parse_order.mjs', report: 'lib/summary.mjs', ledger: 'lib/account.mjs', runner: 'tools/qa/checks.mjs', ledgerDoc: 'LEDGER.md',
    commands: { unit: 'unit', static: 'lint', integration: 'contract-tests', property: 'prop', fuzz: 'fuzz-run', model: 'model', mutation: 'mutation' },
  },
};

export const DECODER = {
  ok: `export const decode = (text) => {\n  const o = JSON.parse(text);\n  if (typeof o?.id !== 'string') throw new Error('id required'); // guard:id\n  return { id: o.id, qty: Number(o.qty ?? 0) };\n};\n`,
  refactor: `const parse = (text) => JSON.parse(text) ?? {};\nexport const decode = (text) => {\n  const { id, qty = 0 } = parse(text);\n  if (typeof id !== 'string') throw new Error('id required'); // guard:id\n  return { id, qty: Number(qty) };\n};\n`,
  noGuard: `export const decode = (text) => {\n  const o = JSON.parse(text);\n  return { id: o?.id, qty: Number(o?.qty ?? 0) };\n};\n`,
  dropsQty: `export const decode = (text) => {\n  const o = JSON.parse(text);\n  if (typeof o?.id !== 'string') throw new Error('id required'); // guard:id\n  return { id: o.id, qty: 0 };\n};\n`,
};
export const LEDGER = {
  ok: `export const post = (balance, amount) => (balance + amount < 0 ? balance : balance + amount);\n`,
  v2: `export const post = (balance, amount) => {\n  const next = balance + amount;\n  return next < 0 ? balance : next;\n};\n`,
  broken: `export const post = (balance, amount) => balance + amount;\n`,
};
export const sha = (text) => createHash('sha256').update(text).digest('hex');

const reportSource = (l) => {
  const rel = relative(dirname(l.report), l.decoder);
  return `import { decode } from '${rel.startsWith('.') ? rel : `./${rel}`}';\nexport const total = (texts) => texts.map(decode).reduce((s, o) => s + o.qty, 0);\n`;
};

const nativeFiles = (kind, l) => (kind === 'npm'
  ? { 'package.json': JSON.stringify({ name: 'fixture', private: true, type: 'module', scripts: Object.fromEntries(Object.entries(l.commands).map(([cls, id]) => [id, `node ${l.runner} ${cls}`])) }, null, 2) }
  : { Makefile: Object.entries(l.commands).map(([cls, id]) => `${id}:\n\tnode ${l.runner} ${cls}\n`).join('\n') });

export const adapterFor = (l, { reviewedLedger = LEDGER.ok, withFuzz = true } = {}) => ({
  schema: 'trust-loop/adapter-v1',
  capabilities: [
    { id: 'decoder', paths: [`${dirname(l.decoder)}/**`], boundaries: ['untrusted-input', 'typed'], behaviors: [
      { id: 'decoder.keeps-fields', class: 'unit', assertions: ['decodes every field', 'decodes the id'] },
      { id: 'decoder.requires-id', class: 'integration', assertions: ['rejects a payload without id'], safeguard: true },
    ] },
    { id: 'report', paths: [l.report], behaviors: [{ id: 'report.totals', class: 'unit', assertions: ['report totals match'] }] },
    { id: 'ledger', paths: [l.ledger], boundaries: ['concurrency'], model: {
      id: 'ledger-model', invariant: 'balance never negative', symbols: ['post'], events: ['post'], files: [l.ledger],
      reviewed: { revision: 'fixture-review', events: ['post'], files: { [l.ledger]: sha(reviewedLedger) } },
    } },
  ],
  edges: [{ from: 'decoder', to: 'report' }],
  cases: {
    'decoder.valid': { class: 'integration', assertions: ['accepts a complete payload'] },
    'decoder.invalid': { class: 'integration', assertions: ['rejects a payload without id'] },
  },
  commands: withFuzz ? l.commands : Object.fromEntries(Object.entries(l.commands).filter(([k]) => k !== 'fuzz')),
  exempt: [`${dirname(l.runner)}/**`],
  ledger: l.ledgerDoc,
});

const git = (repo, ...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
export const commitAll = (repo, message) => {
  git(repo, 'add', '-A');
  git(repo, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-q', '--allow-empty', '-m', message);
  return git(repo, 'rev-parse', 'HEAD');
};
export const writeFiles = (repo, files) => {
  for (const [path, text] of Object.entries(files)) {
    if (text === null) { rmSync(join(repo, path), { force: true }); continue; }
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), typeof text === 'string' ? text : `${JSON.stringify(text, null, 2)}\n`);
  }
};
export const moveFile = (repo, from, to) => { mkdirSync(dirname(join(repo, to)), { recursive: true }); renameSync(join(repo, from), join(repo, to)); };
export const readJson = (repo, path) => JSON.parse(readFileSync(join(repo, path), 'utf8'));

export const createProject = (repo, kind, { decoder = DECODER.ok, ledger = LEDGER.ok, adapter = {}, ledgerRows = ['R0'] } = {}) => {
  const l = LAYOUTS[kind];
  mkdirSync(repo, { recursive: true });
  git(repo, 'init', '-q', '-b', 'main');
  const config = { root: relative(dirname(l.runner), '.') || '.', decoder: l.decoder, report: l.report, ledger: l.ledger, skip: [], omit: [] };
  writeFiles(repo, {
    [l.decoder]: decoder, [l.report]: reportSource(l), [l.ledger]: ledger,
    [l.runner]: readFileSync(new URL('./portable-checks.mjs', import.meta.url), 'utf8'),
    [join(dirname(l.runner), 'config.json')]: config,
    [l.ledgerDoc]: `| Id | Correction |\n|---|---|\n${ledgerRows.map((r) => `| ${r} | fixture |`).join('\n')}\n`,
    '.trust-loop/adapter.json': adapterFor(l, adapter),
    ...nativeFiles(kind, l),
  });
  return { layout: l, base: commitAll(repo, 'base') };
};
