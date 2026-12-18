import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { digest } from '../../scripts/trust-loop/evidence.mjs';
import { runReview, REVIEWER_ADAPTERS } from '../../scripts/trust-loop/reviewer.mjs';

const unitResult = 'test_add (test_cli.Test.test_add) ... ok\n\n----------------------------------------------------------------------\nRan 1 test in 0.1s\n\nOK\n';
const commit = 'a'.repeat(40);
const goodOut = [
  'Verdict: PASS', 'Task: T1', 'Run: 20261217T120000Z', `Commit: ${commit}`, 'Independent: yes',
  '', '| Criterion | Result | Evidence |', '|---|---|---|', '| D1 | MET | unit.log |',
].join('\n');

test('G07: qualified read-only adapters bind candidate and reject self-review, missing CLI and invalid output', (t) => {
  const artifactRoot=mkdtempSync(join(tmpdir(),'trust-review-'));
  t.after(()=>rmSync(artifactRoot,{recursive:true,force:true}));
  writeFileSync(join(artifactRoot,'unit.log'),unitResult);
  const proof={approvedAdapters:['codex','claude'],artifactRoot,expectedCriteria:[{id:'D1',evidenceTypes:['unit'],checkIds:['unit.log']}],expectedChecks:['unit.log'],evidence:{task:'T1',runId:'20261217T120000Z',commit,clean:true,stage:'full',checks:[{id:'unit.log',type:'unit',status:'PASS',artifact:'unit.log',sha256:digest(unitResult)}]}};
  assert.equal(REVIEWER_ADAPTERS.codex.readOnly, true);
  assert.equal(REVIEWER_ADAPTERS.claude.readOnly, true);
  assert.equal(REVIEWER_ADAPTERS.antigravity.qualified, false);

  const ok = runReview({
    adapterId: 'codex', builderId: 'claude-builder', reviewerId: 'codex-reviewer',
    ...proof, task: 'T1', runId: '20261217T120000Z', commit, prompt: 'grade',
    which: () => true, exec: () => ({ status: 0, stdout: goodOut }),
  });
  assert.equal(ok.status, 'PASS');

  // Self-review rejected
  const self = runReview({
    adapterId: 'codex', builderId: 'same', reviewerId: 'same',
    ...proof, task: 'T1', runId: '20261217T120000Z', commit, prompt: 'grade',
    which: () => true, exec: () => ({ status: 0, stdout: goodOut }),
  });
  assert.equal(self.status, 'UNPROVEN');

  // Missing client -> UNPROVEN (no silent fallback)
  const missing = runReview({
    adapterId: 'claude', builderId: 'b', reviewerId: 'r',
    ...proof, task: 'T1', runId: '20261217T120000Z', commit, prompt: 'grade',
    which: () => false, exec: () => { throw new Error('must not exec'); },
  });
  assert.equal(missing.status, 'UNPROVEN');

  // Unqualified client (antigravity) -> UNPROVEN
  const unqual = runReview({
    adapterId: 'antigravity', builderId: 'b', reviewerId: 'r',
    ...proof, task: 'T1', runId: '20261217T120000Z', commit, prompt: 'grade',
    approvedAdapters: ['codex', 'claude', 'antigravity'], which: () => true,
  });
  assert.equal(unqual.status, 'UNPROVEN');

  // Non-binary scale in reviewer output rejected
  const badScale = runReview({
    adapterId: 'codex', builderId: 'b', reviewerId: 'r',
    ...proof, task: 'T1', runId: '20261217T120000Z', commit, prompt: 'grade',
    which: () => true, exec: () => ({ status: 0, stdout: goodOut.replace('MET', '4/5') }),
  });
  assert.equal(badScale.status, 'UNPROVEN');

  // Contradictory or trailing second verdict rejected
  for (const extra of ['\nVerdict: FAIL\n', '\nVerdict: UNPROVEN\n', '\nExtra commentary after table\n']) {
    const dup = runReview({
      adapterId: 'codex', builderId: 'b', reviewerId: 'r',
      ...proof, task: 'T1', runId: '20261217T120000Z', commit, prompt: 'grade',
      which: () => true, exec: () => ({ status: 0, stdout: goodOut + extra }),
    });
    assert.equal(dup.status, 'UNPROVEN', extra);
  }
});
