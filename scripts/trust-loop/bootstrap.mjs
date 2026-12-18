// Non-destructive, idempotent project trust-loop bootstrapper (G06, G1/G5).
// Detects existing stack/commands, proposes only missing pieces, supports --dry-run, never adds deps or overwrites user files.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, basename, resolve } from 'node:path';
import { discoverRunners, findProjectVerifySkills } from './verify-map.mjs';

const detectStack = (repoDir) => {
  if (existsSync(join(repoDir, 'package.json'))) return 'node';
  if (existsSync(join(repoDir, 'pyproject.toml')) || existsSync(join(repoDir, 'requirements.txt'))) return 'python';
  return 'generic';
};

export const discoverRecords = repoDir => {
  const plan = join(repoDir, 'tasks/plan.md');
  const evidence = join(repoDir, 'qa/evidence');
  const native = [];
  if (existsSync(plan) && /^## Acceptance criteria registry\s*$/m.test(readFileSync(plan, 'utf8'))) native.push('tasks/plan.md');
  if (existsSync(evidence) && readdirSync(evidence).some(n => /^T\d+[a-z]*\.yaml$/.test(n))) native.push('qa/evidence');
  const candidates = {
    map: ['qa/feature-map.yaml','qa/feature-map.md','qa/FEATURE-MAP.md','docs/feature-map.md','verification/feature-map.md'],
    ledger: ['docs/qa/corrections.md','qa/corrections.md','docs/corrections.md','verification/corrections.md'],
    criteria: ['tasks/acceptance.yaml',...native, 'qa/criteria.json','qa/task-criteria.json','verification/criteria.json'],
  };
  return Object.fromEntries(Object.entries(candidates).map(([kind, paths]) => [kind,paths.find(p=>existsSync(join(repoDir,p))) ?? paths.at(-1)]));
};
const renderTemplates = (repoDir, stack, runners, records) => {
  const app = basename(repoDir).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const testCmd = runners.test ?? (stack === 'python' ? 'python3 -m unittest' : stack === 'node' ? 'node --test' : 'echo "configure test command"');
  const fastCmd = runners['check:fast'] ?? runners['check-fast'] ?? testCmd;
  const verifyCmd = runners.verify ?? testCmd;
  return {
    'AGENTS.md': 'Read and follow [CLAUDE.md](CLAUDE.md) for this repository.\n',
    'CLAUDE.md': `# ${app}\n\n## Verification\n- Fast check (non-closing): \`${fastCmd}\`\n- Full verification: \`${verifyCmd}\`\n- Feature map: \`${records.map}\`\n- Corrections ledger: \`${records.ledger}\`\n`,
    [records.map]: '# Feature map\n\n| Id | Journey | Outcome | Task | Status |\n|---|---|---|---|---|\n',
    [records.ledger]: '# Corrections ledger\n\n| Id | Date | Mistake | Check |\n|---|---|---|---|\n',
    [records.criteria]: JSON.stringify({ version: 1, tasks: {} }, null, 2) + '\n',
    [`.claude/skills/verify-${app}/SKILL.md`]: `---\nname: verify-${app}\ndescription: "Drive and verify ${app} end to end with isolated state."\n---\n\n# Verify ${app}\n\n## Launch\nRun \`${verifyCmd}\` in an isolated temporary data directory.\n\n## Doctor\nVerify dependencies and clean git state before driving.\n\n## Drive\nExercise mapped journeys in \`features/README.md\`.\n\n## Evidence\nRecord command output, exit status, and persisted state checks.\n\n## Cleanup\nRemove temporary directories without deleting evidence.\n`,
    [`.claude/skills/verify-${app}/features/README.md`]: '# Feature recipes\n\nList one recipe file per mapped journey.\n',
  };
};

export const bootstrapProject = ({ repoDir, dryRun = false }) => {
  const abs = resolve(repoDir);
  const stack = detectStack(abs);
  const runners = discoverRunners(abs);
  const existingSkills = findProjectVerifySkills(abs);
  const records = discoverRecords(abs);
  const existingQa = Object.values(records).some(p => !p.startsWith('verification/'));
  const hasCriteria = existsSync(join(abs,records.criteria));
  const files = renderTemplates(abs, stack, runners, records);
  const created = [];
  const skipped = [];
  for (const [rel, content] of Object.entries(files)) {
    if (existingQa && !hasCriteria && rel === records.criteria) { skipped.push(rel); continue; }
    if (existingSkills.length && rel.startsWith('.claude/skills/verify-')) { skipped.push(rel); continue; }
    const dest = join(abs, rel);
    if (existsSync(dest)) { skipped.push(rel); continue; }
    created.push(rel);
    if (!dryRun) {
      mkdirSync(join(dest, '..'), { recursive: true });
      writeFileSync(dest, content);
    }
  }
  const policyWiring = {
    hasCriteria,
    hasGate: Boolean(runners.gate),
    hasPolicyFile: existsSync(join(abs, 'verification/policy.json')) || existsSync(join(abs, 'scripts/gate-policy.mjs')),
  };
  return { repoDir: abs, stack, runners, records, policyWiring, dryRun, created, skipped };
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const dryRun = process.argv.includes('--dry-run');
  const i = process.argv.indexOf('--repo');
  const repoDir = i > 0 ? process.argv[i + 1] : process.cwd();
  const res = bootstrapProject({ repoDir, dryRun });
  console.log(JSON.stringify(res, null, 2));
}
