import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyCatalog, planCatalog, restoreCatalog } from '../../scripts/trust-loop/skill-catalog-apply.mjs';
import { checkCatalog, discover } from '../../scripts/trust-loop/skill-catalog.mjs';

const CLI = join(dirname(fileURLToPath(import.meta.url)), '../../scripts/trust-loop/skill-catalog-apply.mjs');
const put = (path, text) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); };
const skill = (dir, chars) => put(join(dir, 'SKILL.md'), `---\nname: x\ndescription: ${'d'.repeat(chars)}\n---\n`);
const PREFIX = 'model = "x"\n\n[projects."/tmp"]\ntrust_level = "trusted"\n';

// Shared skills: keep (auto everywhere), drop (hide everywhere), back (auto, disabled in Codex today),
// implicit (auto, but its openai.yaml blocks Codex), localname (auto, Claude has a local folder there).
const fixtureHome = () => {
  const home = mkdtempSync(join(tmpdir(), 'catalog-apply-'));
  const shared = join(home, '.agents/skills');
  for (const n of ['keep', 'drop', 'back', 'implicit', 'localname']) skill(join(shared, n), 10);
  put(join(shared, 'implicit/agents/openai.yaml'), 'policy:\n  allow_implicit_invocation: false\n');
  put(join(home, '.codex/config.toml'), `${PREFIX}\n[[skills.config]]\npath = "${join(shared, 'back/SKILL.md')}"\nenabled = false\n\n[[skills.config]]\npath = "/elsewhere/x/SKILL.md"\nenabled = false\n\n[tools.custom]\npath = "${join(shared, 'back/SKILL.md')}"\nenabled = false\n`);
  const claude = join(home, '.claude/skills');
  mkdirSync(claude, { recursive: true });
  for (const n of ['keep', 'drop']) symlinkSync(`../../.agents/skills/${n}`, join(claude, n));
  symlinkSync('/somewhere/else', join(claude, 'foreign'));
  skill(join(claude, 'localname'), 50);
  return home;
};
const manifest = {
  schema: 'skill-catalog-v1', budget: 1000,
  skills: {
    keep: { codex: 'auto', claude: 'auto' }, drop: { codex: 'hidden', claude: 'hidden', reason: 'unused' },
    back: { codex: 'auto', claude: 'auto' }, implicit: { codex: 'auto', claude: 'hidden', reason: 'x' },
    localname: { codex: 'auto', claude: 'auto' },
  },
};
const snapshot = (home) => {
  const claude = join(home, '.claude/skills');
  const entry = (n) => (lstatSync(join(claude, n)).isSymbolicLink() ? `${n} -> ${readlinkSync(join(claude, n))}` : `${n}/`);
  return { config: readFileSync(join(home, '.codex/config.toml'), 'utf8'), claude: readdirSync(claude).sort().map(entry) };
};
const kinds = (actions) => actions.map((a) => `${a.client}:${a.kind}:${a.name}`).sort();

test('planCatalog lists only the changes the manifest needs and blocks what it must not touch', () => {
  const home = fixtureHome();
  const actions = planCatalog({ manifest, home });
  rmSync(home, { recursive: true, force: true });
  assert.deepEqual(kinds(actions), [
    'claude:blocked:localname', 'claude:link:back', 'claude:unlink:drop',
    'codex:blocked:implicit', 'codex:disable:drop', 'codex:enable:back',
  ]);
});

