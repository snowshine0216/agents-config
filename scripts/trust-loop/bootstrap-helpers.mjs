// Pure helpers for trust-loop project bootstrapping: naming, layout detection, templates, and CLI parsing.
import { basename } from 'node:path';

export const sanitizeProjectName = (raw) => {
  const withoutScope = String(raw ?? '').trim().replace(/^@[^/]+\//, '');
  const clean = withoutScope.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return clean || 'project';
};

export const parsePackageName = (text) => {
  if (!text) return null;
  try {
    const name = JSON.parse(text).name;
    return typeof name === 'string' && name.trim() ? name : null;
  } catch {
    return null;
  }
};

export const parsePyprojectName = (text) => {
  if (!text) return null;
  let inProject = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (line.startsWith('[')) { inProject = line === '[project]'; continue; }
    if (!inProject) continue;
    const match = /^name\s*=\s*(?:"([^"]+)"|'([^']+)')$/.exec(line);
    if (match) return match[1] ?? match[2];
  }
  return null;
};

export const resolveProjectName = ({ explicit, pkgText, pyText, repoDir }) => {
  const raw = explicit || parsePackageName(pkgText) || parsePyprojectName(pyText) || basename(repoDir);
  return sanitizeProjectName(raw);
};

const LOCAL_CLAUDE_REF = /(?:^|[^\w/.~-])(?:\.\/)?CLAUDE\.md(?![\w.-])/m;

export const isClaudeImport = (text) => {
  if (typeof text !== 'string') return false;
  const first = text.split(/\r?\n/).map((l) => l.trim()).find(Boolean) ?? '';
  return /^@(?:\.\/)?AGENTS\.md$/.test(first);
};

export const isAgentsPointerToClaude = (text) => typeof text === 'string' && LOCAL_CLAUDE_REF.test(text);

export const detectLayout = ({ claudeText, agentsText }) => {
  if (claudeText !== null) return isClaudeImport(claudeText) ? 'agents' : 'claude';
  return isAgentsPointerToClaude(agentsText) ? 'claude' : 'agents';
};

const renderAgentsRules = ({ app, fastCmd, verifyCmd, records }) => [
  `# ${app}`,
  '',
  '## Domain invariants',
  '- TODO: State the core invariants that must never be violated.',
  '',
  '## Verification',
  `- Quick check (non-closing): \`${fastCmd}\``,
  `- Full verification: \`${verifyCmd}\``,
  '- Evidence location: `verification/runs/<run>/`',
  `- Feature map: [${records.map}](${records.map})`,
  `- Corrections ledger: [${records.ledger}](${records.ledger})`,
  `- Verification recipe: [.agents/skills/verify-${app}/SKILL.md](.agents/skills/verify-${app}/SKILL.md)`,
  '',
  '## Actions needing permission',
  '- Merging to protected branches, deploying, paid API calls, editing accepted gold data, adding unapproved dependencies, or restarting live services.',
  '',
].join('\n');

const renderEntryFiles = ({ app, layout, fastCmd, verifyCmd, records, includeGemini }) => {
  const files = layout === 'claude'
    ? { 'AGENTS.md': 'Read and follow [CLAUDE.md](CLAUDE.md) for this repository.\n' }
    : { 'AGENTS.md': renderAgentsRules({ app, fastCmd, verifyCmd, records }), 'CLAUDE.md': '@AGENTS.md\n' };
  if (includeGemini) files['GEMINI.md'] = layout === 'claude' ? '@./CLAUDE.md\n' : '@./AGENTS.md\n';
  return files;
};

const renderSkillFiles = (app, verifyCmd) => ({
  [`.agents/skills/verify-${app}/SKILL.md`]: `---\nname: verify-${app}\ndescription: "Drive and verify ${app} end to end with isolated state."\n---\n\n# Verify ${app}\n\n## Launch\nRun \`${verifyCmd}\` in an isolated temporary data directory.\n\n## Doctor\nVerify dependencies and clean git state before driving.\n\n## Drive\nExercise mapped journeys in \`features/README.md\`.\n\n## Evidence\nRecord command output, exit status, and persisted state checks.\n\n## Cleanup\nRemove temporary directories without deleting evidence.\n`,
  [`.agents/skills/verify-${app}/features/README.md`]: '# Feature recipes\n\nList one recipe file per mapped journey.\n',
});

export const renderTemplates = ({ app, layout, stack, runners, records, includeGemini = false }) => {
  const defaultTest = stack === 'python' ? 'python3 -m unittest' : stack === 'node' ? 'node --test' : 'echo "configure test command"';
  const testCmd = runners.test ?? defaultTest;
  const fastCmd = runners['check:fast'] ?? runners['check-fast'] ?? testCmd;
  const verifyCmd = runners.verify ?? testCmd;
  return {
    ...renderEntryFiles({ app, layout, fastCmd, verifyCmd, records, includeGemini }),
    [records.map]: '# Feature map\n\n| Id | Journey | Outcome | Task | Status |\n|---|---|---|---|---|\n',
    [records.ledger]: '# Corrections ledger\n\n| Id | Date | Mistake | Check |\n|---|---|---|---|\n',
    [records.criteria]: JSON.stringify({ version: 1, tasks: {} }, null, 2) + '\n',
    ...renderSkillFiles(app, verifyCmd),
  };
};

export const parseCliArgs = (argv, defaultRepo) => {
  const repoIdx = argv.indexOf('--repo');
  const nameIdx = argv.indexOf('--name');
  return {
    dryRun: argv.includes('--dry-run'),
    includeGemini: argv.includes('--gemini'),
    repoDir: repoIdx >= 0 && argv[repoIdx + 1] ? argv[repoIdx + 1] : defaultRepo,
    projectName: nameIdx >= 0 && argv[nameIdx + 1] ? argv[nameIdx + 1] : undefined,
  };
};
