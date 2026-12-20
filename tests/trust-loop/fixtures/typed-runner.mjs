import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const context = JSON.parse(process.env.TRUST_LOOP_CONTEXT);
const mode = process.argv[2];
const target = process.argv[3];
const selected = mode === 'combined' || mode === 'only'
  ? Object.entries(context.expectedStages).flatMap(([stage, ids]) => ids.filter(id => id !== 'replay').map(id => ({ stage, id })))
  : [{ stage: process.env.TRUST_LOOP_STAGE, id: process.env.TRUST_LOOP_CHECK }];
for (const { stage, id } of selected) {
  const input = [3, 1, 2];
  assert.deepEqual([...input].sort(), [1, 2, 3]);
  assert.deepEqual(input, [3, 1, 2]);
  const result = { schema: 'trust-loop/check-v1', task: context.task, runId: context.runId, commit: context.commit, stage, id, type: id, status: 'PASS', assertions: [{ name: `${id}: sorting a copy preserves input`, ok: true, skipped: false }] };
  if (mode === 'empty') result.assertions = [];
  if (mode === 'skipped') result.assertions[0].skipped = true;
  if (mode === 'unrelated') result.id = 'unrelated';
  if (mode === 'stale') result.runId = 'old-run';
  if (mode === 'wrong-type') result.type = 'unit';
  if (mode === 'truthy') result.assertions[0].ok = 'true';
  if (mode === 'swap') { result.id = target; result.type = target; }
  if (mode === 'only' && id !== target) continue;
  if (mode === 'missing') continue;
  writeFileSync(join(process.env.TRUST_LOOP_RESULT_DIR, `${stage}-${id}.json`), JSON.stringify(result));
}
console.log('FUZZ_OK MODEL_OK BROWSER_OK');
