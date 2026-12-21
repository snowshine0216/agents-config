// Verification skill record checks for doctor: every record and recipe link must resolve inside the repository.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { isInsideRepo, issue, safeLstat, safeRealpath } from './doctor-util.mjs';

const SKILL_PARENTS = ['.agents', '.agents/skills', '.claude', '.claude/skills'];
const LINK = /\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;

const decode = (link) => { try { return decodeURIComponent(link); } catch { return null; } };

const recipeIssue = (readme, repoReal, raw) => {
  const link = raw.split(/[?#]/)[0];
  if (!link || /^(?:[a-z]+:|\/)/i.test(link) || !link.endsWith('.md')) return [];
  const decoded = decode(link);
  if (decoded === null) return [issue('malformed-recipe-link', readme, `Feature index references recipe ${raw} with malformed URL encoding`, `Fix the percent-encoding of ${raw} in ${readme}`)];
  const target = resolve(dirname(readme), decoded);
  if (!existsSync(target)) return [issue('missing-recipe', target, `Feature index ${readme} references missing recipe ${raw}`, `Create ${target} or fix the entry in ${readme}`)];
  return isInsideRepo(safeRealpath(target), repoReal) ? [] : [issue('unsafe-recipe-link', target, `Feature index ${readme} references recipe ${raw} that resolves outside the repository`, 'Keep recipe links inside the repository')];
};

const checkRecipeLinks = (readme, repoReal) => [...readFileSync(readme, 'utf8').matchAll(LINK)].flatMap((m) => recipeIssue(readme, repoReal, m[1]));

const unsafeRecord = (path) => issue('unsafe-skill-link', path, 'Verification skill record resolves outside the repository', 'Replace the record with a regular file inside the repository');

const checkRecord = (path, repoReal) => {
  if (!existsSync(path)) return [issue('missing-skill-record', path, 'Verification skill record is missing', 'Restore the verification skill and feature recipe index')];
  return isInsideRepo(safeRealpath(path), repoReal) ? [] : [unsafeRecord(path)];
};

const checkSkillEntry = (skillPath, repoReal) => {
  const st = safeLstat(skillPath);
  if (st?.isSymbolicLink()) {
    if (!existsSync(skillPath)) return [issue('broken-skill-link', skillPath, 'Verification skill symlink has no target', 'Restore the linked skill or fix its path')];
    if (!isInsideRepo(safeRealpath(skillPath), repoReal)) return [issue('unsafe-skill-link', skillPath, 'Verification skill symlink resolves outside the repository', 'Point the symlink at a skill inside the repository')];
  }
  const readme = join(skillPath, 'features/README.md');
  const records = [join(skillPath, 'SKILL.md'), readme].flatMap((r) => checkRecord(r, repoReal));
  const readable = existsSync(readme) && isInsideRepo(safeRealpath(readme), repoReal);
  return readable ? [...records, ...checkRecipeLinks(readme, repoReal)] : records;
};

const entriesOf = (repoDir, unsafeParents) => ['.claude/skills', '.agents/skills']
  .filter((base) => !unsafeParents.some((p) => p === base || base.startsWith(`${p}/`)) && existsSync(join(repoDir, base)))
  .flatMap((base) => readdirSync(join(repoDir, base)).filter((e) => e.startsWith('verify-')).map((e) => join(repoDir, base, e)));

export const checkFeatureRecipes = (repoDir) => {
  const repoReal = safeRealpath(repoDir);
  const unsafeParents = SKILL_PARENTS.filter((rel) => safeLstat(join(repoDir, rel))?.isSymbolicLink());
  const parentIssues = unsafeParents.map((rel) => issue('unsafe-skill-link', join(repoDir, rel), `Skill parent directory ${rel} is a symlink`, `Replace ${rel} with a real directory`));
  return [...parentIssues, ...entriesOf(repoDir, unsafeParents).flatMap((entry) => checkSkillEntry(entry, repoReal))];
};
