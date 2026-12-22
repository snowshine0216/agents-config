// Field rules for plan.json, as listed in references/contracts.md.
import * as s from './shape.mjs';

const optional = () => false;
const texts = s.array(s.text);
const coverageArea = s.object({ status: s.oneOf('covered', 'not-applicable'), note: s.text });
const tracing = s.object({
  mode: s.oneOf('local', 'platform'),
  platform: [s.oneOf('phoenix', 'langfuse', 'opentelemetry', 'other'), (t) => t.mode === 'platform'],
  instrument: texts,
  // The only fields of inputs and outputs that are recorded. Required, and may be empty.
  record: texts,
});
const ceilings = s.object({
  spend: s.object({ amount: s.amount, currency: s.currency }),
  calls: s.integer(0), retries: s.integer(0), requestTimeoutMs: s.integer(1),
});
const example = s.object({ label: s.oneOf('PASS', 'FAIL'), borderline: s.bool, output: s.text, why: s.text });
const rubric = s.object({ owner: s.text, definition: s.text, pass: s.text, fail: s.text,
  edgeCases: texts, ignore: texts, examples: s.array(example) });
const isJudge = (e) => e.type === 'judge';
const evaluator = s.object({
  type: s.oneOf('code', 'human', 'judge'), check: s.text, reason: [s.text, isJudge],
  humanLabels: [s.object({ pass: s.integer(0), fail: s.integer(0) }), isJudge],
});
const failureMode = s.object({
  id: s.id, name: s.text,
  category: s.oneOf('judgment', 'groundedness', 'execution', 'completion', 'propagation', 'other'),
  component: s.nullable(s.text), origin: s.oneOf('observed', 'owner-stated', 'suspected'), evidence: s.text, evaluator, rubric,
});
const turn = s.object({ role: s.text, content: s.text });
const testCase = s.object({
  id: s.id, failureModes: s.array(s.id, { min: 1, unique: true }),
  level: s.oneOf('outcome', 'component'), component: [s.text, (c) => c.level === 'component'],
  type: s.oneOf('single-turn', 'n-1-replay', 'simulated-user'), source: s.oneOf('real', 'owner', 'synthetic'),
  input: s.freeObject, expected: [s.freeObject, optional],
  history: [s.array(turn), (c) => c.type === 'n-1-replay'],
  maxTurns: [s.integer(1), (c) => c.type === 'simulated-user'],
});
const control = s.object({ id: s.id, failureMode: s.id, case: s.id, expect: s.oneOf('PASS', 'FAIL'), output: s.freeObject });

export const planSpec = s.object({
  schema: s.oneOf('eval-plan-v1'),
  capability: s.object({ id: s.id, name: s.text, description: s.text, entry: s.text }),
  decision: s.text,
  exclusions: s.array(s.text, { min: 1 }),
  coverage: s.object(Object.fromEntries(['domain', 'generation', 'instructions', 'cost', 'latency'].map((k) => [k, coverageArea]))),
  rigor: s.object({ level: s.oneOf('low', 'medium', 'high'), reason: s.text }),
  tracing,
  errorAnalysis: s.object({ tracesRead: s.integer(0), shortfall: [s.text, (e) => !(e.tracesRead >= 100)] }),
  ceilings, trials: s.integer(1, 1000),
  failureModes: s.array(failureMode, { min: 1 }),
  cases: s.array(testCase, { min: 1 }),
  controls: s.array(control),
});
