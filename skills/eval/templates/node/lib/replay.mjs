// Grade the recorded traces. No adapter is loaded and no call is made.
import { gradeCase, sumCost, sumTokens } from './grade.mjs';
import { byTrace, rootOf, traceProblems, unfinished } from './traces.mjs';

const versionsOf = (root) => Object.fromEntries(['code', 'prompt', 'model', 'settings']
  .map((key) => [key, String(root?.versions?.[key] || 'unknown')]));

const usageOf = (events, currency) => {
  const usages = events.filter((e) => e.event === 'end' && e.usage).map((e) => e.usage);
  const latency = usages.map((u) => u.latencyMs);
  return { ...sumTokens(usages), cost: usages.length ? sumCost(usages.map((u) => u.cost), currency) : null,
    latencyMs: latency.length && latency.every(Number.isFinite) ? latency.reduce((a, b) => a + b, 0) : null };
};

const recorded = (traces, testCase, trial) => traces.filter((events) => {
  const root = rootOf(events);
  return root?.case === testCase.id && root.trial === trial;
});

const noCalls = async () => { throw new Error('replay makes no calls'); };

const prepare = (suite, traces, { testCase, trial }) => {
  const found = recorded(traces, testCase, trial);
  const events = found.length === 1 ? found[0] : [];
  const root = rootOf(events);
  const problem = found.length === 1 ? traceProblems(events)[0] : `${found.length} recordings for this case and trial`;
  const end = events.find((e) => e.event === 'end' && e.span === root?.span);
  return { testCase, trial, events, output: end?.output ?? null, trace: root?.trace ?? null, mode: 'replay', call: noCalls,
    failure: problem ? `recorded trace: ${problem}` : unfinished(events), versions: versionsOf(root),
    usage: usageOf(events, suite.plan.ceilings.spend.currency) };
};

export const replay = (suite, wanted, save) => {
  const traces = [...byTrace(suite.recordings).values()];
  return wanted.reduce(async (done, pair) => {
    const state = await done;
    const lines = await gradeCase(suite, prepare(suite, traces, pair));
    save(lines);
    return { ...state, written: state.written + lines.length };
  }, Promise.resolve({ written: 0, stopped: null }));
};
