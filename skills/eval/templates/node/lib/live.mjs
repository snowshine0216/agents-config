// Run the real capability through the adapter and the guard, recording what happens as it happens.
import { randomUUID } from 'node:crypto';
import { gradeCase, sumCost, sumTokens } from './grade.mjs';
import { createGuard } from './guard.mjs';

// One span for each attempt of one request. The raw reply is saved before anyone parses it.
const attemptSpans = (recorder, request) => {
  let last;
  return (work) => recorder.span({ kind: 'model', name: request.name ?? 'model', input: request.input, retryOf: last }, async (span) => {
    last = span.id;
    const reply = await work();
    span.set({ output: { raw: reply?.value }, usage: reply?.usage });
    return reply;
  });
};

// Records what each request of one case cost, and the first request that failed for good.
// Requests of the capability are spans of the case; requests made while grading are not.
const meter = (guard, recorder) => {
  let attempts = [];
  let failed = null;
  const record = (usage) => { attempts = [...attempts, usage]; };
  const through = async (request, around) => {
    try { return await guard.call(request, record, around); } catch (error) {
      // A request that rejects with nothing has still failed.
      failed = failed ?? error ?? new Error('rejected with nothing');
      throw error;
    }
  };
  const call = (request) => through(request, attemptSpans(recorder, request));
  return { call, grading: (request) => through(request), attempts: () => attempts, failed: () => failed };
};

const usageOf = (attempts, currency, latencyMs) => ({
  ...sumTokens(attempts),
  cost: attempts.length ? sumCost(attempts.map((u) => u.cost), currency) : { amount: 0, currency },
  latencyMs,
});

const statusOf = (error) => (error?.timedOut ? 'timeout' : 'error');

const attemptRun = async (adapter, testCase, call, trace) => {
  try {
    const output = await adapter.run({ testCase: structuredClone(testCase), call, trace });
    return { output: JSON.parse(JSON.stringify(output ?? null)), error: null };
  } catch (error) {
    return { output: null, error: error ?? new Error('threw nothing') };
  }
};

const versionsOf = (adapter) => Object.fromEntries(['code', 'prompt', 'model', 'settings']
  .map((key) => [key, String(adapter.versions?.[key] || 'unknown')]));

// The root span of one case. A failed request fails the case even when the adapter caught it.
const traced = (context, { testCase, trial }, spent, id) => {
  const { adapter, recorder } = context;
  const meta = { trace: id, case: testCase.id, trial, name: 'eval-case', input: testCase.input, versions: versionsOf(adapter) };
  return recorder.run(meta, async (root) => {
    const attempted = await attemptRun(adapter, testCase, spent.call, recorder);
    const error = spent.failed() ?? attempted.error;
    root.set({ output: attempted.output ?? undefined });
    if (error) root.fail(error);
    return { output: attempted.output, status: error ? statusOf(error) : 'ok', events: root.events };
  });
};

const liveCase = async (context, pair) => {
  const { suite, adapter, guard, recorder } = context;
  // Random, because labels and judge verdicts point at it and it must never repeat.
  const id = `t-${randomUUID()}`;
  const spent = meter(guard, recorder);
  const began = performance.now();
  const { output, status, events } = await traced(context, pair, spent, id);
  const latencyMs = Math.round(performance.now() - began);
  return gradeCase(suite, { ...pair, output, events: events(), trace: id, mode: 'live', call: spent.grading,
    versions: versionsOf(adapter), failure: status === 'ok' ? null : `the capability did not finish: ${status}`,
    usage: usageOf(spent.attempts(), suite.plan.ceilings.spend.currency, latencyMs) });
};

// Why the run must end early: a ceiling, or evidence that can no longer be recorded.
const stopReason = ({ guard, recorder }) => guard.stopped() ?? (recorder.stats().failures ? 'recording-failed' : null);

export const live = async (suite, wanted, save, { adapter, recorder }) => {
  const context = { suite, adapter, recorder, guard: createGuard(suite.plan.ceilings) };
  const outcome = await wanted.reduce(async (done, pair) => {
    const state = await done;
    if (state.stopped) return state;
    const lines = await liveCase(context, pair);
    // A case cut short by a ceiling is not a result.
    if (context.guard.stopped()) return { ...state, stopped: context.guard.stopped() };
    save(lines);
    return { written: state.written + lines.length, stopped: stopReason(context) };
  }, Promise.resolve({ written: 0, stopped: null }));
  return { ...outcome, recording: recorder.stats() };
};
