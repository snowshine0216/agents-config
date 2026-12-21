// Pilot evidence controls: malformed results emitted by the native runner before the receipt is hashed,
// plus a separate post-run tamper control that isolates receipt integrity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFileSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { commitRepo, writeRepoFiles } from './fixtures/python-orders.mjs';
import { DECODE_VARIANTS } from './fixtures/python-orders-app.mjs';
import { changedRepo, cli, failedObligations, findResult, runArgs, runThenVerify, withSandbox } from './fixtures/pilot-harness.mjs';

const generated = (fault, witness) => test(`native runner emits ${fault}: verdict names the missing witness`, () => withSandbox('py-pilot-fault-', ({ home, repo, out }) => {
  const { base } = changedRepo(repo, (layout) => ({ [layout.decodePath]: `${DECODE_VARIANTS.ok}# c\n`, 'scripts/fault.txt': `${fault}\n` }));
  const { run, verdict } = runThenVerify(home, runArgs(repo, base, 'P2', 'f1', out));
  assert.equal(run.code, 0, 'the native commands themselves succeed; the evidence is what is malformed');
  assert.equal(verdict.code, 2);
  const hit = failedObligations(verdict).find((o) => o.rule === witness.rule && o.id === witness.id);
  assert.ok(hit, JSON.stringify(failedObligations(verdict)));
  assert.match(hit.detail, witness.detail);
}));

generated('fuzz-missing', { rule: 'check.classes', id: 'fuzz', detail: /no typed fuzz result/ });
generated('fuzz-empty', { rule: 'check.classes', id: 'fuzz', detail: /zero cases/ });
generated('fuzz-empty', { rule: 'behavior.proof', id: 'decode.rejects-malformed', detail: /orders\.decode\.fuzz/ });
generated('drop-dedup', { rule: 'impact.coverage', id: 'submit.dedup-retry', detail: /orders\.submit\.dedup-on-lost-ack/ });

test('native runner emits a fuzz result labelled as property: the class mismatch is reported', () => withSandbox('py-pilot-swap-', ({ home, repo, out }) => {
  const { base } = changedRepo(repo, (layout) => ({ [layout.decodePath]: `${DECODE_VARIANTS.ok}# c\n`, 'scripts/fault.txt': 'fuzz-as-property\n' }));
  const { verdict } = runThenVerify(home, runArgs(repo, base, 'P2', 'f2', out));
  assert.equal(verdict.code, 2);
  assert.ok(verdict.json.mismatches.some((m) => /deep-fuzz\.json: unexpected check class property/.test(m)), verdict.json.mismatches.join('|'));
}));

for (const [name, tamper] of [['deleting', (file) => rmSync(file)], ['replacing', (file) => copyFileSync(file.replace('fuzz/deep-fuzz', 'property/deep-property'), file)]]) {
  test(`post-run tamper control: ${name} a recorded result breaks receipt integrity`, () => withSandbox('py-pilot-receipt-', ({ home, repo, out }) => {
    const { base } = changedRepo(repo, (layout) => ({ [layout.decodePath]: `${DECODE_VARIANTS.ok}# c\n` }));
    const args = runArgs(repo, base, 'P2', 'r1', out);
    assert.equal(runThenVerify(home, args).verdict.code, 0);
    tamper(findResult(out, 'r1', 'fuzz', 'deep-fuzz.json'));
    const after = cli(home, 'verify', ...args);
    assert.equal(after.code, 2);
    assert.ok(after.json.mismatches.some((m) => /changed or removed after the run/.test(m)), after.json.mismatches.join('|'));
  }));
}

test('a gate whose dedup assertion was replaced by a comment-only marker fails', () => withSandbox('py-pilot-comment-gate-', ({ home, repo, out }) => {
  const { base } = changedRepo(repo, (layout) => ({ [layout.retryPolicyPath]: 'DEFAULT_MAX_RETRIES = 2\n# tuned\n' }));
  const path = join(repo, 'tests/test_submit.py');
  const swapped = readFileSync(path, 'utf8').replace(/        assert_marked\('orders\.submit\.dedup-on-lost-ack'[^\n]*\n/, "        self.assertNotIn('# mutated', open('orders/submit.py').read())  # orders.submit.dedup-on-lost-ack\n");
  writeRepoFiles(repo, { 'tests/test_submit.py': swapped });
  commitRepo(repo, 'replace dedup assertion');
  const { verdict } = runThenVerify(home, runArgs(repo, base, 'P8', 'c1', out));
  assert.notEqual(verdict.code, 0, 'the dedup safeguard was never proven by its real assertion');
}));
