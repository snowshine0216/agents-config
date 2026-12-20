// Shared verification runner discovery & feature-map parity checker (G04, G1).
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const discoverRunners = (repoDir) => {
  const runners = {};
  const pkgPath = join(repoDir, 'package.json');
  if (existsSync(pkgPath)) {
    const scripts = JSON.parse(readFileSync(pkgPath, 'utf8')).scripts ?? {};
    for (const k of ['test', 'check', 'check:fast', 'typecheck', 'verify', 'mutate', 'fuzz', 'property', 'model', 'replay', 'e2e', 'gate', 'integration', 'contract']) {
      if (scripts[k]) runners[k] = `npm run ${k}`;
    }
  }
  if (existsSync(join(repoDir, 'Makefile'))) {
    const mk = readFileSync(join(repoDir, 'Makefile'), 'utf8');
    for (const t of ['test', 'check', 'check-fast', 'typecheck', 'verify', 'mutate', 'fuzz', 'property', 'model', 'replay', 'e2e', 'integration', 'contract']) {
      if (new RegExp(`^${t}:`, 'm').test(mk) && !runners[t]) runners[t] = `make ${t}`;
    }
  }
  if (existsSync(join(repoDir, 'pyproject.toml')) && !runners.test) runners.test = 'pytest';
  return runners;
};

export const findProjectVerifySkills = (repoDir) => {
  const found = [];
  for (const base of ['.claude/skills', '.agents/skills']) {
    const dir = join(repoDir, base);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      if (name.startsWith('verify-') && existsSync(join(dir, name, 'SKILL.md'))) {
        found.push({ location: base, name, dir: join(dir, name) });
      }
    }
  }
  return found;
};

export const checkMapParity = ({ mapIds, recipeIds, testIds }) => {
  const inventories = { mapIds, recipeIds, testIds };
  const problems = Object.entries(inventories).filter(([, ids]) =>
    !Array.isArray(ids) || !ids.length || ids.some(id => typeof id !== 'string' || !id.trim()) || new Set(ids).size !== ids.length
  ).map(([name]) => `${name} must be a nonempty unique inventory of IDs`);
  if (problems.length) return { ok: false, problems, missingRecipes: [], missingTests: [], orphanRecipes: [], orphanTests: [] };
  const missingRecipes = mapIds.filter((id) => !recipeIds.includes(id));
  const missingTests = mapIds.filter((id) => !testIds.includes(id));
  const orphanRecipes = recipeIds.filter((id) => !mapIds.includes(id));
  const orphanTests = testIds.filter((id) => !mapIds.includes(id));
  return {
    ok: !missingRecipes.length && !missingTests.length && !orphanRecipes.length && !orphanTests.length,
    missingRecipes, missingTests, orphanRecipes, orphanTests,
  };
};
