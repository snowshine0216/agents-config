import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspectAllClients } from '../../scripts/trust-loop/clients.mjs';

test('G02: client adapter inspection verifies pointers, plan-first, unrelated settings and unavailable CLIs in a disposable home', () => {
  const home = mkdtempSync(join(tmpdir(), 'agents-g02-'));
  try {
    mkdirSync(join(home, '.agents'), { recursive: true });
    mkdirSync(join(home, '.claude'), { recursive: true });
    mkdirSync(join(home, '.codex'), { recursive: true });
    writeFileSync(join(home, '.agents/AGENTS.md'), '# Shared\nPlan before substantive edits.\n');
    writeFileSync(join(home, '.claude/CLAUDE.md'), '<!-- operating-contract:start -->\n@~/.agents/AGENTS.md\n<!-- operating-contract:end -->\n');
    writeFileSync(join(home, '.claude/settings.json'), '{"theme":"dark"}');
    writeFileSync(join(home, '.codex/AGENTS.md'), 'Read docs/agents/model-routing.md\n');

    const res = inspectAllClients({ homeDir: home, which: (bin) => bin !== 'agy' });
    const byId = Object.fromEntries(res.map((r) => [r.id, r]));

    assert.equal(byId.claude.status, 'configured');
    assert.equal(byId.claude.pointsToContract, true);
    assert.equal(byId.claude.hasPlanFirst, true);
    assert.equal(byId.claude.settingsPreserved, true);

    assert.equal(byId.codex.status, 'drifted');
    assert.deepEqual(byId.codex.brokenRefs, ['docs/agents/model-routing.md']);

    assert.equal(byId.antigravity.status, 'unavailable');
    assert.equal(byId.antigravity.binaryAvailable, false);
    assert.equal(byId.gemini.bin, 'gemini');
    assert.equal(byId.gemini.binaryAvailable, true);
    assert.equal(byId.gemini.status, 'missing-entry');
  } finally { rmSync(home, { recursive: true, force: true }); }
});
