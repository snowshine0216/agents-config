import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

test('complete stage-done suite is self-contained under an empty home', () => {
  const isolatedRoot = mkdtempSync(path.join(os.tmpdir(), 'stage-done-isolated-'));
  const emptyHome = mkdtempSync(path.join(os.tmpdir(), 'stage-done-home-'));
  try {
    cpSync(repoRoot, isolatedRoot, {
      recursive: true,
      filter: (source) => !['.git', '__pycache__', '.pytest_cache'].includes(path.basename(source)),
    });
    const testsRoot = path.join(isolatedRoot, 'skills/stage-done/tests');
    const suite = readdirSync(testsRoot)
      .filter((name) => name.endsWith('.test.mjs') && name !== 'self-containment.test.mjs')
      .map((name) => path.join(testsRoot, name));
    const environment = { ...process.env, HOME: emptyHome };
    delete environment.STAGE_DONE_GLOBAL_AGENTS_PATH;
    delete environment.NODE_TEST_CONTEXT;
    const isolated = spawnSync(process.execPath, ['--test', ...suite], {
      cwd: isolatedRoot,
      encoding: 'utf8',
      env: environment,
    });
    assert.equal(isolated.status, 0, `${isolated.stdout}\n${isolated.stderr}`);

    const missingPath = path.join(emptyHome, 'missing-agents.md');
    assert.equal(existsSync(missingPath), false);
    const missingGlobal = spawnSync(
      process.execPath,
      ['--test', path.join(testsRoot, 'persistent-checkout-routing.test.mjs')],
      {
        cwd: isolatedRoot,
        encoding: 'utf8',
        env: { ...environment, STAGE_DONE_GLOBAL_AGENTS_PATH: missingPath },
      },
    );
    assert.notEqual(
      missingGlobal.status,
      0,
      `an injected missing external dependency must fail closed\n${missingGlobal.stdout}\n${missingGlobal.stderr}`,
    );
  } finally {
    rmSync(isolatedRoot, { recursive: true, force: true });
    rmSync(emptyHome, { recursive: true, force: true });
  }
});
