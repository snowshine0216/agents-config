// Static AST checker, mutation runner, gate, Makefile, and adapter builder for the Python orders pilot.
import { createHash } from 'node:crypto';
import { DEFAULT_LAYOUT, SUBMIT_VARIANTS } from './python-orders-app.mjs';
import { render } from './python-orders-render.mjs';

export const sha256 = (text) => createHash('sha256').update(text).digest('hex');

export const checkPy = (layout) => render('check.py', { submitPath: layout.submitPath });
export const mutatePy = (layout) => render('mutate.py', { submitPath: layout.submitPath, decodePath: layout.decodePath });
export const gatePy = () => render('gate.py');

export const renderMakefile = (layout) => {
  const targets = [...Object.values(layout.commands), 'check-fast', 'verify', 'gate'];
  return [
    `.PHONY: ${targets.join(' ')}\n`,
    ...Object.entries(layout.commands).map(([cls, target]) => `${target}:\n\tpython3 scripts/run_check.py ${cls}\n`),
    'check-fast:\n\tpython3 scripts/run_check.py unit\n',
    'verify:\n\tpython3 scripts/run_check.py all\n',
    'gate:\n\tpython3 scripts/gate.py\n',
  ].join('\n');
};

const EVENTS = ['accepted', 'lost_ack', 'retry', 'late_ack'];

const decodeCapability = (layout) => ({
  id: 'decode', paths: [layout.decodePath], boundaries: ['untrusted-input', 'typed'], behaviors: [
    { id: 'decode.preserves-key', class: 'property', assertions: ['orders.decode.property'] },
    { id: 'decode.rejects-malformed', class: 'fuzz', assertions: ['orders.decode.fuzz'] },
    { id: 'decode.max-key-guard', class: 'integration', assertions: ['orders.decode.rejects-overlong-key'], safeguard: true },
  ],
});

const submitBehaviors = () => [
  { id: 'submit.dedup-retry', class: 'integration', assertions: ['orders.submit.dedup-on-lost-ack'], safeguard: true },
  { id: 'submit.distinct-keys', class: 'integration', assertions: ['orders.submit.distinct-keys-persist'] },
  { id: 'submit.property-keys', class: 'property', assertions: ['orders.submit.property'] },
  { id: 'submit.replay-deterministic', class: 'replay', assertions: ['orders.submit.replay'] },
  { id: 'submit.retry-limit', class: 'unit', assertions: ['orders.submit.retry-limit-recoverable'] },
];

const submitModel = (layout, reviewedSubmit) => ({
  id: 'submit-retry-model', invariant: 'stored keys equal distinct accepted keys',
  symbols: ['submit_order'], events: EVENTS, files: [layout.submitPath],
  reviewed: { revision: 'pilot-review', events: EVENTS, files: { [layout.submitPath]: sha256(reviewedSubmit) } },
});

const submitCapability = (layout, reviewedSubmit) => ({
  id: 'submit', paths: [layout.submitPath, layout.retryPolicyPath],
  boundaries: ['variable-input', 'concurrency', 'external-integration', 'critical-invariant'],
  behaviors: submitBehaviors(), model: submitModel(layout, reviewedSubmit),
});

const commandsFor = (layout, withPropertyFuzz) => (withPropertyFuzz
  ? { ...layout.commands }
  : Object.fromEntries(Object.entries(layout.commands).filter(([k]) => k !== 'property' && k !== 'fuzz')));

export const adapterForPythonOrders = (layout = DEFAULT_LAYOUT, { withPropertyFuzz = true, reviewedSubmit = SUBMIT_VARIANTS.ok } = {}) => ({
  schema: 'trust-loop/adapter-v1',
  capabilities: [decodeCapability(layout), submitCapability(layout, reviewedSubmit)],
  edges: [{ from: 'decode', to: 'submit' }],
  cases: {
    'decode.valid': { class: 'integration', assertions: ['orders.decode.valid-contract'] },
    'decode.invalid': { class: 'integration', assertions: ['orders.decode.rejects-overlong-key', 'orders.decode.rejects-invalid-json'] },
  },
  commands: commandsFor(layout, withPropertyFuzz),
  exempt: ['tests/**', 'tools/**', 'scripts/**', 'pyproject.toml', 'Makefile', 'verification/**', 'AGENTS.md', 'CLAUDE.md', '.agents/**', '.claude/**'],
  ledger: 'verification/corrections.md',
});
