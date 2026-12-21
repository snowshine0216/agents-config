// Policy wiring checks for doctor: callers are tracked per policy source so one source cannot vouch for another.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { validatePlanPolicy } from './routing.mjs';
import { validateAdapter } from './adapter.mjs';
import { findPolicyCallers } from './policy-callers.mjs';
import { isRegularFile, issue, safeLstat } from './doctor-util.mjs';

const ADAPTER_REF = /(?:trust-loop\.mjs|\.trust-loop\/adapter\.json)/;

const validateJsonFile = (filePath, validator, remedy) => {
  try {
    const valid = validator(JSON.parse(readFileSync(filePath, 'utf8')));
    return valid.ok ? [] : [issue('invalid-policy', filePath, valid.problems.join('; '), remedy)];
  } catch (e) {
    return [issue('invalid-policy', filePath, `Unparseable policy JSON: ${e.message}`, remedy)];
  }
};

const stripComments = (text, isJs) => (isJs
  ? text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '')
  : text.split(/\r?\n/).map((line) => line.replace(/(^|\s)#.*$/, '')).join('\n'));

const listDir = (repoDir, rel, match) => {
  const dir = join(repoDir, rel);
  return existsSync(dir) && !safeLstat(dir)?.isSymbolicLink() ? readdirSync(dir).filter(match).map((n) => `${rel}/${n}`) : [];
};

const listAdapterCandidates = (repoDir) => {
  const scripts = ['gate', 'complete', 'verify', 'publication'].flatMap((n) => ['.mjs', '.ts', '.py'].map((ext) => `scripts/${n}${ext}`));
  return ['Makefile', 'package.json', ...listDir(repoDir, '.githooks', () => true), ...listDir(repoDir, '.github/workflows', (n) => /\.ya?ml$/.test(n)), ...scripts];
};

const referencesAdapter = (rel, fullPath) => {
  if (!isRegularFile(fullPath)) return false;
  const text = readFileSync(fullPath, 'utf8');
  if (rel === 'package.json') {
    try { return Object.values(JSON.parse(text).scripts ?? {}).some((v) => typeof v === 'string' && ADAPTER_REF.test(v)); } catch { return false; }
  }
  return ADAPTER_REF.test(stripComments(text, /\.(?:mjs|ts)$/.test(rel)));
};

const findAdapterCallers = (repoDir) => listAdapterCandidates(repoDir).filter((rel) => referencesAdapter(rel, join(repoDir, rel)));

const RUNNER = 'scripts/trust-loop/run-policy-checks.mjs';
const merge = (...lists) => [...new Set(lists.flat())];

// Callers keyed by policy source; the generic policy runner serves only the legacy sources.
const callersBySource = (repoDir, { adapter, policy, gate }) => {
  const viaRunner = findPolicyCallers(repoDir, join(repoDir, RUNNER));
  return {
    adapter: adapter ? findAdapterCallers(repoDir) : [],
    gate: gate ? merge(findPolicyCallers(repoDir, gate), viaRunner) : [],
    policy: policy ? merge(findPolicyCallers(repoDir, policy), viaRunner) : [],
  };
};

const existing = (repoDir, rel) => (existsSync(join(repoDir, rel)) ? join(repoDir, rel) : null);

export const checkPolicyWiring = (repoDir) => {
  const adapter = existing(repoDir, '.trust-loop/adapter.json');
  const policy = existing(repoDir, 'verification/policy.json');
  const gate = existing(repoDir, 'scripts/gate-policy.mjs');
  const issues = [
    ...(adapter ? validateJsonFile(adapter, validateAdapter, 'Fix .trust-loop/adapter.json to satisfy trust-loop/adapter-v1') : []),
    ...(policy ? validateJsonFile(policy, validatePlanPolicy, 'Declare valid decisions for all 7 stages in verification/policy.json') : []),
  ];
  const sourceKey = adapter ? 'adapter' : (gate ? 'gate' : (policy ? 'policy' : null));
  const source = { adapter: '.trust-loop/adapter.json', gate: 'scripts/gate-policy.mjs', policy: 'verification/policy.json' }[sourceKey] ?? null;
  const bySource = callersBySource(repoDir, { adapter, policy, gate });
  const callers = sourceKey ? bySource[sourceKey] : [];
  if (source && !callers.length) issues.push(issue('unwired-policy', join(repoDir, source), `Policy file ${source} is not referenced by any gate, verify script, hook or CI workflow`, `Import or invoke ${source} from your native gate/verify runner so policy checks actually execute`));
  return { issues, detected: Boolean(source), enforced: false, staticallyWired: callers.length > 0, callers, callersBySource: bySource, source, runtimeExecution: 'UNPROVEN' };
};
