// The pinned bundle reruns this suite without the rest of the repository, so every repository file a
// portable test reads must ship in BUNDLE_PATHS. Repository-content checks belong in tests/repo/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUNDLE_PATHS } from '../../scripts/trust-loop/bundle.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '../..');
const REPO_PATH = /join\(\s*ROOT\s*,\s*'([^']+)'|'\.\.\/\.\.\/([^'.][^']*)'/g;

const repoPathsIn = (source) => [...source.matchAll(REPO_PATH)].map((m) => m[1] ?? m[2]);
const bundled = (rel) => BUNDLE_PATHS.some((p) => rel === p || rel.startsWith(`${p}/`) || p.startsWith(`${rel}/`));

test('repoPathsIn finds ROOT joins and ../../ literals', () => {
  const src = "join(ROOT, 'docs/a.json'); join(dirname(CLI), '../../docs/b.json'); join(home, 'x/y'); '../../'";
  assert.deepEqual(repoPathsIn(src), ['docs/a.json', 'docs/b.json']);
});

test('every repository file a portable test reads ships in the pinned bundle', () => {
  const files = readdirSync(HERE).filter((f) => f.endsWith('.test.mjs'));
  const outside = files.flatMap((f) => repoPathsIn(readFileSync(join(HERE, f), 'utf8'))
    .filter((rel) => existsSync(join(ROOT, rel)) && !bundled(rel)).map((rel) => `${f}: ${rel}`));
  assert.deepEqual(outside, []);
});
