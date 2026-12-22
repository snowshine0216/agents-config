// Shared readers for the eval skill content tests.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const SKILL = join(ROOT, 'skills/eval');
export const UPSTREAM = join(SKILL, 'references/upstream');

export const read = (path) => readFileSync(path, 'utf8');
export const readSkill = (path) => read(join(SKILL, path));
export const walk = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : [])
  .flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
export const rel = (path) => relative(SKILL, path);

const LINK = /\]\(([^)\s]+)\)/g;
const LOCAL_DIRS = /^(\.\.\/|references\/|guide\/|upstream\/|agents\/|scripts\/|templates\/)/;
const prose = (text) => text.replace(/^```[\s\S]*?^```/gm, '');

export const linksIn = (text) => [...prose(text).matchAll(LINK)].map((m) => m[1])
  .filter((t) => !/^(https?:|mailto:|#)/.test(t)).map((t) => t.split('#')[0]);
export const pathsIn = (text) => [...prose(text).matchAll(/`([^`\s]+)`/g)].map((m) => m[1])
  .filter((t) => LOCAL_DIRS.test(t));
// A link resolves from its own file; a code-span path may also be written from the skill root.
export const missingLinks = (file) => linksIn(read(file))
  .filter((t) => !existsSync(resolve(dirname(file), t))).map((t) => `${rel(file)} -> ${t}`);
export const missingPaths = (file) => pathsIn(read(file))
  .filter((t) => !existsSync(resolve(dirname(file), t)) && !existsSync(join(SKILL, t)))
  .map((t) => `${rel(file)} -> ${t}`);
