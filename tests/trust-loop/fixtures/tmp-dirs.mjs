// Temporary directory helpers that always clean up.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

export const put = (base, files) => Object.entries(files).forEach(([rel, content]) => {
  mkdirSync(dirname(join(base, rel)), { recursive: true });
  writeFileSync(join(base, rel), typeof content === 'string' ? content : JSON.stringify(content));
});

// Runs body(dir) in a fresh temp dir; extra prefixes give extra dirs: body(dir, ...more).
export const withTmp = (prefix, body, ...morePrefixes) => {
  const dirs = [prefix, ...morePrefixes].map((p) => mkdtempSync(join(tmpdir(), `agents-${p}-`)));
  try { return body(...dirs); } finally { dirs.forEach((d) => rmSync(d, { recursive: true, force: true })); }
};

// A repo/outside pair under one root, for symlink-escape tests.
export const withRepoAndOutside = (prefix, body) => withTmp(prefix, (root) => {
  const repo = join(root, 'repo');
  const outside = join(root, 'outside');
  mkdirSync(repo);
  mkdirSync(outside);
  return body({ root, repo, outside });
});
