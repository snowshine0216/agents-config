import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCatalog, codexDisabled, descriptionOf, discover, validateManifest } from '../../scripts/trust-loop/skill-catalog.mjs';

const CLI = join(dirname(fileURLToPath(import.meta.url)), '../../scripts/trust-loop/skill-catalog.mjs');
const put = (path, text) => { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, text); };
const skill = (dir, desc, extra = '') => put(join(dir, 'SKILL.md'), `---\nname: x\ndescription: ${desc}\n${extra}---\nbody\n`);

// Shared: big (40), small (10), manual (manual-only), hiddenx (disabled in Codex), implicit (openai.yaml).
const fixtureHome = () => {
  const home = mkdtempSync(join(tmpdir(), 'skill-catalog-'));
  const shared = join(home, '.agents/skills');
  skill(join(shared, 'big'), 'b'.repeat(40));
  skill(join(shared, 'small'), 's'.repeat(10));
  skill(join(shared, 'manual'), 'm'.repeat(30), 'disable-model-invocation: true\n');
  put(join(shared, 'manual/agents/openai.yaml'), 'policy:\n  allow_implicit_invocation: false\n');
  skill(join(shared, 'hiddenx'), 'h'.repeat(20));
  skill(join(shared, 'implicit'), 'i'.repeat(25));
  put(join(shared, 'implicit/agents/openai.yaml'), 'policy:\n  allow_implicit_invocation: false\n');
  put(join(home, '.codex/config.toml'), [
    'model = "x"', '', '[[skills.config]]', `path = "${join(shared, 'hiddenx/SKILL.md')}"`, 'enabled = false', '',
    '[[skills.config]]', `path = "${join(shared, 'small/SKILL.md')}"`, 'enabled = true', '', '[projects."/tmp"]', 'trust_level = "trusted"', ''].join('\n'));
  mkdirSync(join(home, '.claude/skills'), { recursive: true });
  for (const n of ['big', 'manual', 'hiddenx']) symlinkSync(`../../.agents/skills/${n}`, join(home, '.claude/skills', n));
  symlinkSync('../../.agents/skills/gone', join(home, '.claude/skills/gone'));
  skill(join(home, '.claude/skills/local-only'), 'l'.repeat(99));
  return home;
};
const manifest = (over = {}) => ({
  schema: 'skill-catalog-v1', budget: 100,
  skills: {
    big: { codex: 'auto', claude: 'auto' }, small: { codex: 'auto', claude: 'hidden', reason: 'unused-90d' },
    manual: { codex: 'hidden', claude: 'hidden', reason: 'manual-only' }, hiddenx: { codex: 'hidden', claude: 'auto', reason: 'duplicate:big' },
    implicit: { codex: 'hidden', claude: 'hidden', reason: 'manual-only' }, ...over,
  },
});

test('descriptionOf reads plain, quoted and folded descriptions', () => {
  assert.equal(descriptionOf('---\nname: a\ndescription: Hello there\n---\n'), 'Hello there');
  assert.equal(descriptionOf('---\ndescription: "Quoted: yes"\n---\n'), 'Quoted: yes');
  assert.equal(descriptionOf('---\ndescription: >-\n  Line one\n  line two\nname: a\n---\n'), 'Line one line two');
  assert.equal(descriptionOf('no frontmatter'), '');
});

test('codexDisabled returns only paths with enabled = false and ignores other sections', () => {
  const toml = '[[skills.config]]\npath = "/a/SKILL.md"\nenabled = false\n\n[[skills.config]]\npath = "/b/SKILL.md"\nenabled = true\n\n[x]\npath = "/c/SKILL.md"\nenabled = false\n';
  assert.deepEqual([...codexDisabled(toml)], ['/a/SKILL.md']);
});

test('discover applies each client\'s own visibility rules', () => {
  const home = fixtureHome();
  const seen = discover({ home });
  rmSync(home, { recursive: true, force: true });
  assert.deepEqual(seen.codex.map((s) => s.name), ['big', 'small']);
  assert.deepEqual(seen.claude.map((s) => s.name), ['big', 'hiddenx']);
  assert.equal(seen.codex.find((s) => s.name === 'big').chars, 40);
});

test('checkCatalog passes a matching manifest within budget', () => {
  const home = fixtureHome();
  const report = checkCatalog({ manifest: manifest(), visible: discover({ home }) });
  rmSync(home, { recursive: true, force: true });
  assert.equal(report.ok, true, JSON.stringify(report));
  assert.equal(report.clients.codex.chars, 50);
  assert.equal(report.clients.claude.chars, 60);
});

test('checkCatalog reports over budget, should-hide, unlisted and missing drift', () => {
  const home = fixtureHome();
  const m = manifest({ hiddenx: { codex: 'hidden', claude: 'hidden', reason: 'duplicate:big' }, implicit: { codex: 'auto', claude: 'hidden', reason: 'x' } });
  delete m.skills.small;
  const report = checkCatalog({ manifest: { ...m, budget: 45 }, visible: discover({ home }) });
  rmSync(home, { recursive: true, force: true });
  assert.equal(report.ok, false);
  assert.deepEqual(report.clients.codex.drift, [{ name: 'implicit', problem: 'missing' }, { name: 'small', problem: 'unlisted' }]);
  assert.deepEqual(report.clients.claude.drift, [{ name: 'hiddenx', problem: 'should-hide' }]);
  assert.equal(report.clients.codex.over, 5);
  assert.equal(report.clients.claude.over, 15);
  assert.deepEqual(report.clients.claude.largest.map((s) => s.name), ['big', 'hiddenx']);
});

test('validateManifest rejects bad states, a missing reason and a bad budget', () => {
  assert.deepEqual(validateManifest(manifest()), []);
  assert.ok(validateManifest({ ...manifest(), budget: 0 }).length);
  assert.ok(validateManifest(manifest({ big: { codex: 'on', claude: 'auto' } })).length);
  assert.ok(validateManifest(manifest({ big: { codex: 'hidden', claude: 'auto' } })).some((p) => /reason/.test(p)));
});

test('CLI --check exits 0 when the live catalog matches, 1 on drift and 2 on an invalid manifest', () => {
  const home = fixtureHome();
  const write = (m) => { put(join(home, 'catalog.json'), JSON.stringify(m)); return join(home, 'catalog.json'); };
  const run = (file) => spawnSync(process.execPath, [CLI, '--check', '--home', home, '--manifest', file], { encoding: 'utf8' });
  const good = run(write(manifest()));
  const drift = run(write({ ...manifest(), budget: 10 }));
  const bad = run(write({ ...manifest(), schema: 'nope' }));
  rmSync(home, { recursive: true, force: true });
  assert.equal(good.status, 0, good.stdout + good.stderr);
  assert.equal(drift.status, 1);
  assert.match(drift.stdout, /"over"/);
  assert.equal(bad.status, 2);
});

test('the committed manifest validates with the approved 13,500-character budget', async () => {
  const { readFileSync } = await import('node:fs');
  const m = JSON.parse(readFileSync(join(dirname(CLI), '../../docs/agents/skill-catalog.json'), 'utf8'));
  assert.deepEqual(validateManifest(m), []);
  assert.equal(m.budget, 13500);
});
