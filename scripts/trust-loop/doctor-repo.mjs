// Repository-level checks for trust-loop doctor (G03, G2, 1B).
// Pure helpers where possible; read-only filesystem and git config checks at the edge.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { discoverRecords } from './bootstrap.mjs';
import { isAgentsPointerToClaude, isClaudeImport } from './bootstrap-helpers.mjs';
import { hasGraderCommand } from './grader-command.mjs';
import { issue, readIfPresent } from './doctor-util.mjs';

const GEMINI_IMPORT = /^@(?:\.\/)?(AGENTS|CLAUDE)\.md$/;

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

export const checkRecords = (repoDir) => Object.entries(discoverRecords(repoDir)).flatMap(([kind, path]) => {
  const resource = join(repoDir, path);
  if (!existsSync(resource)) return [issue(`missing-${kind}`, resource, `Mandatory ${kind} record is missing`, `Restore the accepted canonical ${kind} record`)];
  const nonempty = statSync(resource).isDirectory() ? readdirSync(resource).length > 0 : readFileSync(resource, 'utf8').trim().length > 0;
  return nonempty ? [] : [issue(`empty-${kind}`, resource, `Mandatory ${kind} record is empty`, 'Populate accepted project coverage before claiming readiness')];
});


export { issue };
export { checkFeatureRecipes } from './doctor-skills.mjs';
export { checkPolicyWiring } from './doctor-policy.mjs';
