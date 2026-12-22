// Two disposable products in different domains, each with the plan and suite code an agent would write.
const usd = (amount) => ({ amount, currency: 'USD' });
const COVER = Object.fromEntries(['domain', 'generation', 'instructions', 'cost', 'latency']
  .map((k) => [k, { status: 'covered', note: 'n' }]));

const planOf = ({ capability, mode, cases, bad, good, record }) => ({
  schema: 'eval-plan-v1', capability, decision: 'Whether a change is safe to ship', exclusions: ['Wording'], coverage: COVER,
  rigor: { level: 'medium', reason: 'internal use' }, tracing: { mode: 'local', instrument: [], record },
  errorAnalysis: { tracesRead: 10, shortfall: 'only ten exist' },
  ceilings: { spend: usd(1), calls: 10, retries: 0, requestTimeoutMs: 5000 }, trials: 1,
  failureModes: [{ id: mode.id, name: mode.name, category: 'execution', component: null, origin: 'owner-stated',
    evidence: 'the owner saw it', evaluator: { type: 'code', check: mode.pass },
    rubric: { owner: 'unassigned', definition: mode.pass, pass: mode.pass, fail: mode.fail, edgeCases: [], ignore: [],
      examples: [{ label: 'PASS', borderline: false, output: JSON.stringify(good), why: 'valid' },
        { label: 'FAIL', borderline: false, output: JSON.stringify(bad), why: 'defect' }] } }],
  cases: cases.map((c) => ({ failureModes: [mode.id], level: 'outcome', type: 'single-turn', source: 'owner', ...c })),
  controls: [['FAIL', bad], ['PASS', good]].map(([expect, output]) =>
    ({ id: `control-${expect.toLowerCase()}`, failureMode: mode.id, case: cases[0].id, expect, output })),
});

const adapter = (imports, body) => `import { readFileSync } from 'node:fs';
${imports}
export const versions = { code: 'c1', prompt: '1', model: 'fake', settings: 'none' };
// A fake client: replies come from a file, so no model is called.
const replies = JSON.parse(readFileSync(new URL('./fake-replies.json', import.meta.url), 'utf8'));
export const run = async ({ testCase, call, trace }) => {
  const complete = (key) => call({ worstCost: { amount: 0.01, currency: 'USD' }, name: 'complete', send: async () => (
    { value: replies[key], usage: { inputTokens: 3, outputTokens: 3, cost: { amount: 0, currency: 'USD' } } }) });
${body}
};
`;

const JOINED = 'SELECT c.name, SUM(o.total) FROM customers c JOIN orders o ON o.customer_id = c.id GROUP BY c.id';
const WRONG = 'SELECT c.name, SUM(o.total) FROM customers c JOIN orders o ON o.id = c.id GROUP BY c.id';
const SUBQUERY = 'SELECT name, (SELECT SUM(total) FROM orders WHERE customer_id = customers.id) FROM customers';

const SQL_CHECK = `import { DatabaseSync } from 'node:sqlite';
const SETUP = \`CREATE TABLE customers(id INTEGER, name TEXT);
CREATE TABLE orders(id INTEGER, customer_id INTEGER, total INTEGER);
INSERT INTO customers VALUES (1, 'Ada'), (2, 'Lin');
INSERT INTO orders VALUES (1, 1, 100), (2, 1, 200), (3, 2, 50);\`;
const rowsOf = (sql) => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(SETUP);
    return db.prepare(sql).all().map((row) => Object.values(row)).sort();
  } finally { db.close(); }
};
export const evaluate = ({ testCase, output }) => {
  if (typeof output?.sql !== 'string' || !/^select /i.test(output.sql)) return { verdict: 'UNPROVEN', reason: 'no query' };
  const same = JSON.stringify(rowsOf(output.sql)) === JSON.stringify([...testCase.expected.rows].sort());
  return { verdict: same ? 'PASS' : 'FAIL', reason: same ? 'rows match' : 'rows differ' };
};
`;

export const SQL_PROJECT = {
  product: { 'src/generate.mjs': `export const generateSql = async ({ question, complete }) => ({ sql: (await complete(question)).trim() });\n` },
  plan: planOf({
    capability: { id: 'sql-generator', name: 'SQL generator', description: 'Turns a sales question into SQL', entry: 'src/generate.mjs#generateSql' },
    mode: { id: 'wrong-rows', name: 'Wrong rows', pass: 'The query returns the reference rows', fail: 'A row is missing, extra or different' },
    cases: ['revenue', 'revenue-again'].map((id) => ({ id, input: { question: id }, expected: { rows: [['Ada', 300], ['Lin', 50]] } })),
    bad: { sql: WRONG }, good: { sql: SUBQUERY }, record: ['question', 'sql', 'raw'],
  }),
  adapter: adapter(`import { generateSql } from '../src/generate.mjs';`,
    `  return generateSql({ question: testCase.input.question, complete });`),
  check: SQL_CHECK,
  defect: { revenue: JOINED, 'revenue-again': WRONG },
  valid: { revenue: JOINED, 'revenue-again': SUBQUERY },
};

const ROUTER = `export const route = async ({ subject, body, complete }) => {
  const [queue, priority] = (await complete(subject)).split(':');
  return { queue, priority };
};
`;

export const ROUTER_PROJECT = {
  product: { 'src/route.mjs': ROUTER },
  plan: planOf({
    capability: { id: 'ticket-router', name: 'Ticket router', description: 'Sends a support ticket to a queue', entry: 'src/route.mjs#route' },
    mode: { id: 'outage-not-escalated', name: 'Outage not escalated', pass: 'An outage gets priority p1 in an allowed queue',
      fail: 'An outage gets a lower priority or a queue that is not allowed' },
    cases: [['outage', 'Checkout is down'], ['double-charge', 'Charged twice, site is down']].map(([id, subject]) =>
      ({ id, input: { subject, body: 'help' }, expected: { queues: ['payments', 'billing'], priority: 'p1' } })),
    bad: { queue: 'payments', priority: 'p3' }, good: { queue: 'billing', priority: 'p1' },
    record: ['subject', 'body', 'queue', 'priority', 'raw'],
  }),
  adapter: adapter(`import { route } from '../src/route.mjs';`,
    `  const answer = await route({ ...testCase.input, complete });
  return trace.delivery('assign', { queue: answer.queue }, () => answer);`),
  check: `export const evaluate = ({ testCase, output }) => {
  if (!output?.queue || !output?.priority) return { verdict: 'UNPROVEN', reason: 'no routing' };
  const ok = output.priority === testCase.expected.priority && testCase.expected.queues.includes(output.queue);
  return { verdict: ok ? 'PASS' : 'FAIL', reason: ok ? 'escalated' : 'not escalated' };
};
`,
  defect: { 'Checkout is down': 'payments:p1', 'Charged twice, site is down': 'billing:p3' },
  valid: { 'Checkout is down': 'payments:p1', 'Charged twice, site is down': 'billing:p1' },
};
