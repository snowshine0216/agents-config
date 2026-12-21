// Verification skill record checks for doctor: every record and recipe link must resolve inside the repository.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { isInsideRepo, issue, safeLstat, safeRealpath } from './doctor-util.mjs';

const SKILL_PARENTS = ['.agents', '.agents/skills', '.claude', '.claude/skills'];
const LINK = /\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

const decode = (link) => { try { return decodeURIComponent(link); } catch { return null; } };
const isFile = (path) => { try { return statSync(path).isFile(); } catch { return false; } };

const malformed = (readme, raw) => issue('malformed-recipe-link', readme, `Feature index references recipe ${raw} with malformed URL encoding`, `Fix the percent-encoding of ${raw} in ${readme}`);
const unsafeRecipe = (readme, target, raw, why) => issue('unsafe-recipe-link', target, `Feature index ${readme} references recipe ${raw} that ${why}`, 'Keep recipe links as regular files inside the repository');

// Decode first so an encoded extension or scheme cannot dodge classification.
const recipeIssue = (readme, repoReal, raw) => {
  const link = raw.split(/[?#]/)[0];
  const decoded = link ? decode(link) : '';
  if (decoded === null) return [malformed(readme, raw)];
  if (!decoded || /^(?:[a-z]+:|\/)/i.test(decoded) || !decoded.endsWith('.md')) return [];
  const target = resolve(dirname(readme), decoded);
  if (!existsSync(target)) return [issue('missing-recipe', target, `Feature index ${readme} references missing recipe ${raw}`, `Create ${target} or fix the entry in ${readme}`)];
  if (!isInsideRepo(safeRealpath(target), repoReal)) return [unsafeRecipe(readme, target, raw, 'resolves outside the repository')];
  return isFile(target) ? [] : [unsafeRecipe(readme, target, raw, 'is not a regular file')];
};

const checkRecipeLinks = (readme, repoReal) => [...readFileSync(readme, 'utf8').matchAll(LINK)].flatMap((m) => recipeIssue(readme, repoReal, m[1]));

const unsafeRecord = (path) => issue('unsafe-skill-link', path, 'Verification skill record is not a regular file inside the repository', 'Replace the record with a regular file inside the repository');

const checkRecord = (path, repoReal) => {
  if (!existsSync(path)) return [issue('missing-skill-record', path, 'Verification skill record is missing', 'Restore the verification skill and feature recipe index')];
  return isInsideRepo(safeRealpath(path), repoReal) && isFile(path) ? [] : [unsafeRecord(path)];
};

const COUNTERPART = { '.claude/skills': '.agents/skills', '.agents/skills': '.claude/skills' };

// A managed link must resolve to the same directory as its canonical counterpart in the other skill root.
const checkCounterpart = (skillPath, repoDir) => {
  const rel = ['.claude/skills', '.agents/skills'].find((base) => dirname(skillPath) === join(repoDir, base));
  const counterpart = join(repoDir, COUNTERPART[rel], basename(skillPath));
  if (safeRealpath(counterpart) && safeRealpath(counterpart) === safeRealpath(skillPath)) return [];
  return [issue('wrong-skill-link', skillPath, `Managed skill link does not point to its canonical counterpart ${COUNTERPART[rel]}/${basename(skillPath)}`, `Point ${skillPath} at ${counterpart}`)];
};

const checkLink = (skillPath, repoDir, repoReal) => {
  if (!existsSync(skillPath)) return [issue('broken-skill-link', skillPath, 'Verification skill symlink has no target', 'Restore the linked skill or fix its path')];
  if (!isInsideRepo(safeRealpath(skillPath), repoReal)) return [issue('unsafe-skill-link', skillPath, 'Verification skill symlink resolves outside the repository', 'Point the symlink at a skill inside the repository')];
  return checkCounterpart(skillPath, repoDir);
};

const checkSkillEntry = (skillPath, repoDir, repoReal) => {
  const linkIssues = safeLstat(skillPath)?.isSymbolicLink() ? checkLink(skillPath, repoDir, repoReal) : [];
  if (linkIssues.length) return linkIssues;
  const readme = join(skillPath, 'features/README.md');
  const records = [join(skillPath, 'SKILL.md'), readme].flatMap((r) => checkRecord(r, repoReal));
  const readable = existsSync(readme) && isInsideRepo(safeRealpath(readme), repoReal) && isFile(readme);
  return readable ? [...records, ...checkRecipeLinks(readme, repoReal)] : records;
};

const entriesOf = (repoDir, unsafeParents) => ['.claude/skills', '.agents/skills']
  .filter((base) => !unsafeParents.some((p) => p === base || base.startsWith(`${p}/`)) && existsSync(join(repoDir, base)))
  .flatMap((base) => readdirSync(join(repoDir, base)).filter((e) => e.startsWith('verify-')).map((e) => join(repoDir, base, e)));

export const checkFeatureRecipes = (repoDir) => {
  const repoReal = safeRealpath(repoDir);
  const unsafeParents = SKILL_PARENTS.filter((rel) => safeLstat(join(repoDir, rel))?.isSymbolicLink());
  const parentIssues = unsafeParents.map((rel) => issue('unsafe-skill-link', join(repoDir, rel), `Skill parent directory ${rel} is a symlink`, `Replace ${rel} with a real directory`));
  const entries = entriesOf(repoDir, unsafeParents);
  const absent = !unsafeParents.length && !entries.length ? [issue('missing-verification-skill', repoDir, 'No verify-* skill with a feature recipe index exists', 'Create .agents/skills/verify-<project>/ with SKILL.md and features/README.md')] : [];
  return [...parentIssues, ...absent, ...entries.flatMap((entry) => checkSkillEntry(entry, repoDir, repoReal))];
};
