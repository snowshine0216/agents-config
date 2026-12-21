// Shared small helpers for the doctor modules.
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { sep } from 'node:path';

export const issue = (code, resource, problem, remedy) => ({ code, resource, problem, remedy });
export const safeLstat = (p) => { try { return lstatSync(p); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
export const safeRealpath = (p) => { try { return realpathSync(p); } catch { return null; } };
export const isInsideRepo = (resolved, repoReal) => Boolean(resolved && repoReal && resolved.startsWith(`${repoReal}${sep}`));
export const readIfPresent = (p) => (existsSync(p) && safeLstat(p)?.isFile() ? readFileSync(p, 'utf8') : null);
export const isRegularFile = (p) => { const st = safeLstat(p); return Boolean(st && st.isFile() && !st.isSymbolicLink()); };
