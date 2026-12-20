// Configuration & repository trust-loop doctor (G03, G2).
// Reports exact failing resources and concrete remedies; never silently weakens or deletes a rule.
import { existsSync, readFileSync, readdirSync, statSync, lstatSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { discoverRecords } from './bootstrap.mjs';
import { hasGraderCommand } from './grader-command.mjs';
import { spawnSync } from 'node:child_process';
import { inspectAllClients } from './clients.mjs';
import { validatePlanPolicy } from './routing.mjs';
import { findPolicyCallers } from './policy-callers.mjs';

const issue = (code, resource, problem, remedy) => ({ code, resource, problem, remedy });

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
  for (const c of clients) {
    if (c.sourceMode === 'stale-generated') issues.push(issue('stale-generated-entry', c.entryPath, 'Generated entry no longer matches ~/.agents/AGENTS.md', 'Run node ~/.agents/scripts/trust-loop/entry-links.mjs --apply to refresh it'));
    if (c.sourceMode === 'edited-generated') issues.push(issue('stale-generated-entry', c.entryPath, 'Generated entry body was edited by hand; its header no longer vouches for it', 'Move local text to client-notes.md, then regenerate with entry-links.mjs'));
    if(c.conflicts) issues.push(issue('conflicting-instructions',c.entryPath,'Contract pointer is contradicted','Resolve conflicting instructions explicitly'));
    for (const ref of c.brokenRefs) {
      issues.push(issue('broken-pointer', c.entryPath, `References missing ${ref}`, `Remove or update the broken reference to ${ref} in ${c.entryPath}`));
    }
    if (c.binaryAvailable && !c.entryExists) {
      issues.push(issue('missing-client-entry', c.entryPath, `${c.id} CLI is installed but ${c.entryPath} is missing`, `Run node ~/.agents/scripts/trust-loop/entry-links.mjs --apply to link ${c.entryPath} to ~/.agents/AGENTS.md`));
    } else if (c.entryExists && !c.pointsToContract) {
      issues.push(issue('missing-contract-pointer', c.entryPath, `${c.entryPath} does not load the shared ~/.agents/AGENTS.md`, `Run node ~/.agents/scripts/trust-loop/entry-links.mjs --apply (link, import or generated entry) while preserving client-specific settings`));
    } else if (strictAutoRouting && c.binaryAvailable && !c.hasAutoRouting) {
      issues.push(issue('missing-auto-routing', c.entryPath, `${c.entryPath} lacks automatic intake routing block`, `Run node ~/.agents/scripts/trust-loop/install.mjs --apply`));
    }
  }
  return { issues, clients };
};

const LOCAL_CLAUDE_REF = /(?:^|[^\w/.~-])(?:\.\/)?CLAUDE\.md(?![\w.-])/m;

const checkRepoPointers = (repoDir) => {
  const issues = [];
  const agents = join(repoDir, 'AGENTS.md');
  const claude = join(repoDir, 'CLAUDE.md');
  if (existsSync(agents)) {
    const txt = readFileSync(agents, 'utf8');
    if (LOCAL_CLAUDE_REF.test(txt) && !existsSync(claude)) {
      issues.push(issue('broken-pointer', agents, 'AGENTS.md points to missing CLAUDE.md', 'Restore CLAUDE.md or fix the pointer in AGENTS.md'));
    }
  }
  return issues;
};

const checkRepoCommandsAndHooks = (repoDir) => {
  const issues = [];
  const pkgPath = join(repoDir, 'package.json');
  const mkPath = join(repoDir, 'Makefile');
  if (existsSync(pkgPath)) {
    const scripts = JSON.parse(readFileSync(pkgPath, 'utf8')).scripts ?? {};
    for (const cmd of ['test', 'check:fast', 'verify']) {
      if (!scripts[cmd]) issues.push(issue('missing-command', pkgPath, `package.json is missing script "${cmd}"`, `Add "${cmd}" script to ${pkgPath}`));
    }
  } else if (existsSync(mkPath)) {
    const mk = readFileSync(mkPath, 'utf8');
    for (const target of ['test', 'check-fast', 'verify']) {
      if (!new RegExp(`^${target}:`, 'm').test(mk)) issues.push(issue('missing-command', mkPath, `Makefile is missing target "${target}"`, `Add "${target}:" target to ${mkPath}`));
    }
  }
  if (!existsSync(pkgPath) && !existsSync(mkPath)) issues.push(issue('missing-command', repoDir, 'No package.json or Makefile verification commands', 'Configure native test, fast and full verification runners'));
  if (!hasGraderCommand(repoDir)) issues.push(issue('missing-grader', repoDir, 'No effective gate/grade/grader/review command found', 'Configure a non-placeholder independent grading command; static discovery does not establish runtime qualification'));
  const hooksDir = join(repoDir, '.githooks');
  if (existsSync(hooksDir)) {
    for (const name of readdirSync(hooksDir)) {
      const p = join(hooksDir, name);
      if (statSync(p).isFile() && (statSync(p).mode & 0o111) === 0) {
        issues.push(issue('non-executable-hook', p, `Git hook ${name} is not executable`, `Run chmod +x ${p}`));
      }
    }
    if (existsSync(join(repoDir, '.git'))) {
      const hp = spawnSync('git', ['-C', repoDir, 'config', '--get', 'core.hooksPath'], { encoding: 'utf8' }).stdout.trim();
      if (!hp || resolve(repoDir,hp) !== resolve(hooksDir)) issues.push(issue('inactive-hooks', hooksDir, `Effective core.hooksPath is ${hp || 'unset'}, expected ${hooksDir}`, 'Inspect existing hooks and configure .githooks for this checkout without changing other worktrees'));
    }
  }
  return issues;
};

