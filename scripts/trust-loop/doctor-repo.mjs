// Repository-level checks for trust-loop doctor (G03, G2, 1B).
// Pure helpers where possible; read-only filesystem and git config checks at the edge.
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve, sep } from 'node:path';
import { discoverRecords } from './bootstrap.mjs';
import { isAgentsPointerToClaude, isClaudeImport } from './bootstrap-helpers.mjs';
import { hasGraderCommand } from './grader-command.mjs';
import { validatePlanPolicy } from './routing.mjs';
import { validateAdapter } from './adapter.mjs';
import { findPolicyCallers } from './policy-callers.mjs';

const SKILL_PARENTS = ['.agents', '.agents/skills', '.claude', '.claude/skills'];
const ADAPTER_REF = /(?:trust-loop\.mjs|\.trust-loop\/adapter\.json)/;
const GEMINI_IMPORT = /^@(?:\.\/)?(AGENTS|CLAUDE)\.md$/;

export const issue = (code, resource, problem, remedy) => ({ code, resource, problem, remedy });
const safeLstat = (p) => { try { return lstatSync(p); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const safeRealpath = (p) => { try { return realpathSync(p); } catch { return null; } };
const isInsideRepo = (resolved, repoReal) => Boolean(resolved && repoReal && resolved.startsWith(`${repoReal}${sep}`));
const readIfPresent = (p) => (existsSync(p) && safeLstat(p)?.isFile() ? readFileSync(p, 'utf8') : null);
const isRegularFile = (p) => { const st = safeLstat(p); return Boolean(st && st.isFile() && !st.isSymbolicLink()); };

const checkGeminiImports = (geminiPath, txt, repoDir) => {
  const issues = [];
  for (const raw of txt.split(/\r?\n/)) {
    const match = GEMINI_IMPORT.exec(raw.trim());
    if (!match) continue;
    const target = `${match[1]}.md`;
    if (!existsSync(join(repoDir, target))) {
      issues.push(issue('broken-pointer', geminiPath, `GEMINI.md imports missing ${target}`, `Restore ${target} or fix the import in GEMINI.md`));
    }
  }
  return issues;
};

export const checkRepoPointers = (repoDir) => {
  const issues = [];
  const agents = join(repoDir, 'AGENTS.md');
  const claude = join(repoDir, 'CLAUDE.md');
  const gemini = join(repoDir, 'GEMINI.md');
  const agentsTxt = readIfPresent(agents);
  const claudeTxt = readIfPresent(claude);
  const geminiTxt = readIfPresent(gemini);
  const agentsPointsClaude = isAgentsPointerToClaude(agentsTxt);
  const claudeImportsAgents = isClaudeImport(claudeTxt);
  if (agentsPointsClaude && claudeImportsAgents) {
    issues.push(issue('reciprocal-pointer', agents, 'AGENTS.md and CLAUDE.md point to each other', 'Keep one canonical instruction file and remove the reciprocal reference'));
  }
  if (agentsPointsClaude && !existsSync(claude)) issues.push(issue('broken-pointer', agents, 'AGENTS.md points to missing CLAUDE.md', 'Restore CLAUDE.md or fix the pointer in AGENTS.md'));
  if (claudeImportsAgents && !existsSync(agents)) issues.push(issue('broken-pointer', claude, 'CLAUDE.md imports missing AGENTS.md', 'Restore AGENTS.md or fix the import in CLAUDE.md'));
  if (geminiTxt !== null) issues.push(...checkGeminiImports(gemini, geminiTxt, repoDir));
  return issues;
};

const checkPackageOrMakeCommands = (repoDir) => {
  const issues = [];
  const pkgPath = join(repoDir, 'package.json');
  const mkPath = join(repoDir, 'Makefile');
  if (existsSync(pkgPath)) {
    const scripts = JSON.parse(readFileSync(pkgPath, 'utf8')).scripts ?? {};
    for (const cmd of ['test', 'check:fast', 'verify']) {
      if (!scripts[cmd]) issues.push(issue('missing-command', pkgPath, `package.json is missing script "${cmd}"`, `Add "${cmd}" script to ${pkgPath}`));
    }
    return issues;
  }
  if (!existsSync(mkPath)) return [issue('missing-command', repoDir, 'No package.json or Makefile verification commands', 'Configure native test, fast and full verification runners')];
  const mk = readFileSync(mkPath, 'utf8');
  for (const target of ['test', 'check-fast', 'verify']) {
    if (!new RegExp(`^${target}:`, 'm').test(mk)) issues.push(issue('missing-command', mkPath, `Makefile is missing target "${target}"`, `Add "${target}:" target to ${mkPath}`));
  }
  return issues;
};

const checkHooks = (repoDir) => {
  const issues = [];
  const hooksDir = join(repoDir, '.githooks');
  if (!existsSync(hooksDir)) return issues;
  for (const name of readdirSync(hooksDir)) {
    const p = join(hooksDir, name);
    if (statSync(p).isFile() && (statSync(p).mode & 0o111) === 0) issues.push(issue('non-executable-hook', p, `Git hook ${name} is not executable`, `Run chmod +x ${p}`));
  }
  if (!existsSync(join(repoDir, '.git'))) return issues;
  const hp = spawnSync('git', ['-C', repoDir, 'config', '--get', 'core.hooksPath'], { encoding: 'utf8' }).stdout.trim();
  if (!hp || resolve(repoDir, hp) !== resolve(hooksDir)) issues.push(issue('inactive-hooks', hooksDir, `Effective core.hooksPath is ${hp || 'unset'}, expected ${hooksDir}`, 'Inspect existing hooks and configure .githooks for this checkout without changing other worktrees'));
  return issues;
};

export const checkRepoCommandsAndHooks = (repoDir) => [
  ...checkPackageOrMakeCommands(repoDir),
  ...(hasGraderCommand(repoDir) ? [] : [issue('missing-grader', repoDir, 'No effective gate/grade/grader/review command found', 'Configure a non-placeholder independent grading command; static discovery does not establish runtime qualification')]),
  ...checkHooks(repoDir),
];

const checkRecipeLinks = (readme) => {
  const issues = [];
  const txt = readFileSync(readme, 'utf8');
  for (const m of txt.matchAll(/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const link = m[1].split(/[?#]/)[0];
    if (!link || /^(?:[a-z]+:|\/)/i.test(link) || !link.endsWith('.md')) continue;
    const target = resolve(dirname(readme), decodeURIComponent(link));
    if (!existsSync(target)) issues.push(issue('missing-recipe', target, `Feature index ${readme} references missing recipe ${m[1]}`, `Create ${target} or fix the entry in ${readme}`));
  }
  return issues;
};

const checkSkillEntry = (skillPath, repoReal) => {
  const st = safeLstat(skillPath);
  if (st?.isSymbolicLink()) {
    if (!existsSync(skillPath)) return [issue('broken-skill-link', skillPath, 'Verification skill symlink has no target', 'Restore the linked skill or fix its path')];
    if (!isInsideRepo(safeRealpath(skillPath), repoReal)) return [issue('unsafe-skill-link', skillPath, 'Verification skill symlink resolves outside the repository', 'Point the symlink at a skill inside the repository')];
  }
  const readme = join(skillPath, 'features/README.md');
  const missing = [join(skillPath, 'SKILL.md'), readme].filter((r) => !existsSync(r))
    .map((r) => issue('missing-skill-record', r, 'Verification skill record is missing', 'Restore the verification skill and feature recipe index'));
  return existsSync(readme) ? [...missing, ...checkRecipeLinks(readme)] : missing;
};

export const checkFeatureRecipes = (repoDir) => {
  const issues = [];
  const repoReal = safeRealpath(repoDir);
  const unsafeParents = SKILL_PARENTS.filter((rel) => safeLstat(join(repoDir, rel))?.isSymbolicLink());
  for (const rel of unsafeParents) issues.push(issue('unsafe-skill-link', join(repoDir, rel), `Skill parent directory ${rel} is a symlink`, `Replace ${rel} with a real directory`));
  for (const base of ['.claude/skills', '.agents/skills']) {
    if (unsafeParents.some((p) => p === base || base.startsWith(`${p}/`))) continue;
    const dir = join(repoDir, base);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir)) {
      if (entry.startsWith('verify-')) issues.push(...checkSkillEntry(join(dir, entry), repoReal));
    }
  }
  return issues;
};

export const checkRecords = (repoDir) => Object.entries(discoverRecords(repoDir)).flatMap(([kind, path]) => {
  const resource = join(repoDir, path);
  if (!existsSync(resource)) return [issue(`missing-${kind}`, resource, `Mandatory ${kind} record is missing`, `Restore the accepted canonical ${kind} record`)];
  const nonempty = statSync(resource).isDirectory() ? readdirSync(resource).length > 0 : readFileSync(resource, 'utf8').trim().length > 0;
  return nonempty ? [] : [issue(`empty-${kind}`, resource, `Mandatory ${kind} record is empty`, 'Populate accepted project coverage before claiming readiness')];
});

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

const listAdapterCandidates = (repoDir) => {
  const listDir = (rel, match) => {
    const dir = join(repoDir, rel);
    return existsSync(dir) && !safeLstat(dir)?.isSymbolicLink() ? readdirSync(dir).filter(match).map((n) => `${rel}/${n}`) : [];
  };
  const scripts = ['gate', 'complete', 'verify', 'publication'].flatMap((n) => ['.mjs', '.ts', '.py'].map((ext) => `scripts/${n}${ext}`));
  return ['Makefile', 'package.json', ...listDir('.githooks', () => true), ...listDir('.github/workflows', (n) => /\.ya?ml$/.test(n)), ...scripts];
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

const collectPolicyCallers = (repoDir, { adapter, policy, gate }) => [...new Set([
  ...(adapter ? findAdapterCallers(repoDir) : []),
  ...(gate ? findPolicyCallers(repoDir, gate) : []),
  ...(policy ? findPolicyCallers(repoDir, policy) : []),
  ...findPolicyCallers(repoDir, join(repoDir, 'scripts/trust-loop/run-policy-checks.mjs')),
])];

export const checkPolicyWiring = (repoDir) => {
  const adapter = existsSync(join(repoDir, '.trust-loop/adapter.json')) ? join(repoDir, '.trust-loop/adapter.json') : null;
  const policy = existsSync(join(repoDir, 'verification/policy.json')) ? join(repoDir, 'verification/policy.json') : null;
  const gate = existsSync(join(repoDir, 'scripts/gate-policy.mjs')) ? join(repoDir, 'scripts/gate-policy.mjs') : null;
  const issues = [
    ...(adapter ? validateJsonFile(adapter, validateAdapter, 'Fix .trust-loop/adapter.json to satisfy trust-loop/adapter-v1') : []),
    ...(policy ? validateJsonFile(policy, validatePlanPolicy, 'Declare valid decisions for all 7 stages in verification/policy.json') : []),
  ];
  const source = adapter ? '.trust-loop/adapter.json' : (gate ? 'scripts/gate-policy.mjs' : (policy ? 'verification/policy.json' : null));
  const callers = collectPolicyCallers(repoDir, { adapter, policy, gate });
  if (source && !callers.length) issues.push(issue('unwired-policy', join(repoDir, source), `Policy file ${source} is not referenced by any gate, verify script, hook or CI workflow`, `Import or invoke ${source} from your native gate/verify runner so policy checks actually execute`));
  return { issues, detected: Boolean(source), enforced: false, staticallyWired: callers.length > 0, callers, source, runtimeExecution: 'UNPROVEN' };
};
