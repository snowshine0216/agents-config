// Pin a tested revision: build an offline bundle with `git archive`, rerun the suite from a clean extraction
// with a throwaway HOME (no personal home, global skills or hooks) and record PIN.json.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { digest } from './evidence.mjs';
import { CLI_VERSION, cliDigestAt } from './trust-loop.mjs';

export const BUNDLE_PATHS = Object.freeze([
  'AGENTS.md', 'OPERATING-CONTRACT.md', 'Makefile', '.trust-loop', '.githooks', 'scripts/trust-loop', 'tests/trust-loop',
  'docs/closure.md', 'docs/engineering.md', 'docs/agents/rule-inventory.json', 'docs/agents/codex-line-classification.json', 'docs/agents/claude-line-classification.json',
  'docs/agents/skill-catalog.json',
]);
export const SCHEMAS = Object.freeze({ adapter: 'trust-loop/adapter-v1', plan: 'trust-loop/plan-v1', run: 'trust-loop/run-v1', verdict: 'trust-loop/verdict-v1', check: 'trust-loop/check-v1' });

const must = (res, what) => { if (res.status !== 0) throw Error(`${what} failed: ${res.stderr}`); return res.stdout; };

export const pinRevision = ({ repo, rev = 'HEAD', out }) => {
  const revision = must(spawnSync('git', ['-C', repo, 'rev-parse', '--verify', `${rev}^{commit}`], { encoding: 'utf8' }), 'rev-parse').trim();
  if (existsSync(out)) throw Error(`${out} already exists; pins are never overwritten`);
  mkdirSync(out, { recursive: true });
  const bundle = join(out, `trust-loop-${revision.slice(0, 12)}.tar.gz`);
  must(spawnSync('git', ['-C', repo, 'archive', '--format=tar.gz', '-o', bundle, revision, '--', ...BUNDLE_PATHS], { encoding: 'utf8' }), 'git archive');
  const work = mkdtempSync(join(tmpdir(), 'trust-loop-pin-'));
  try {
    const src = join(work, 'src'), home = join(work, 'home');
    mkdirSync(src); mkdirSync(home);
    must(spawnSync('tar', ['-xzf', bundle, '-C', src], { encoding: 'utf8' }), 'extract');
    const tests = readdirSync(join(src, 'tests/trust-loop')).filter((f) => f.endsWith('.test.mjs')).sort().map((f) => `tests/trust-loop/${f}`);
    const report = join(out, 'fixture-report.json');
    const res = spawnSync(process.execPath, ['--test', ...tests], {
      cwd: src, encoding: 'utf8', timeout: 900_000,
      env: { PATH: process.env.PATH, HOME: home, TMPDIR: tmpdir(), LANG: 'C.UTF-8', TRUST_LOOP_FIXTURE_REPORT: report },
    });
    writeFileSync(join(out, 'test-output.txt'), `${res.stdout}${res.stderr}`);
    const count = (k) => Number(new RegExp(`^ℹ ${k} (\\d+)$`, 'm').exec(res.stdout)?.[1] ?? NaN);
    const pin = {
      revision, schemas: SCHEMAS, node: process.version,
      cli: { version: CLI_VERSION, digest: cliDigestAt(join(src, 'scripts/trust-loop')) },
      bundle: { file: bundle.split('/').pop(), sha256: digest(readFileSync(bundle)), paths: BUNDLE_PATHS },
      cleanRerun: { personalHome: false, status: res.status, tests: count('tests'), pass: count('pass'), fail: count('fail'), skipped: count('skipped') },
      fixtures: existsSync(report) ? JSON.parse(readFileSync(report, 'utf8')) : null,
    };
    writeFileSync(join(out, 'PIN.json'), `${JSON.stringify(pin, null, 2)}\n`);
    return { ok: res.status === 0 && pin.cleanRerun.fail === 0 && pin.cleanRerun.pass > 0 && pin.fixtures !== null, pin, out };
  } finally { rmSync(work, { recursive: true, force: true }); }
};

const invokedDirectly = () => { try { return realpathSync(process.argv[1]) === fileURLToPath(import.meta.url); } catch { return false; } };
if (invokedDirectly()) {
  const arg = (f) => { const i = process.argv.indexOf(f); return i > 0 ? process.argv[i + 1] : null; };
  const res = pinRevision({ repo: resolve(arg('--repo') ?? process.cwd()), rev: arg('--rev') ?? 'HEAD', out: resolve(arg('--out') ?? 'trust-loop-pin') });
  console.log(JSON.stringify({ ok: res.ok, out: res.out, revision: res.pin.revision, cleanRerun: res.pin.cleanRerun, bundle: res.pin.bundle }, null, 2));
  process.exit(res.ok ? 0 : 1);
}