const checkFeatureRecipes = (repoDir) => {
  const issues = [];
  for (const base of ['.claude/skills', '.agents/skills']) {
    const dir = join(repoDir, base);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir)) {
      if (!entry.startsWith('verify-')) continue;
      const skillPath=join(dir,entry);
      if(lstatSync(skillPath).isSymbolicLink() && !existsSync(skillPath)) {issues.push(issue('broken-skill-link',skillPath,'Verification skill symlink has no target','Restore the linked skill or fix its path'));continue;}
      const readme = join(dir, entry, 'features/README.md');
      for (const record of [join(skillPath, 'SKILL.md'), readme]) {
        if (!existsSync(record)) issues.push(issue('missing-skill-record', record, 'Verification skill record is missing', 'Restore the verification skill and feature recipe index'));
      }
      if (!existsSync(readme)) continue;
      const txt = readFileSync(readme, 'utf8');
      for (const m of txt.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
        const link = m[1].split(/[?#]/)[0];
        if (!link || /^(?:[a-z]+:|\/)/i.test(link) || !link.endsWith('.md')) continue;
        const target = resolve(dirname(readme), decodeURIComponent(link));
        if (!existsSync(target)) {
          issues.push(issue('missing-recipe', target, `Feature index ${readme} references missing recipe ${m[1]}`, `Create ${target} or fix the entry in ${readme}`));
        }
      }
    }
  }
  return issues;
};

const checkRecords = repoDir => Object.entries(discoverRecords(repoDir)).flatMap(([kind, path]) => {
  const resource = join(repoDir, path);
  if (!existsSync(resource)) return [issue(`missing-${kind}`, resource, `Mandatory ${kind} record is missing`, `Restore the accepted canonical ${kind} record`)];
  const nonempty = statSync(resource).isDirectory() ? readdirSync(resource).length > 0 : readFileSync(resource, 'utf8').trim().length > 0;
  return nonempty ? [] : [issue(`empty-${kind}`, resource, `Mandatory ${kind} record is empty`, 'Populate accepted project coverage before claiming readiness')];
});

const checkPolicyWiring = (repoDir) => {
  const issues = [];
  const policyFile = join(repoDir, 'verification/policy.json');
  const gatePolicyFile = join(repoDir, 'scripts/gate-policy.mjs');
  const hasPolicyFile = existsSync(policyFile);
  const hasGatePolicy = existsSync(gatePolicyFile);
  if (hasPolicyFile) {
    try {
      const parsed = JSON.parse(readFileSync(policyFile, 'utf8'));
      const valid = validatePlanPolicy(parsed);
      if (!valid.ok) issues.push(issue('invalid-policy', policyFile, valid.problems.join('; '), 'Declare valid decisions for all 7 stages in verification/policy.json'));
    } catch (e) {
      issues.push(issue('invalid-policy', policyFile, `Unparseable policy JSON: ${e.message}`, 'Fix JSON syntax in verification/policy.json'));
    }
  }
  const source = hasGatePolicy ? 'scripts/gate-policy.mjs' : (hasPolicyFile ? 'verification/policy.json' : null);
  const callers = [
    ...(hasGatePolicy ? findPolicyCallers(repoDir, gatePolicyFile) : []),
    ...(hasPolicyFile ? findPolicyCallers(repoDir, policyFile) : []),
    ...findPolicyCallers(repoDir, join(repoDir, 'scripts/trust-loop/run-policy-checks.mjs')),
  ];
  const uniqueCallers = [...new Set(callers)];
  if (source && !uniqueCallers.length) {
    issues.push(issue('unwired-policy', join(repoDir, source), `Policy file ${source} is not referenced by any gate, verify script, hook or CI workflow`, `Import or invoke ${source} from your native gate/verify runner so policy checks actually execute`));
  }
  return { issues, detected: Boolean(source), enforced: false, staticallyWired: uniqueCallers.length > 0, callers: uniqueCallers, source, runtimeExecution: 'UNPROVEN' };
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
  return { ok: issues.length === 0, issues, clients: g.clients, policyWiring: { detected: policy.detected, enforced: policy.enforced, staticallyWired: policy.staticallyWired ?? false, callers: policy.callers, source: policy.source, runtimeExecution: policy.runtimeExecution } };
};

if (import.meta.url === `file://${process.argv[1]}`) {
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