test('applyCatalog backs up first, then matches the manifest and keeps unrelated config and links', () => {
  const home = fixtureHome();
  const before = snapshot(home);
  const record = applyCatalog({ manifest, home, backupDir: join(home, 'backup') });
  const after = snapshot(home);
  const drift = checkCatalog({ manifest, visible: discover({ home }) });
  const saved = readFileSync(join(home, 'backup/codex-config.toml'), 'utf8');
  rmSync(home, { recursive: true, force: true });
  assert.equal(saved, before.config);
  assert.ok(after.config.startsWith(PREFIX));
  assert.match(after.config, /\/elsewhere\/x\/SKILL\.md/);
  assert.doesNotMatch(after.config, /\[\[skills\.config\]\]\npath = "[^"]*back\/SKILL\.md"/);
  assert.match(after.config, /\[tools\.custom\]\npath = "[^"]*back\/SKILL\.md"\nenabled = false\n/);
  assert.match(after.config, /drop\/SKILL\.md"\nenabled = false/);
  assert.deepEqual(after.claude, ['back -> ../../.agents/skills/back', 'foreign -> /somewhere/else', 'keep -> ../../.agents/skills/keep', 'localname/']);
  assert.deepEqual(drift.clients.codex.drift, [{ name: 'implicit', problem: 'missing' }]);
  assert.deepEqual(drift.clients.claude.drift, [{ name: 'localname', problem: 'missing' }]);
  assert.equal(record.actions.length, 6);
});

test('a second apply changes nothing and writes no backup', () => {
  const home = fixtureHome();
  applyCatalog({ manifest, home, backupDir: join(home, 'b1') });
  const mid = snapshot(home);
  const again = applyCatalog({ manifest, home, backupDir: join(home, 'b2') });
  const end = snapshot(home);
  const wrote = existsSync(join(home, 'b2'));
  rmSync(home, { recursive: true, force: true });
  assert.deepEqual(end, mid);
  assert.equal(again.actions.filter((a) => a.kind !== 'blocked').length, 0);
  assert.equal(wrote, false);
});

test('restoreCatalog returns config and links byte-identical to the backup', () => {
  const home = fixtureHome();
  const before = snapshot(home);
  applyCatalog({ manifest, home, backupDir: join(home, 'backup') });
  const res = restoreCatalog({ home, backupDir: join(home, 'backup') });
  const end = snapshot(home);
  rmSync(home, { recursive: true, force: true });
  assert.deepEqual(res.problems, []);
  assert.deepEqual(end, before);
});

test('restoreCatalog refuses when config.toml changed after the apply', () => {
  const home = fixtureHome();
  applyCatalog({ manifest, home, backupDir: join(home, 'backup') });
  writeFileSync(join(home, '.codex/config.toml'), 'edited later\n');
  const res = restoreCatalog({ home, backupDir: join(home, 'backup') });
  const config = readFileSync(join(home, '.codex/config.toml'), 'utf8');
  rmSync(home, { recursive: true, force: true });
  assert.match(res.problems.join('\n'), /config\.toml changed/);
  assert.equal(config, 'edited later\n');
});

test('CLI: --plan writes nothing, --apply then --restore round-trips, a blocked item exits 1', () => {
  const home = fixtureHome();
  const file = join(home, 'catalog.json');
  writeFileSync(file, JSON.stringify(manifest));
  const run = (...args) => spawnSync(process.execPath, [CLI, ...args, '--home', home, '--manifest', file], { encoding: 'utf8' });
  const before = snapshot(home);
  const plan = run('--plan');
  const unchanged = snapshot(home);
  const apply = run('--apply', '--backup-dir', join(home, 'bk'));
  const restore = run('--restore', join(home, 'bk'));
  const end = snapshot(home);
  rmSync(home, { recursive: true, force: true });
  assert.equal(plan.status, 1);
  assert.match(plan.stdout, /codex:disable:drop/);
  assert.deepEqual(unchanged, before);
  assert.equal(apply.status, 1, apply.stderr);
  assert.equal(restore.status, 0, restore.stderr);
  assert.deepEqual(end, before);
});

test('a Claude skills directory that is itself a link to the shared folder is blocked, never emptied', () => {
  const home = mkdtempSync(join(tmpdir(), 'catalog-apply-dirlink-'));
  skill(join(home, '.agents/skills/drop'), 10);
  mkdirSync(join(home, '.claude'), { recursive: true });
  symlinkSync('../.agents/skills', join(home, '.claude/skills'));
  const actions = planCatalog({ manifest: { ...manifest, skills: { drop: manifest.skills.drop } }, home });
  const stillThere = existsSync(join(home, '.agents/skills/drop/SKILL.md'));
  rmSync(home, { recursive: true, force: true });
  assert.deepEqual(kinds(actions).filter((k) => k.startsWith('claude')), ['claude:blocked:drop']);
  assert.ok(stillThere);
});
