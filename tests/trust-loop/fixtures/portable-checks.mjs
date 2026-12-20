// Native checks runner copied into each fixture project. Executes real code and writes trust-loop/check-v1 results.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(join(here, 'config.json'), 'utf8'));
const root = join(here, cfg.root);
const cls = process.argv[2];
const ctx = process.env.TRUST_LOOP_CONTEXT ? JSON.parse(process.env.TRUST_LOOP_CONTEXT) : { task: 'local', runId: 'local', commit: 'local' };
const seed0 = Number(process.env.TRUST_LOOP_SEED ?? 1);
const load = async (rel) => { try { return await import(pathToFileURL(join(root, rel)).href); } catch (e) { e.setup = true; throw e; } };
const rows = [];
const extra = {};
const check = async (name, fn) => {
  if (cfg.omit.includes(name)) return;
  if (cfg.skip.includes(name)) { rows.push({ name, ok: true, skipped: true }); return; }
  try { await fn(); rows.push({ name, ok: true, skipped: false }); } catch (e) {
    rows.push({ name, ok: false, skipped: false, failure: { kind: e.setup ? 'setup' : 'assertion', message: String(e.message) } });
  }
};
const expect = (cond, message) => { if (!cond) throw new Error(message); };
const prng = (seed) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

const suites = {
  unit: async () => {
    await check('decodes every field', async () => { const o = (await load(cfg.decoder)).decode('{"id":"a","qty":2}'); expect(o.qty === 2, `qty lost: got ${o.qty}`); });
    await check('decodes the id', async () => expect((await load(cfg.decoder)).decode('{"id":"a"}').id === 'a', 'id lost'));
    await check('report totals match', async () => { const t = (await load(cfg.report)).total(['{"id":"a","qty":2}', '{"id":"b","qty":3}']); expect(t === 5, `total ${t} != 5`); });
  },
  static: async () => {
    await check('all modules load', async () => { for (const m of [cfg.decoder, cfg.report, cfg.ledger]) await load(m); });
  },
  integration: async () => {
    const { decode } = await load(cfg.decoder);
    await check('accepts a complete payload', () => expect(decode('{"id":"x","qty":1}').id === 'x', 'complete payload rejected'));
    await check('rejects a payload without id', () => { let threw = false; try { decode('{"qty":1}'); } catch { threw = true; } expect(threw, 'payload without id was accepted'); });
  },
  property: async () => {
    const { decode } = await load(cfg.decoder);
    const rnd = prng(seed0);
    extra.seed = seed0; extra.cases = 200;
    await check('decode round-trips generated orders', () => {
      for (let i = 0; i < 200; i++) {
        const o = { id: `o${Math.floor(rnd() * 1e6)}`, qty: Math.floor(rnd() * 100) };
        const d = decode(JSON.stringify(o));
        expect(d.id === o.id && d.qty === o.qty, `round trip failed for ${JSON.stringify(o)}`);
      }
    });
  },
  fuzz: async () => {
    const { decode } = await load(cfg.decoder);
    const rnd = prng(seed0 + 7), alphabet = '{}[]":,0123456789abcdefnulltrue- \\';
    extra.seed = seed0 + 7; extra.corpus = 300;
    await check('malformed input only raises errors', () => {
      for (let i = 0; i < 300; i++) {
        const text = Array.from({ length: Math.floor(rnd() * 24) }, () => alphabet[Math.floor(rnd() * alphabet.length)]).join('');
        try { const d = decode(text); expect(typeof d.id === 'string', `accepted ${JSON.stringify(text)} without an id`); } catch (e) { expect(e instanceof Error, `non-error thrown for ${text}`); }
      }
    });
  },
  model: async () => {
    const { post } = await load(cfg.ledger);
    const explore = (step, depth) => {
      let states = 0, counterexample = null;
      const walk = (bal, trace) => {
        states++;
        if (bal < 0) { counterexample ??= trace; return; }
        if (trace.length === depth) return;
        for (const a of [-2, -1, 1, 2]) walk(step(bal, a), [...trace, `post(${a})`]);
      };
      walk(0, []);
      return { states, counterexample };
    };
    const real = explore(post, 4), broken = explore((b, a) => b + a, 4);
    extra.models = [{ id: 'ledger-model', kind: 'bounded', holds: real.counterexample === null, counterexample: real.counterexample, invariant: 'balance never negative', coveredSymbols: ['post'], assumptions: ['single writer', 'amounts in {-2,-1,1,2}'], bounds: { depth: 4 }, statesExplored: real.states, brokenVariant: { id: 'unguarded-post', rejected: broken.counterexample !== null, counterexample: broken.counterexample ?? [] } }];
    await check('ledger invariant holds within depth 4', () => expect(real.counterexample === null, `violated by ${real.counterexample}`));
  },
  mutation: async () => {
    const source = readFileSync(join(root, cfg.decoder), 'utf8');
    const dir = mkdtempSync(join(tmpdir(), 'fixture-mutant-'));
    try {
      writeFileSync(join(dir, 'mutant.mjs'), source.split('\n').filter((line) => !line.includes('// guard:id')).join('\n'));
      const { decode } = await import(pathToFileURL(join(dir, 'mutant.mjs')).href);
      let threw = false; try { decode('{"qty":1}'); } catch { threw = true; }
      extra.faults = [{ behavior: 'decoder.requires-id', variant: 'drop id guard', killed: !threw, killedBy: threw ? [] : ['rejects a payload without id'] }];
      await check('mutation variants executed', () => expect(source.includes('// guard:id'), 'guard marker missing; mutant equals original'));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  },
};

await suites[cls]();
const result = { schema: 'trust-loop/check-v1', task: ctx.task, runId: ctx.runId, commit: ctx.commit, stage: process.env.TRUST_LOOP_STAGE ?? 'full', id: cls, type: cls, status: rows.every((r) => r.ok) ? 'PASS' : 'FAIL', assertions: rows, ...extra };
if (process.env.TRUST_LOOP_RESULT_DIR) writeFileSync(join(process.env.TRUST_LOOP_RESULT_DIR, `${result.stage}-${cls}.json`), JSON.stringify(result));
console.log(`${cls}: ${rows.map((r) => `${r.ok ? 'ok' : 'FAIL'}${r.skipped ? '(skipped)' : ''} ${r.name}`).join('; ')}`);
process.exit(rows.every((r) => r.ok) ? 0 : 1);
