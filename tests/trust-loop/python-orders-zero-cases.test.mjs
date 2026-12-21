// Pilot controls: a property or fuzz witness that executed zero generated cases must never verify.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DECODE_VARIANTS } from './fixtures/python-orders-app.mjs';
import { changedRepo, failedObligations, runArgs, runThenVerify, withSandbox } from './fixtures/pilot-harness.mjs';

const zeroLoop = (file, loop) => (src) => ({ [file]: src.replace(loop, 'range(0)') });
const CASES = {
  'decode property loop': ['tests/test_properties.py', 'range(120)'],
  'submit property loop': ['tests/test_properties.py', 'range(60)'],
  'fuzz mutation loop': ['tests/test_fuzz.py', 'range(150)'],
};

const verdictFor = (name, files) => withSandbox(`py-pilot-zero-${name}-`, ({ home, repo, out }) => {
  const { base } = changedRepo(repo, (layout) => ({ [layout.decodePath]: `${DECODE_VARIANTS.ok}# c\n`, ...files(repo) }));
  return runThenVerify(home, runArgs(repo, base, 'P7', 'z1', out));
});

for (const [label, [file, loop]] of Object.entries(CASES)) {
  test(`native ${label} with range(0) is rejected by the producer and by verify`, () => {
    const { run, verdict } = verdictFor(label.replace(/ /g, '-'), (repo) => zeroLoop(file, loop)(readFileSync(join(repo, file), 'utf8')));
    assert.notEqual(run.code, 0, 'the native command must fail when it executed zero cases');
    assert.notEqual(verdict.code, 0);
  });
}

for (const [fault, cls] of [['property-zero-count', 'property'], ['fuzz-zero-count', 'fuzz']]) {
  test(`runner rejects a PASS ${cls} envelope that reports a zero executed count (${fault})`, () => {
    const { run, verdict } = verdictFor(fault, () => ({ 'scripts/fault.txt': `${fault}\n` }));
    assert.equal(run.code, 0, 'the producer lies: its native command exits 0');
    assert.equal(verdict.code, 2, JSON.stringify(verdict.json.mismatches));
    const hit = failedObligations(verdict).find((o) => o.rule === 'check.classes' && o.id === cls);
    assert.ok(hit && /executed count/.test(hit.detail), JSON.stringify(failedObligations(verdict)));
  });
}
