// Run the real capability through the adapter and the guard, saving each trace start before the work.
import { randomUUID } from 'node:crypto';
import { gradeCase, sumCost, sumTokens } from './grade.mjs';
import { createGuard } from './guard.mjs';

const at = () => new Date().toISOString();

const meter = (guard) => {
  let attempts = [];
  const record = (usage) => { attempts = [...attempts, usage]; };
  return { call: (request) => guard.call(request, record), attempts: () => attempts };
};

const usageOf = (attempts, currency, latencyMs) => ({
  ...sumTokens(attempts),
  cost: attempts.length ? sumCost(attempts.map((u) => u.cost), currency) : { amount: 0, currency },
  latencyMs,
});

const attemptRun = async (adapter, testCase, call) => {
  try {
    const output = await adapter.run({ testCase: structuredClone(testCase), call });
    return { output: JSON.parse(JSON.stringify(output ?? null)), end: { status: 'ok' } };
  } catch (error) {
    // The message is not recorded: it can carry secrets.
    const type = String(error?.name || 'Error');
    const status = error?.timedOut ? 'timeout' : 'error';
    return { output: null, end: { status, error: { type, message: 'the adapter failed; message not recorded' } } };
  }
};

const versionsOf = (adapter) => Object.fromEntries(['code', 'prompt', 'model', 'settings']
  .map((key) => [key, String(adapter.versions?.[key] || 'unknown')]));

const startOf = (id, testCase, trial, versions) => ({ event: 'start', trace: id, span: 's1', parent: null,
  kind: 'request', name: 'eval-case', case: testCase.id, trial, at: at(), versions });

const finishOf = (id, output, end) => ({ event: 'end', trace: id, span: 's1', at: at(), ...end,
  ...(output !== null && typeof output === 'object' && !Array.isArray(output) ? { output } : {}) });

const liveCase = async (context, { testCase, trial }) => {
  const { suite, adapter, guard, trace } = context;
  // Random, because labels and judge verdicts point at it and it must never repeat.
  const id = `t-${randomUUID()}`;
  const versions = versionsOf(adapter);
  const start = startOf(id, testCase, trial, versions);
  trace([start]);
  const spent = meter(guard);
  const began = performance.now();
  const { output, end } = await attemptRun(adapter, testCase, spent.call);
  const latencyMs = Math.round(performance.now() - began);
  const finish = finishOf(id, output, end);
  trace([finish]);
  return gradeCase(suite, { testCase, trial, output, events: [start, finish], trace: id, mode: 'live', call: spent.call,
    versions, failure: end.status === 'ok' ? null : `the capability did not finish: ${end.status}`,
    usage: usageOf(spent.attempts(), suite.plan.ceilings.spend.currency, latencyMs) });
};

export const live = (suite, wanted, save, { adapter, trace }) => {
  const context = { suite, adapter, trace, guard: createGuard(suite.plan.ceilings) };
  return wanted.reduce(async (done, pair) => {
    const state = await done;
    if (state.stopped) return state;
    const lines = await liveCase(context, pair);
    // A case cut short by a ceiling is not a result.
    if (context.guard.stopped()) return { ...state, stopped: context.guard.stopped() };
    save(lines);
    return { ...state, written: state.written + lines.length };
  }, Promise.resolve({ written: 0, stopped: null }));
};
