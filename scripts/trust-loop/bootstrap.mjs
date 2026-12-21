// Non-destructive, idempotent project trust-loop bootstrapper (G06, G1/G5, 1B).
// Detects existing layout/stack/commands, proposes only missing pieces, supports --dry-run, never adds deps or overwrites user files.
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, readlinkSync, realpathSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { discoverRunners, findProjectVerifySkills } from './verify-map.mjs';
import { detectLayout, parseCliArgs, renderTemplates, resolveProjectName } from './bootstrap-helpers.mjs';

const SKILL_PARENTS = ['.agents', '.agents/skills', '.claude', '.claude/skills'];

const readIfPresent = (path) => (existsSync(path) ? readFileSync(path, 'utf8') : null);
const safeLstat = (path) => { try { return lstatSync(path); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const safeRealpath = (path) => { try { return realpathSync(path); } catch { return null; } };
const isInsideRepo = (resolved, repoReal) => Boolean(resolved && repoReal && resolved.startsWith(`${repoReal}${sep}`));

const detectStack = (repoDir) => {
  if (existsSync(join(repoDir, 'package.json'))) return 'node';
  if (existsSync(join(repoDir, 'pyproject.toml')) || existsSync(join(repoDir, 'requirements.txt'))) return 'python';
  return 'generic';
};

export const discoverRecords = (repoDir) => {
  const plan = join(repoDir, 'tasks/plan.md');
  const evidence = join(repoDir, 'qa/evidence');
  const native = [];
  if (existsSync(plan) && /^## Acceptance criteria registry\s*$/m.test(readFileSync(plan, 'utf8'))) native.push('tasks/plan.md');
  if (existsSync(evidence) && readdirSync(evidence).some((n) => /^T\d+[a-z]*\.yaml$/.test(n))) native.push('qa/evidence');
  const candidates = {
    map: ['qa/feature-map.yaml', 'qa/feature-map.md', 'qa/FEATURE-MAP.md', 'docs/feature-map.md', 'verification/feature-map.md'],
    ledger: ['docs/qa/corrections.md', 'qa/corrections.md', 'docs/corrections.md', 'verification/corrections.md'],
    criteria: ['tasks/acceptance.yaml', ...native, 'qa/criteria.json', 'qa/task-criteria.json', 'verification/criteria.json'],
  };
  return Object.fromEntries(Object.entries(candidates).map(([kind, paths]) => [kind, paths.find((p) => existsSync(join(repoDir, p))) ?? paths.at(-1)]));
};

const findSymlinkedParent = (abs) => SKILL_PARENTS.find((rel) => safeLstat(join(abs, rel))?.isSymbolicLink()) ?? null;

const filterInRepoSkills = (abs, skills) => {
  const repoReal = safeRealpath(abs);
  return skills.filter((s) => isInsideRepo(safeRealpath(s.dir), repoReal));
};

const inspectSkillLink = (abs, app) => {
  const srcRel = `.agents/skills/verify-${app}`;
  const linkRel = `.claude/skills/verify-${app}`;
  const target = `../../${srcRel}`;
  const badParent = findSymlinkedParent(abs);
  if (badParent) return { state: 'conflict', linkRel, target, conflict: { path: linkRel, reason: `parent directory is a symlink: ${badParent}` } };
  const srcStat = safeLstat(join(abs, srcRel));
  if (srcStat && !srcStat.isDirectory()) return { state: 'conflict', linkRel, target, conflict: { path: srcRel, reason: 'skill source must be a real directory, not a symlink or file' } };
  return classifyLinkDest(abs, srcRel, linkRel, target);
};

const classifyLinkDest = (abs, srcRel, linkRel, target) => {
  const dstStat = safeLstat(join(abs, linkRel));
  if (!dstStat) return { state: 'create', linkRel, target };
  if (!dstStat.isSymbolicLink()) return { state: 'conflict', linkRel, target, conflict: { path: linkRel, reason: 'destination exists and is not a symlink' } };
  const raw = readlinkSync(join(abs, linkRel));
  const repoReal = safeRealpath(abs);
  const resolved = safeRealpath(join(abs, linkRel));
  const expectedReal = safeRealpath(join(abs, srcRel));
  if (raw === target && isInsideRepo(resolved, repoReal) && resolved === expectedReal) return { state: 'skip', linkRel, target };
  return { state: 'conflict', linkRel, target, conflict: { path: linkRel, reason: `existing symlink has unexpected or invalid target: ${raw}` } };
};

const applySkillLink = (abs, plan, dryRun) => {
  if (dryRun) return { created: true, conflict: null };
  const srcReal = safeRealpath(join(abs, `.agents/skills/${plan.linkRel.split('/').at(-1)}`));
  const dst = join(abs, plan.linkRel);
  mkdirSync(join(dst, '..'), { recursive: true });
  symlinkSync(plan.target, dst);
  const resolved = safeRealpath(dst);
  if (isInsideRepo(resolved, safeRealpath(abs)) && resolved === srcReal) return { created: true, conflict: null };
  unlinkSync(dst);
  return { created: false, conflict: { path: plan.linkRel, reason: 'created symlink failed containment verification' } };
};

const isRealDir = (dir) => {
  const st = safeLstat(dir);
  return Boolean(st && st.isDirectory() && !st.isSymbolicLink());
};

const planSkillAction = (abs, app) => {
  const existing = filterInRepoSkills(abs, findProjectVerifySkills(abs));
  if (existing.some((s) => s.location === '.claude/skills' && isRealDir(s.dir))) {
    return { state: 'preserve', skipFiles: true, linkRel: `.claude/skills/verify-${app}`, target: `../../.agents/skills/verify-${app}` };
  }
  const agentsReal = existing.filter((s) => s.location === '.agents/skills' && isRealDir(s.dir));
  if (agentsReal.length) {
    const match = agentsReal.find((s) => s.name === `verify-${app}`) ?? agentsReal[0];
    return { ...inspectSkillLink(abs, match.name.replace(/^verify-/, '')), skipFiles: true };
  }
  if (existing.length) return { state: 'preserve', skipFiles: true, linkRel: `.claude/skills/verify-${app}`, target: `../../.agents/skills/verify-${app}` };
  return { ...inspectSkillLink(abs, app), skipFiles: false };
};

const writeRegularFiles = ({ abs, files, records, existingQa, hasCriteria, skipSkill, dryRun }) => {
  const created = [];
  const skipped = [];
  const conflicts = [];
  for (const [rel, content] of Object.entries(files)) {
    if (existingQa && !hasCriteria && rel === records.criteria) { skipped.push(rel); continue; }
    if (skipSkill && rel.startsWith('.agents/skills/verify-')) { skipped.push(rel); continue; }
    const dest = join(abs, rel);
    const st = safeLstat(dest);
    if (st?.isSymbolicLink()) { conflicts.push({ path: rel, reason: 'destination is a symlink; refusing to write through it' }); continue; }
    if (st) { skipped.push(rel); continue; }
    created.push(rel);
    if (!dryRun) { mkdirSync(join(dest, '..'), { recursive: true }); writeFileSync(dest, content); }
  }
  return { created, skipped, conflicts };
};

const inspectPolicyWiring = (abs, runners, hasCriteria) => {
  const hasAdapter = existsSync(join(abs, '.trust-loop/adapter.json'));
  return {
    hasCriteria,
    hasGate: Boolean(runners.gate),
    hasAdapter,
    hasPolicyFile: hasAdapter || existsSync(join(abs, 'verification/policy.json')) || existsSync(join(abs, 'scripts/gate-policy.mjs')),
  };
};

const resolveLinkStep = (abs, skillPlan, dryRun) => {
  if (skillPlan.state === 'conflict') return { links: [], conflicts: [skillPlan.conflict], skipped: [] };
  if (skillPlan.state === 'skip' || skillPlan.state === 'preserve') return { links: [], conflicts: [], skipped: [skillPlan.linkRel] };
  const result = applySkillLink(abs, skillPlan, dryRun);
  if (result.conflict) return { links: [], conflicts: [result.conflict], skipped: [] };
  return { links: [{ link: skillPlan.linkRel, target: skillPlan.target }], conflicts: [], skipped: [] };
};

const inspectRepo = (abs, projectName) => {
  const stack = detectStack(abs), runners = discoverRunners(abs), records = discoverRecords(abs);
  const app = resolveProjectName({ explicit: projectName, pkgText: readIfPresent(join(abs, 'package.json')), pyText: readIfPresent(join(abs, 'pyproject.toml')), repoDir: abs });
  const layout = detectLayout({ claudeText: readIfPresent(join(abs, 'CLAUDE.md')), agentsText: readIfPresent(join(abs, 'AGENTS.md')) });
  return { stack, runners, records, app, layout, existingQa: Object.values(records).some((p) => !p.startsWith('verification/')), hasCriteria: existsSync(join(abs, records.criteria)) };
};

export const bootstrapProject = ({ repoDir, dryRun = false, includeGemini = false, projectName }) => {
  const abs = resolve(repoDir);
  const { stack, runners, records, app, layout, existingQa, hasCriteria } = inspectRepo(abs, projectName);
  const skillPlan = planSkillAction(abs, app);
  const skipSkill = skillPlan.skipFiles || skillPlan.state === 'conflict';
  const files = renderTemplates({ app, layout, stack, runners, records, includeGemini });
  const written = writeRegularFiles({ abs, files, records, existingQa, hasCriteria, skipSkill, dryRun });
  const linkStep = resolveLinkStep(abs, skillPlan, dryRun);
  const preservedClaude = layout === 'claude' && existsSync(join(abs, 'CLAUDE.md')) ? ['CLAUDE.md'] : [];
  const policyWiring = inspectPolicyWiring(abs, runners, hasCriteria);
  return {
    repoDir: abs, projectName: app, layout, stack, runners, records, policyWiring, dryRun,
    created: written.created, links: linkStep.links,
    skipped: [...preservedClaude, ...written.skipped, ...linkStep.skipped],
    conflicts: [...written.conflicts, ...linkStep.conflicts],
  };
};

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const res = bootstrapProject(parseCliArgs(process.argv.slice(2), process.cwd()));
  console.log(JSON.stringify(res, null, 2));
  process.exit(res.conflicts.length ? 1 : 0);
}
