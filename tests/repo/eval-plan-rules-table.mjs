// Table of check-plan rules: [name, edit that breaks only this rule, problem path, edit that stays valid].
const keep = () => {};
const set = (path, value) => (plan) => {
  const keys = path.split('.');
  const parent = keys.slice(0, -1).reduce((node, key) => node[key], plan);
  parent[keys.at(-1)] = value;
};
const drop = (path) => (plan) => {
  const keys = path.split('.');
  delete keys.slice(0, -1).reduce((node, key) => node[key], plan)[keys.at(-1)];
};
const all = (...edits) => (plan) => edits.forEach((edit) => edit(plan));
const M = 'failureModes.0';
const J = 'failureModes.1';
const R = `${J}.rubric`;
const without = (path, test) => (plan) => {
  const keys = path.split('.');
  const parent = keys.slice(0, -1).reduce((node, key) => node[key], plan);
  parent[keys.at(-1)] = parent[keys.at(-1)].filter((x) => !test(x));
};
const history = (value) => all(set('cases.0.type', 'n-1-replay'), set('cases.0.history', value));
const simulated = (value) => all(set('cases.0.type', 'simulated-user'), set('cases.0.maxTurns', value));
const human = all(set(`${J}.evaluator`, { type: 'human', check: 'Read the note' }));
const copy = (list) => (plan) => { plan[list] = [...plan[list], structuredClone(plan[list][0])]; };

const required = ['capability.name', 'capability.description', 'capability.entry', 'decision', 'rigor.reason',
  `${M}.name`, `${M}.evidence`, `${M}.evaluator.check`, `${R}.definition`, `${R}.pass`, `${R}.fail`,
  'coverage.domain.note', 'cases.0.source', 'controls.0.output'];
const enums = [['coverage.cost.status', 'partly', 'not-applicable'], ['rigor.level', 'extreme', 'high'],
  [`${M}.category`, 'style', 'other'], [`${M}.origin`, 'guessed', 'suspected'], [`${M}.evaluator.type`, 'vibes', 'code'],
  ['cases.0.type', 'chat', 'single-turn'], ['cases.0.source', 'web', 'synthetic']];

