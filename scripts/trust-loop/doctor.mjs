// Configuration & repository trust-loop doctor (G03, G2, 1B).
// Reports exact failing resources and concrete remedies; never silently weakens or deletes a rule.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { inspectAllClients } from './clients.mjs';
import { checkFeatureRecipes, checkPolicyWiring, checkRecords, checkRepoCommandsAndHooks, checkRepoPointers, issue } from './doctor-repo.mjs';

const checkClient = (c, strictAutoRouting) => {
  const issues = [];
  if (c.sourceMode === 'stale-generated') issues.push(issue('stale-generated-entry', c.entryPath, 'Generated entry no longer matches ~/.agents/AGENTS.md', 'Run node ~/.agents/scripts/trust-loop/entry-links.mjs --apply to refresh it'));
  if (c.sourceMode === 'edited-generated') issues.push(issue('stale-generated-entry', c.entryPath, 'Generated entry body was edited by hand; its header no longer vouches for it', 'Move local text to client-notes.md, then regenerate with entry-links.mjs'));
  if (c.conflicts) issues.push(issue('conflicting-instructions', c.entryPath, 'Contract pointer is contradicted', 'Resolve conflicting instructions explicitly'));
  for (const ref of c.brokenRefs) issues.push(issue('broken-pointer', c.entryPath, `References missing ${ref}`, `Remove or update the broken reference to ${ref} in ${c.entryPath}`));
  if (c.binaryAvailable && !c.entryExists) issues.push(issue('missing-client-entry', c.entryPath, `${c.id} CLI is installed but ${c.entryPath} is missing`, `Run node ~/.agents/scripts/trust-loop/entry-links.mjs --apply to link ${c.entryPath} to ~/.agents/AGENTS.md`));
  else if (c.entryExists && !c.pointsToContract) issues.push(issue('missing-contract-pointer', c.entryPath, `${c.entryPath} does not load the shared ~/.agents/AGENTS.md`, 'Run node ~/.agents/scripts/trust-loop/entry-links.mjs --apply (link, import or generated entry) while preserving client-specific settings'));
  else if (strictAutoRouting && c.binaryAvailable && !c.hasAutoRouting) issues.push(issue('missing-auto-routing', c.entryPath, `${c.entryPath} lacks automatic intake routing block`, 'Run node ~/.agents/scripts/trust-loop/install.mjs --apply'));
  return issues;
};

const checkGlobal = (homeDir, which, strictAutoRouting = false, codexHome = null) => {
  const issues = [];
  const contract = join(homeDir, '.agents/OPERATING-CONTRACT.md');
  if (!existsSync(contract) && !existsSync(join(homeDir, '.agents/AGENTS.md'))) {
    issues.push(issue('missing-contract', contract, 'Shared OPERATING-CONTRACT.md is missing', 'Install or restore ~/.agents/OPERATING-CONTRACT.md'));
  }
  const clients = inspectAllClients({ homeDir, codexHome, which });
  const override = join(codexHome ? resolve(codexHome) : join(homeDir, '.codex'), 'AGENTS.override.md');
  if (existsSync(override) && readFileSync(override, 'utf8').trim()) {
    issues.push(issue('shadowed-entry', override, 'A nonempty global Codex override replaces the shared entry', 'Review the override by hand; the installer leaves it untouched'));
  }
  for (const c of clients) issues.push(...checkClient(c, strictAutoRouting));
  return { issues, clients };
};

export const diagnose = ({ homeDir, codexHome = null, repoDir = null, which, strictAutoRouting = false } = {}) => {
  const g = homeDir ? checkGlobal(homeDir, which, strictAutoRouting, codexHome) : { issues: [], clients: [] };
  const policy = repoDir ? checkPolicyWiring(repoDir) : { issues: [], detected: false, enforced: false, callers: [], source: null, runtimeExecution: 'UNPROVEN' };
  const repoIssues = repoDir ? [
    ...checkRepoPointers(repoDir),
    ...checkRecords(repoDir),
    ...checkRepoCommandsAndHooks(repoDir),
    ...checkFeatureRecipes(repoDir),
    ...policy.issues,
  ] : [];
  const issues = [...g.issues, ...repoIssues];
  return { ok: issues.length === 0, issues, clients: g.clients, policyWiring: { detected: policy.detected, enforced: policy.enforced, staticallyWired: policy.staticallyWired ?? false, callers: policy.callers, callersBySource: policy.callersBySource, source: policy.source, runtimeExecution: policy.runtimeExecution } };
};

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const arg = (flag) => { const i = process.argv.indexOf(flag); return i > 0 ? process.argv[i + 1] : null; };
  const homeArg = arg('--home');
  const homeDir = homeArg ? resolve(homeArg) : process.env.HOME;
  const codexHomeArg = arg('--codex-home');
  const codexHome = codexHomeArg ? resolve(codexHomeArg) : (homeArg ? null : (process.env.CODEX_HOME ?? null));
  const repoDir = arg('--repo') ? resolve(arg('--repo')) : null;
  const strictAutoRouting = process.argv.includes('--strict-routing');
  const res = diagnose({ homeDir, codexHome, repoDir, strictAutoRouting });
  for (const i of res.issues) console.log(`[${i.code}] ${i.resource}: ${i.problem} -> ${i.remedy}`);
  console.log(`doctor: ${res.ok ? 'PASS' : 'FAIL'} (${res.issues.length} issue(s))`);
  process.exit(res.ok ? 0 : 1);
}
