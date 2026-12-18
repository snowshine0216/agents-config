import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCompletionReport, STAGES } from '../../scripts/trust-loop/report.mjs';

test('G08: report keeps all 7 stages distinct and retains failed retries and missing proof', () => {
  const rep = buildCompletionReport({
    task: 'TRUST', commit: '5709be3', runId: '20261217T115954Z',
    stages: {
      quick: { status: 'PASS', detail: '5.9s' },
      full: { status: 'PASS', detail: '729 unit + 21 e2e', artifact: 'verdict.json' },
      deep: { status: 'PASS', detail: '14/14 mutants + 400 fuzz' },
      replay: { status: 'PASS', detail: 'offline replay, ¥0' },
      live: { status: 'UNPROVEN', detail: 'no live budget authorized' },
      hosted: { status: 'PENDING', detail: 'awaiting daybook-approval' },
      release: { status: 'PENDING', detail: 'not merged' },
    },
    retries: [{ attempt: 1, status: 'FAIL', reason: 'D1/D7 grader findings on cf91929' }],
    missingProof: ['live provider spend'],
  });
  assert.equal(rep.overall, 'UNPROVEN');
  for (const s of STAGES) assert.match(rep.markdown, new RegExp(`\\| ${s} \\|`));
  assert.match(rep.markdown, /Attempt 1: \*\*FAIL\*\*/);
  assert.match(rep.markdown, /live provider spend/);

  const localPass = buildCompletionReport({
    task: 'TRUST', commit: '5709be3',
    stages: { full: { status: 'PASS', detail: 'all passed' } },
  });
  assert.equal(localPass.overall, 'UNPROVEN');
});