export const RULES = [
  ...required.map((path) => [`missing ${path}`, drop(path), path, keep]),
  ...enums.map(([path, bad, good]) => [`bad ${path}`, set(path, bad), path, set(path, good)]),
  ['bad case level', (p) => { p.cases = [...p.cases, { ...p.cases[0], id: 'extra', level: 'unit' }]; }, 'cases.2.level',
    (p) => { p.cases = [...p.cases, { ...p.cases[0], id: 'extra', level: 'outcome' }]; }],
  ['blank text', set('decision', '  '), 'decision', set('decision', 'x')],
  ['unknown top field', set('notes', 'x'), 'notes', keep],
  ['unknown nested field', set('capability.owner', 'x'), 'capability.owner', keep],
  ['unknown rubric field', set(`${R}.score`, 1), `${R}.score`, keep],
  ['capability id pattern', set('capability.id', 'SQL gen'), 'capability.id', set('capability.id', 'sql-2')],
  ['no exclusions', set('exclusions', []), 'exclusions', set('exclusions', ['a'])],
  ['coverage area missing', drop('coverage.latency'), 'coverage.latency', keep],
  ['coverage extra area', set('coverage.safety', { status: 'covered', note: 'x' }), 'coverage.safety', keep],
  ['tracing mode', set('tracing.mode', 'cloud'), 'tracing.mode', keep],
  ['platform mode without platform', set('tracing.mode', 'platform'), 'tracing.platform', all(set('tracing.mode', 'platform'), set('tracing.platform', 'phoenix'))],
  ['instrument not an array', drop('tracing.instrument'), 'tracing.instrument', set('tracing.instrument', ['src/a.mjs'])],
  ['short trace reading without shortfall', drop('errorAnalysis.shortfall'), 'errorAnalysis.shortfall', all(drop('errorAnalysis.shortfall'), set('errorAnalysis.tracesRead', 100))],
  ['negative tracesRead', set('errorAnalysis.tracesRead', -1), 'errorAnalysis.tracesRead', set('errorAnalysis.tracesRead', 0)],
  ['spend without currency', drop('ceilings.spend.currency'), 'ceilings.spend.currency', set('ceilings.spend.currency', 'CNY')],
  ['lowercase currency', set('ceilings.spend.currency', 'usd'), 'ceilings.spend.currency', keep],
  ['negative spend', set('ceilings.spend.amount', -1), 'ceilings.spend.amount', set('ceilings.spend.amount', 1.5)],
  ['calls missing', drop('ceilings.calls'), 'ceilings.calls', set('ceilings.calls', 5)],
  ['fractional retries', set('ceilings.retries', 1.5), 'ceilings.retries', set('ceilings.retries', 2)],
  ['zero timeout', set('ceilings.requestTimeoutMs', 0), 'ceilings.requestTimeoutMs', set('ceilings.requestTimeoutMs', 1)],
  ['zero trials', set('trials', 0), 'trials', set('trials', 3)],
  ['too many trials', set('trials', 1001), 'trials', set('trials', 1000)],
  ['no failure modes', all(set('failureModes', []), set('cases', []), set('controls', [])), '', keep],
  ['component missing', drop(`${J}.component`), `${J}.component`, keep],
  ['judge without reason', drop(`${J}.evaluator.reason`), `${J}.evaluator.reason`, human],
  ['judge without label counts', drop(`${J}.evaluator.humanLabels`), `${J}.evaluator.humanLabels`, set(`${J}.evaluator.humanLabels`, { pass: 0, fail: 0 })],
  ['negative label count', set(`${J}.evaluator.humanLabels.pass`, -1), `${J}.evaluator.humanLabels.pass`, keep],
  ['unassigned owner for a judge', set(`${R}.owner`, 'unassigned'), `${R}.owner`, set(`${R}.owner`, 'Ada')],
  ['judge without edge cases', set(`${R}.edgeCases`, []), `${R}.edgeCases`, set(`${M}.rubric.edgeCases`, [])],
  ['human without ignore list', all(human, set(`${R}.ignore`, [])), `${R}.ignore`, all(human, set(`${M}.rubric.ignore`, []))],
  ['code without a FAIL example', without(`${M}.rubric.examples`, (e) => e.label === 'FAIL'), `${M}.rubric.examples`, keep],
  ['judge with one PASS example', without(`${R}.examples`, (e) => e.label === 'PASS' && !e.borderline), `${R}.examples`, keep],
  ['judge without a borderline FAIL', set(`${R}.examples.3.borderline`, false), `${R}.examples`, keep],
  ['example borderline not boolean', set(`${M}.rubric.examples.0.borderline`, 'no'), `${M}.rubric.examples.0.borderline`, keep],
  ['no cases for the plan', set('cases', []), '', keep],
  ['duplicate case id', copy('cases'), 'cases.2.id', keep],
  ['duplicate failure mode id', copy('failureModes'), 'failureModes.2.id', keep],
  ['duplicate control id', copy('controls'), 'controls.4.id', keep],
  ['case repeats a failure mode', set('cases.1.failureModes', ['wrong-join', 'wrong-join']), 'cases.1.failureModes', keep],
  ['case with no failure mode', set('cases.1.failureModes', []), '', keep],
  ['case names an unknown failure mode', set('cases.1.failureModes', ['wrong-join', 'ghost']), 'cases.1.failureModes', keep],
  ['component case without component', drop('cases.1.component'), '', keep],
  ['replay case without history', history(undefined), 'cases.0.history', history([{ role: 'user', content: 'hi' }])],
  ['history turn without content', history([{ role: 'user' }]), 'cases.0.history.0.content', history([])],
  ['simulated case without maxTurns', simulated(undefined), 'cases.0.maxTurns', simulated(1)],
  ['case input not an object', set('cases.0.input', 'q'), 'cases.0.input', set('cases.0.input', {})],
  ['case expected not an object', set('cases.0.expected', [1]), 'cases.0.expected', drop('cases.0.expected')],
  ['control for unknown failure mode', set('controls.0.failureMode', 'ghost'), '', keep],
  ['control on unknown case', set('controls.0.case', 'ghost'), '', keep],
  ['control on a case without that failure mode', set('controls.2.case', 'revenue-sql-step'), '', keep],
  ['control expect', set('controls.0.expect', 'MAYBE'), '', keep],
  ['no outcome case', all(set('cases.0.level', 'component'), set('cases.0.component', 'write-sql')), 'failureModes.', keep],
  ['no component case', set('cases.1.component', 'other-step'), 'failureModes.0.component', keep],
  ['no FAIL control', without('controls', (c) => c.id === 'join-on-order-id'), 'failureModes.0', keep],
  ['no PASS control', without('controls', (c) => c.id === 'note-states-grouping'), 'failureModes.1', keep],
  ['controls on different cases', set('controls.1.case', 'revenue-sql-step'), 'failureModes.0', all(set('controls.1.case', 'revenue-sql-step'), set('controls.0.case', 'revenue-sql-step'))],
];
