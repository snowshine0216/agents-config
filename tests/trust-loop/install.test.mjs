import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, symlinkSync, readlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { installGlobal, restoreBackup } from '../../scripts/trust-loop/install.mjs';
import { diagnose } from '../../scripts/trust-loop/doctor.mjs';

test('G09 / Checkpoint 4a: install updates pointers safely, passes doctor, is idempotent and restores exact originals', () => {
  const root = mkdtempSync(join(tmpdir(), 'agents-g09-'));
  const home = join(root, 'home');
  const backup = join(root, 'backup');
  try {
    mkdirSync(join(home, '.agents/skills/bootstrap-trust-loop'), { recursive: true });
    mkdirSync(join(home, '.claude/skills'), { recursive: true });
    mkdirSync(join(home, '.codex'), { recursive: true });
    mkdirSync(join(home, '.gemini'), { recursive: true });
    writeFileSync(join(home, '.agents/OPERATING-CONTRACT.md'), '# Contract\n');
    const origAgents = '# Agent workflow\nKeep custom text.\n';
    const origClaude = '# Operating Contract — Snow\nKeep personal prefs.\n';
    const origCodex = '# AGENTS.md\nKeep codex rules.\n<!-- matt-model-routing:start -->\nRead docs/agents/model-routing.md\n<!-- matt-model-routing:end -->\n';
    writeFileSync(join(home, '.agents/AGENTS.md'), origAgents);
    writeFileSync(join(home, '.claude/CLAUDE.md'), origClaude);
    writeFileSync(join(home, '.claude/settings.json'), '{"keep":true}');
    writeFileSync(join(home, '.codex/AGENTS.md'), origCodex);

    // Dry-run changes nothing
    const dry = installGlobal({ homeDir: home, backupDir: backup, dryRun: true });
    assert.deepEqual(dry.changes, ['.claude/CLAUDE.md', '.codex/AGENTS.md', '.gemini/GEMINI.md'], 'three managed entries; retired skill links are never created');
    assert.equal(existsSync(join(home, '.gemini/GEMINI.md')), false);

    // Apply
    const applied = installGlobal({ homeDir: home, backupDir: backup, dryRun: false });
    assert.ok(applied.changes.includes('.codex/AGENTS.md'));
    assert.equal(readFileSync(join(home, '.claude/settings.json'), 'utf8'), '{"keep":true}');
    const claudeAfter = readFileSync(join(home, '.claude/CLAUDE.md'), 'utf8');
    assert.match(claudeAfter, /Keep personal prefs/);
    assert.match(claudeAfter, /^@~\/\.agents\/AGENTS\.md$/m);
    for (const rel of ['.claude/CLAUDE.md', '.codex/AGENTS.md', '.gemini/GEMINI.md']) assert.doesNotMatch(readFileSync(join(home, rel), 'utf8'), /OPERATING-CONTRACT/, `${rel} still points at the retired contract`);
    assert.doesNotMatch(readFileSync(join(home, '.codex/AGENTS.md'), 'utf8'), /model-routing\.md/);
    assert.equal(readFileSync(join(home, '.agents/AGENTS.md'), 'utf8'), origAgents, 'the canonical source is never written by the installer');
    assert.equal(applied.changes.includes('.agents/AGENTS.md'), false);
    assert.equal(diagnose({ homeDir: home, which: () => true }).ok, true);

    // Idempotent second run
    const second = installGlobal({ homeDir: home, backupDir: join(root, 'b2'), dryRun: false });
    assert.deepEqual(second.changes, []);

    // Rollback restores exact byte-for-byte originals
    restoreBackup(backup);
    assert.equal(readFileSync(join(home, '.agents/AGENTS.md'), 'utf8'), origAgents);
    assert.equal(readFileSync(join(home, '.claude/CLAUDE.md'), 'utf8'), origClaude);
    assert.equal(readFileSync(join(home, '.codex/AGENTS.md'), 'utf8'), origCodex);
    assert.equal(existsSync(join(home, '.gemini/GEMINI.md')), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('install leaves an entry that already links to the canonical AGENTS.md untouched', () => {
  const root = mkdtempSync(join(tmpdir(), 'agents-linked-'));
  const home = join(root, 'home');
  try {
    for (const d of ['.agents', '.claude/skills', '.codex', '.gemini']) mkdirSync(join(home, d), { recursive: true });
    writeFileSync(join(home, '.agents/AGENTS.md'), '# Shared\n');
    symlinkSync('../.agents/AGENTS.md', join(home, '.codex/AGENTS.md'));
    writeFileSync(join(home, '.claude/CLAUDE.md'), '# Prefs\n<!-- operating-contract:start -->\n@~/.agents/AGENTS.md\n<!-- operating-contract:end -->\n');
    const applied = installGlobal({ homeDir: home, backupDir: join(root, 'b'), dryRun: false });
    assert.deepEqual(applied.changes, ['.gemini/GEMINI.md']);
    assert.equal(readlinkSync(join(home, '.codex/AGENTS.md')), '../.agents/AGENTS.md');
  } finally { rmSync(root, { recursive: true, force: true }); }
});
