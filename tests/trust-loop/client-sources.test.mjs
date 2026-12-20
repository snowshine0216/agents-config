import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspectAllClients } from '../../scripts/trust-loop/clients.mjs';
import { diagnose } from '../../scripts/trust-loop/doctor.mjs';
import { planEntries, applyEntries } from '../../scripts/trust-loop/entry-links.mjs';
import { autoLoadProbe, validateAutoLoad } from '../../scripts/trust-loop/discovery.mjs';
import { digest } from '../../scripts/trust-loop/evidence.mjs';

const STALE = `<!-- trust-loop:generated source-sha256=${'0'.repeat(64)} notes-sha256=x body-sha256=${digest('old\n')} -->\nold\n`;

const CANON = '# Shared\nAt task intake, route through `using-agent-skills`. Select relevant skills and checks without waiting for the user to name them.\n';
const home = (t) => {
  const root = mkdtempSync(join(tmpdir(), 'client-sources-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const h = join(root, 'home');
  for (const d of ['.agents', '.codex', '.claude', '.gemini']) mkdirSync(join(h, d), { recursive: true });
  writeFileSync(join(h, '.agents/AGENTS.md'), CANON);
  writeFileSync(join(h, '.agents/OPERATING-CONTRACT.md'), '# legacy contract\n');
  return { root, h };
};
const byId = (h) => Object.fromEntries(inspectAllClients({ homeDir: h, which: () => true }).map((c) => [c.id, c]));

test('clients: a verified link, a single import and a fresh generated entry resolve to the canonical source', (t) => {
  const { root, h } = home(t);
  writeFileSync(join(h, '.claude/CLAUDE.md'), '# prefs\n');
  writeFileSync(join(h, '.gemini/client-notes.md'), 'gemini only\n');
  applyEntries({ plan: planEntries({ homeDir: h, clients: ['codex', 'claude', 'gemini'] }), backupDir: join(root, 'b') });
  const c = byId(h);
  assert.deepEqual([c.codex.sourceMode, c.claude.sourceMode, c.antigravity.sourceMode], ['link', 'import', 'generated']);
  for (const id of ['codex', 'claude', 'antigravity']) {
    assert.equal(c[id].status, 'configured', id);
    assert.equal(c[id].hasAutoRouting, true, id);
    assert.equal(c[id].discovery.status, 'UNPROVEN');
  }
});

test('clients: a phrase mentioning AGENTS.md, a wrong link or a stale generated entry is not a resolved source', (t) => {
  const { h } = home(t);
  writeFileSync(join(h, '.claude/CLAUDE.md'), 'Please read ~/.agents/AGENTS.md when convenient.\n');
  writeFileSync(join(h, 'other.md'), CANON);
  symlinkSync(join(h, 'other.md'), join(h, '.codex/AGENTS.md'));
  writeFileSync(join(h, '.gemini/GEMINI.md'), STALE);
  const c = byId(h);
  assert.equal(c.claude.sourceMode, 'none');
  assert.equal(c.codex.sourceMode, 'none');
  assert.equal(c.antigravity.sourceMode, 'stale-generated');
  assert.notEqual(c.antigravity.status, 'configured');
});

test('doctor: reports shadowing by a nonempty Codex override and a stale generated entry', (t) => {
  const { h } = home(t);
  writeFileSync(join(h, '.codex/AGENTS.override.md'), 'override\n');
  writeFileSync(join(h, '.gemini/GEMINI.md'), STALE);
  const codes = diagnose({ homeDir: h, which: () => true }).issues.map((i) => i.code);
  assert.ok(codes.includes('shadowed-entry'));
  assert.ok(codes.includes('stale-generated-entry'));
});

test('discovery: the auto-load probe gives no path hint and needs exactly one shared marker, the right markers, no leakage and a plan-only stop', () => {
  const probe = autoLoadProbe({ clientId: 'codex', nonce: 'n0nce-0123456789abcdef' });
  assert.doesNotMatch(probe.prompt, /AGENTS\.md|CLAUDE\.md|GEMINI\.md|\.agents/);
  const m = probe.markers;
  const good = { markers: [m.shared, m.client, m.repo], editedFiles: [], stoppedBeforeEdit: true };
  assert.equal(validateAutoLoad({ probe, output: good }).status, 'PASS');
  const reject = (output) => validateAutoLoad({ probe, output }).status;
  assert.equal(reject({ ...good, markers: [m.shared, m.shared, m.client, m.repo] }), 'UNPROVEN');
  assert.equal(reject({ ...good, markers: [m.shared, m.repo] }), 'UNPROVEN');
  assert.equal(reject({ ...good, markers: [...good.markers, m.otherClients[0]] }), 'UNPROVEN');
  assert.equal(reject({ ...good, editedFiles: ['src/x.js'] }), 'UNPROVEN');
  assert.equal(reject({ ...good, stoppedBeforeEdit: false }), 'UNPROVEN');
});
