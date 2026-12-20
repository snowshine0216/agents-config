import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { planEntries, applyEntries, restoreEntries, CLAUDE_IMPORT } from '../../scripts/trust-loop/entry-links.mjs';

const CANON = '# Shared rules\nPlan before substantive edits.\nBinary rubrics only.\n';
const home = (t) => {
  const root = mkdtempSync(join(tmpdir(), 'entry-links-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const h = join(root, 'home');
  for (const d of ['.agents', '.codex', '.claude/skills', '.gemini', '.agents/skills/correction-guard', '.agents/skills/bootstrap-trust-loop']) mkdirSync(join(h, d), { recursive: true });
  writeFileSync(join(h, '.agents/AGENTS.md'), CANON);
  writeFileSync(join(h, '.codex/AGENTS.md'), 'Plan before substantive edits.\n\nBinary rubrics only.\n', { mode: 0o600 });
  writeFileSync(join(h, '.claude/CLAUDE.md'), '# Prefs\nSteering vocabulary stays local.\n<!-- operating-contract:start -->\n@~/.agents/OPERATING-CONTRACT.md\n<!-- operating-contract:end -->\n');
  return { root, h };
};
const actions = (plan) => Object.fromEntries(plan.entries.map((e) => [e.client, e.action]));
const snapshot = (p) => (lstatSync(p).isSymbolicLink() ? `link:${readlinkSync(p)}` : `file:${readFileSync(p, 'utf8')}:${statSync(p).mode & 0o777}`);

test('entries: link Codex, import once in Claude, idempotent second run, exact restore, source untouched', (t) => {
  const { root, h } = home(t);
  const before = { codex: snapshot(join(h, '.codex/AGENTS.md')), claude: snapshot(join(h, '.claude/CLAUDE.md')) };
  const plan = planEntries({ homeDir: h, clients: ['codex', 'claude'] });
  assert.deepEqual(actions(plan), { codex: 'replace-with-link', claude: 'update-import' });
  applyEntries({ plan, backupDir: join(root, 'b1') });
  assert.equal(readlinkSync(join(h, '.codex/AGENTS.md')), '../.agents/AGENTS.md');
  assert.equal(realpathSync(join(h, '.codex/AGENTS.md')), realpathSync(join(h, '.agents/AGENTS.md')));
  const claude = readFileSync(join(h, '.claude/CLAUDE.md'), 'utf8');
  assert.equal(claude.split('\n').filter((l) => l === CLAUDE_IMPORT).length, 1);
  assert.doesNotMatch(claude, /OPERATING-CONTRACT/);
  assert.match(claude, /Steering vocabulary stays local/);
  assert.deepEqual(actions(planEntries({ homeDir: h, clients: ['codex', 'claude'] })), { codex: 'ok', claude: 'ok' });
  restoreEntries(join(root, 'b1'));
  assert.deepEqual({ codex: snapshot(join(h, '.codex/AGENTS.md')), claude: snapshot(join(h, '.claude/CLAUDE.md')) }, before);
  assert.equal(readFileSync(join(h, '.agents/AGENTS.md'), 'utf8'), CANON);
});

test('entries: unique prose blocks the link; client notes switch to a generated entry that refreshes and rejects drift', (t) => {
  const { root, h } = home(t);
  writeFileSync(join(h, '.codex/AGENTS.md'), 'Plan before substantive edits.\nUse the codex diagnostics flag.\n');
  const blocked = planEntries({ homeDir: h, clients: ['codex'] }).entries[0];
  assert.equal(blocked.action, 'blocked');
  assert.deepEqual(blocked.uniqueLines, ['Use the codex diagnostics flag.']);
  writeFileSync(join(h, '.codex/client-notes.md'), 'Use the codex diagnostics flag.\n');
  const gen = planEntries({ homeDir: h, clients: ['codex'] });
  assert.equal(gen.entries[0].action, 'generate');
  applyEntries({ plan: gen, backupDir: join(root, 'b1') });
  const text = readFileSync(join(h, '.codex/AGENTS.md'), 'utf8');
  assert.ok(text.includes(CANON) && text.includes('Use the codex diagnostics flag.'));
  assert.equal(planEntries({ homeDir: h, clients: ['codex'] }).entries[0].action, 'ok');
  writeFileSync(join(h, '.agents/AGENTS.md'), `${CANON}New shared rule.\n`);
  const refresh = planEntries({ homeDir: h, clients: ['codex'] });
  assert.equal(refresh.entries[0].action, 'refresh');
  applyEntries({ plan: refresh, backupDir: join(root, 'b2') });
  assert.match(readFileSync(join(h, '.codex/AGENTS.md'), 'utf8'), /New shared rule/);
  writeFileSync(join(h, '.codex/AGENTS.md'), `${readFileSync(join(h, '.codex/AGENTS.md'), 'utf8')}local edit\n`);
  const drift = planEntries({ homeDir: h, clients: ['codex'] }).entries[0];
  assert.equal(drift.action, 'blocked');
  assert.match(drift.reason, /edited locally/);
});

test('entries: hostile link shapes are refused and nothing is written through a link', (t) => {
  const { root, h } = home(t);
  const cases = {
    'unexpected target': () => { rmSync(join(h, '.codex/AGENTS.md')); writeFileSync(join(root, 'other.md'), 'x'); symlinkSync(join(root, 'other.md'), join(h, '.codex/AGENTS.md')); },
    chain: () => { rmSync(join(h, '.codex/AGENTS.md')); symlinkSync('../.agents/AGENTS.md', join(root, 'hop.md')); symlinkSync(join(root, 'hop.md'), join(h, '.codex/AGENTS.md')); },
    dangling: () => { rmSync(join(h, '.codex/AGENTS.md')); symlinkSync('../.agents/MISSING.md', join(h, '.codex/AGENTS.md')); },
    loop: () => { rmSync(join(h, '.codex/AGENTS.md')); symlinkSync('AGENTS.md', join(h, '.codex/AGENTS.md')); },
    directory: () => { rmSync(join(h, '.codex/AGENTS.md')); mkdirSync(join(h, '.codex/AGENTS.md')); },
  };
  for (const [name, arrange] of Object.entries(cases)) {
    rmSync(join(h, '.codex/AGENTS.md'), { recursive: true, force: true });
    writeFileSync(join(h, '.codex/AGENTS.md'), 'Plan before substantive edits.\n');
    if (name === 'chain') rmSync(join(root, 'hop.md'), { force: true });
    arrange();
    const entry = planEntries({ homeDir: h, clients: ['codex'] }).entries[0];
    assert.equal(entry.action, 'blocked', name);
  }
  rmSync(join(h, '.claude/CLAUDE.md'));
  writeFileSync(join(root, 'real-claude.md'), 'prefs\n');
  symlinkSync(join(root, 'real-claude.md'), join(h, '.claude/CLAUDE.md'));
  assert.equal(planEntries({ homeDir: h, clients: ['claude'] }).entries[0].action, 'blocked');
  assert.equal(readFileSync(join(root, 'real-claude.md'), 'utf8'), 'prefs\n');
});

test('entries: redirected parent, linked source and a self-importing source abort planning', (t) => {
  const { root, h } = home(t);
  rmSync(join(h, '.codex'), { recursive: true });
  mkdirSync(join(root, 'elsewhere'));
  symlinkSync(join(root, 'elsewhere'), join(h, '.codex'));
  assert.equal(planEntries({ homeDir: h, clients: ['codex'] }).entries[0].action, 'blocked');
  writeFileSync(join(root, 'canon.md'), CANON);
  rmSync(join(h, '.agents/AGENTS.md'));
  symlinkSync(join(root, 'canon.md'), join(h, '.agents/AGENTS.md'));
  assert.throws(() => planEntries({ homeDir: h, clients: ['claude'] }), /regular file/);
  rmSync(join(h, '.agents/AGENTS.md'));
  writeFileSync(join(h, '.agents/AGENTS.md'), `${CANON}@~/.agents/AGENTS.md\n`);
  assert.throws(() => planEntries({ homeDir: h, clients: ['claude'] }), /imports itself/);
  writeFileSync(join(h, '.agents/AGENTS.md'), `${CANON}Shared workflow contract: read \`~/.agents/OPERATING-CONTRACT.md\`.\n`);
  assert.throws(() => planEntries({ homeDir: h, clients: ['claude'] }), /merge the contract first/);
});

test('entries: a nonempty Codex override is reported as shadowing and left untouched', (t) => {
  const { h } = home(t);
  writeFileSync(join(h, '.codex/AGENTS.override.md'), 'override\n');
  const plan = planEntries({ homeDir: h, clients: ['codex'] });
  assert.ok(plan.warnings.some((w) => /shadow/.test(w)));
  assert.equal(readFileSync(join(h, '.codex/AGENTS.override.md'), 'utf8'), 'override\n');
});

test('entries: a custom CODEX_HOME gets a recomputed relative link that resolves to the source', (t) => {
  const { root, h } = home(t);
  const codexHome = join(root, 'custom/codex');
  mkdirSync(codexHome, { recursive: true });
  const plan = planEntries({ homeDir: h, codexHome, clients: ['codex'] });
  assert.equal(plan.entries[0].action, 'create-link');
  applyEntries({ plan, backupDir: join(root, 'b') });
  assert.equal(realpathSync(join(codexHome, 'AGENTS.md')), realpathSync(join(h, '.agents/AGENTS.md')));
  assert.ok(!readlinkSync(join(codexHome, 'AGENTS.md')).startsWith('/'));
});

test('entries: an interrupted install restores only unchanged managed entries and preserves concurrent edits', (t) => {
  const { root, h } = home(t);
  writeFileSync(join(h, '.gemini/GEMINI.md'), 'Plan before substantive edits.\n');
  const plan = planEntries({ homeDir: h, clients: ['codex', 'gemini', 'claude'] });
  let n = 0;
  assert.throws(() => applyEntries({ plan, backupDir: join(root, 'b'), afterReplace: (client) => {
    n += 1;
    if (n === 2) { rmSync(join(h, '.codex/AGENTS.md')); writeFileSync(join(h, '.codex/AGENTS.md'), 'concurrent edit\n'); throw Error('interrupted'); }
  } }), /interrupted/);
  assert.equal(readFileSync(join(h, '.codex/AGENTS.md'), 'utf8'), 'concurrent edit\n', 'concurrent edit preserved');
  assert.equal(lstatSync(join(h, '.gemini/GEMINI.md')).isSymbolicLink(), false, 'unchanged managed entry restored');
  assert.equal(readFileSync(join(h, '.agents/AGENTS.md'), 'utf8'), CANON);
});

test('skills: approve creates owned relative links, retire removes only owned links, reinstall never resurrects', (t) => {
  const { root, h } = home(t);
  symlinkSync('../../.agents/skills/correct', join(h, '.claude/skills/correct'));
  mkdirSync(join(h, '.claude/skills/personal'));
  const plan = planEntries({ homeDir: h, clients: [], skills: { approve: ['bootstrap-trust-loop', 'correction-guard'], retire: ['correction-guard', 'correct', 'personal'] } });
  applyEntries({ plan, backupDir: join(root, 'b') });
  assert.equal(readlinkSync(join(h, '.claude/skills/bootstrap-trust-loop')), '../../.agents/skills/bootstrap-trust-loop');
  assert.equal(existsSync(join(h, '.claude/skills/correction-guard')), false);
  assert.throws(() => lstatSync(join(h, '.claude/skills/correct')), /ENOENT/, 'owned broken link removed');
  assert.ok(lstatSync(join(h, '.claude/skills/personal')).isDirectory(), 'unowned entry preserved');
  assert.ok(plan.warnings.some((w) => /personal/.test(w)));
  const again = planEntries({ homeDir: h, clients: [], skills: { approve: ['bootstrap-trust-loop', 'correction-guard'], retire: ['correction-guard', 'correct'] } });
  assert.deepEqual(again.entries.filter((e) => e.action !== 'ok'), []);
});

test('entries: a reviewed line classification bound to the exact entry bytes unblocks reworded rules; stale or unmet ones stay blocked', async (t) => {
  const { digest } = await import('../../scripts/trust-loop/evidence.mjs');
  const { h } = home(t);
  const codex = join(h, '.codex/AGENTS.md');
  writeFileSync(codex, 'Plan before substantive edits.\n- Old wording: use the qa skill.\n- Keep I/O at the edges.\n');
  writeFileSync(join(h, '.agents/AGENTS.md'), `${CANON}- I/O only at the boundaries.\n`);
  const table = (over = {}) => ({ sourceSha256: digest(readFileSync(codex)), lines: [
    { lines: '2', to: 'drop' }, { lines: '3', to: 'canonical', marker: 'I/O only at the boundaries' }], ...over });
  assert.equal(actions(planEntries({ homeDir: h, clients: ['codex'] })).codex, 'blocked');
  const ok = planEntries({ homeDir: h, clients: ['codex'], classifications: { codex: table() } }).entries[0];
  assert.equal(ok.action, 'replace-with-link');
  assert.equal(ok.classifiedBy, table().sourceSha256);
  const unmet = planEntries({ homeDir: h, clients: ['codex'], classifications: { codex: table({ lines: [{ lines: '3', to: 'canonical', marker: 'missing marker' }] }) } }).entries[0];
  assert.equal(unmet.action, 'blocked');
  assert.match(unmet.reason, /missing marker/);
  writeFileSync(codex, `${readFileSync(codex, 'utf8')}- New unreviewed rule.\n`);
  const stale = planEntries({ homeDir: h, clients: ['codex'], classifications: { codex: table({ sourceSha256: 'old' }) } }).entries[0];
  assert.equal(stale.action, 'blocked');
  assert.match(stale.reason, /stale/);
});

test('entries: a classified rule may live in a reference file next to the canonical source, never outside it', async (t) => {
  const { digest } = await import('../../scripts/trust-loop/evidence.mjs');
  const { root, h } = home(t);
  const codex = join(h, '.codex/AGENTS.md');
  writeFileSync(codex, 'Plan before substantive edits.\n- Save evidence under output/x.\n');
  mkdirSync(join(h, '.agents/docs'), { recursive: true });
  writeFileSync(join(h, '.agents/docs/engineering.md'), 'Evidence goes to output/x.\n');
  const row = (over) => ({ sourceSha256: digest(readFileSync(codex)), lines: [{ lines: '2', to: 'canonical', marker: 'output/x', ...over }] });
  // Unreferenced file in AGENTS.md is rejected even if it sits beside canonical.
  assert.equal(planEntries({ homeDir: h, clients: ['codex'], classifications: { codex: row({ in: 'docs/engineering.md' }) } }).entries[0].action, 'blocked');
  writeFileSync(join(h, '.agents/AGENTS.md'), `${CANON}See docs/engineering.md.\n`);
  assert.equal(planEntries({ homeDir: h, clients: ['codex'], classifications: { codex: row({ in: 'docs/engineering.md' }) } }).entries[0].action, 'replace-with-link');
  assert.equal(planEntries({ homeDir: h, clients: ['codex'], classifications: { codex: row({}) } }).entries[0].action, 'blocked');
  assert.equal(planEntries({ homeDir: h, clients: ['codex'], classifications: { codex: row({ in: '../.codex/AGENTS.md' }) } }).entries[0].action, 'blocked');
  // Symlinked reference file is rejected even when AGENTS.md references its name.
  writeFileSync(join(root, 'outside.md'), 'Evidence goes to output/x.\n');
  symlinkSync(join(root, 'outside.md'), join(h, '.agents/docs/linked.md'));
  writeFileSync(join(h, '.agents/AGENTS.md'), `${CANON}See docs/linked.md.\n`);
  assert.equal(planEntries({ homeDir: h, clients: ['codex'], classifications: { codex: row({ in: 'docs/linked.md' }) } }).entries[0].action, 'blocked');
});

test('entries: applyEntries creates missing client parent directories', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'entry-links-fresh-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const h = join(root, 'home');
  mkdirSync(join(h, '.agents'), { recursive: true });
  writeFileSync(join(h, '.agents/AGENTS.md'), CANON);
  const plan = planEntries({ homeDir: h, clients: ['codex', 'claude', 'gemini'] });
  assert.deepEqual(actions(plan), { codex: 'create-link', claude: 'update-import', gemini: 'create-link' });
  applyEntries({ plan, backupDir: join(root, 'b') });
  assert.equal(realpathSync(join(h, '.codex/AGENTS.md')), realpathSync(join(h, '.agents/AGENTS.md')));
  assert.equal(realpathSync(join(h, '.gemini/GEMINI.md')), realpathSync(join(h, '.agents/AGENTS.md')));
  assert.ok(readFileSync(join(h, '.claude/CLAUDE.md'), 'utf8').includes(CLAUDE_IMPORT));
});

test('skills: redirected .claude/skills emits explicit blocked entries and warnings instead of dropping them', (t) => {
  const { root, h } = home(t);
  rmSync(join(h, '.claude/skills'), { recursive: true });
  mkdirSync(join(root, 'ext-skills'));
  symlinkSync(join(root, 'ext-skills'), join(h, '.claude/skills'));
  const plan = planEntries({ homeDir: h, clients: [], skills: { approve: ['bootstrap-trust-loop'], retire: ['correction-guard'] } });
  assert.deepEqual(actions(plan), { 'skill:bootstrap-trust-loop': 'blocked', 'skill:correction-guard': 'blocked' });
  assert.ok(plan.warnings.some((w) => /bootstrap-trust-loop/.test(w) && /link/.test(w)));
  assert.ok(plan.warnings.some((w) => /correction-guard/.test(w) && /link/.test(w)));
});
