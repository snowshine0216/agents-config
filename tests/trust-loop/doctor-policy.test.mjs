import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { VALID_ADAPTER, doctorOf, makeNew1BFixture, put, withFixture } from './fixtures/doctor-fixtures.mjs';

const withAdapter = (body) => withFixture(makeNew1BFixture, (f) => {
  put(f.repo, { '.trust-loop/adapter.json': VALID_ADAPTER });
  return body(f);
});
const RUN = 'node scripts/trust-loop/trust-loop.mjs verify --repo .';

test('1B: doctor reports an invalid adapter as invalid-policy', () => withFixture(makeNew1BFixture, (f) => {
  put(f.repo, { '.trust-loop/adapter.json': '{"schema":"wrong"}\n' });
  assert.ok(doctorOf(f).issues.some((i) => i.code === 'invalid-policy' && i.resource.endsWith('.trust-loop/adapter.json')));
}));

test('1B: a comment-only reference is detected but not statically wired, and never enforced', () => withAdapter((f) => {
  put(f.repo, { Makefile: `# ${RUN}\ntest:\n\techo ok\n` });
  const res = doctorOf(f);
  assert.ok(res.issues.some((i) => i.code === 'unwired-policy'));
  assert.deepEqual([res.policyWiring.detected, res.policyWiring.staticallyWired, res.policyWiring.enforced, res.policyWiring.runtimeExecution], [true, false, false, 'UNPROVEN']);
}));

test('1B: a Makefile gate wires the adapter statically without claiming enforcement', () => withAdapter((f) => {
  put(f.repo, { Makefile: `gate:\n\t${RUN}\n` });
  const res = doctorOf(f);
  assert.equal(res.ok, true, JSON.stringify(res.issues));
  assert.deepEqual([res.policyWiring.staticallyWired, res.policyWiring.enforced, res.policyWiring.runtimeExecution], [true, false, 'UNPROVEN']);
  assert.ok(res.policyWiring.callers.includes('Makefile'));
}));

test('1B: a CI workflow wires the adapter', () => withAdapter((f) => {
  put(f.repo, { '.github/workflows/verify.yml': 'steps:\n  - run: node trust-loop.mjs run --adapter .trust-loop/adapter.json\n' });
  const res = doctorOf(f);
  assert.equal(res.ok, true, JSON.stringify(res.issues));
  assert.ok(res.policyWiring.callers.includes('.github/workflows/verify.yml'));
}));

test('1B: a package.json verify script wires the adapter', () => withAdapter((f) => {
  put(f.repo, { 'package.json': { scripts: { test: 'echo ok', 'check:fast': 'echo ok', verify: 'node scripts/trust-loop/trust-loop.mjs verify', gate: 'node grade.mjs' } } });
  const res = doctorOf(f);
  assert.equal(res.ok, true, JSON.stringify(res.issues));
  assert.ok(res.policyWiring.callers.includes('package.json'));
}));

test('1B: a wired legacy gate does not make an unused adapter statically wired', () => withAdapter((f) => {
  put(f.repo, {
    'scripts/gate-policy.mjs': 'export const checkPolicy = () => true;\n',
    'scripts/gate.mjs': "import { checkPolicy } from './gate-policy.mjs';\ncheckPolicy();\n",
  });
  const res = doctorOf(f);
  assert.equal(res.policyWiring.source, '.trust-loop/adapter.json');
  assert.equal(res.policyWiring.staticallyWired, false);
  assert.deepEqual(res.policyWiring.callers, []);
  assert.ok(res.issues.some((i) => i.code === 'unwired-policy' && i.resource.endsWith('.trust-loop/adapter.json')));
  assert.deepEqual(res.policyWiring.callersBySource.gate, ['scripts/gate.mjs']);
}));

test('1B: a legacy gate with no adapter is still wired through its own callers', () => withFixture(makeNew1BFixture, (f) => {
  put(f.repo, {
    'scripts/gate-policy.mjs': 'export const checkPolicy = () => true;\n',
    'scripts/gate.mjs': "import { checkPolicy } from './gate-policy.mjs';\ncheckPolicy();\n",
  });
  const res = doctorOf(f);
  assert.equal(res.policyWiring.source, 'scripts/gate-policy.mjs');
  assert.deepEqual(res.policyWiring.callers, ['scripts/gate.mjs']);
}));

const wiredBy = (f, files) => { put(f.repo, files); return doctorOf(f).policyWiring; };

const INERT = {
  'a JS string literal': { 'scripts/verify.mjs': 'const example = "node trust-loop.mjs";\n' },
  'a JS template literal that is only logged': { 'scripts/verify.mjs': 'const cmd = `node scripts/trust-loop/trust-loop.mjs verify`;\nconsole.log(cmd);\n' },
  'a Python string assignment': { 'scripts/verify.py': 'example = "node trust-loop.mjs verify"\n' },
  'a string after an unrelated JS exec call': { 'scripts/verify.mjs': "spawnSync('true');\nconst sample = 'node trust-loop.mjs';\n" },
  'a string after an unrelated Python subprocess call': { 'scripts/verify.py': "subprocess.call(['true'])\nsample = 'node trust-loop.mjs'\n" },
  'a constant that is only used outside the exec call': { 'scripts/verify.mjs': "const runner = 'tools/trust-loop/trust-loop.mjs';\nspawnSync('true');\nconsole.log(runner);\n" },
  'an echoed Makefile line': { Makefile: 'gate:\n\techo "node scripts/trust-loop/trust-loop.mjs verify"\n' },
};

for (const [label, files] of Object.entries(INERT)) {
  test(`1B: ${label} does not make the adapter statically wired`, () => withAdapter((f) => {
    const wiring = wiredBy(f, files);
    assert.equal(wiring.staticallyWired, false, JSON.stringify(wiring.callers));
    assert.deepEqual(wiring.callers, []);
  }));
}

const REAL = {
  'a JS spawnSync call': { 'scripts/verify.mjs': "import { spawnSync } from 'node:child_process';\nspawnSync('node', ['scripts/trust-loop/trust-loop.mjs', 'verify']);\n" },
  'a JS constant used in an exec call': { 'scripts/verify.mjs': "import { execFileSync } from 'node:child_process';\nconst runner = 'tools/trust-loop/trust-loop.mjs';\nexecFileSync('node', [runner, 'verify']);\n" },
  'a JS import of the runner': { 'scripts/verify.mjs': "import { verifyCommand } from '../tools/trust-loop/trust-loop.mjs';\nverifyCommand({});\n" },
  'a Python subprocess call': { 'scripts/verify.py': "import subprocess\nsubprocess.call(['node', 'tools/trust-loop/trust-loop.mjs', 'verify'])\n" },
  'a Python constant used in a subprocess call': { 'scripts/gate.py': "import subprocess\nRUNNER = 'tools/trust-loop/trust-loop.mjs'\nsubprocess.call(['node', RUNNER, 'verify'])\n" },
};

for (const [label, files] of Object.entries(REAL)) {
  test(`1B: ${label} makes the adapter statically wired`, () => withAdapter((f) => {
    const wiring = wiredBy(f, files);
    assert.equal(wiring.staticallyWired, true);
    assert.equal(wiring.enforced, false);
  }));
}
