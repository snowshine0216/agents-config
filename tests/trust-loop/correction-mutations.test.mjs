import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const repo = fileURLToPath(new URL('../../', import.meta.url));
const mutants = [
  { id: 'F3-exit-only', file: 'run-policy-checks.mjs', before: '  if (!res.ok)', after: `  return { proved: res.ok, bytes: Buffer.from(JSON.stringify({ schema: 'trust-loop/check-v1', ...request.identity, id: request.id, type: request.type, status: 'PASS', assertions: [{ name: 'synthetic exit assertion', ok: true }] })) };\n  if (!res.ok)`, pattern: 'F3: dedicated zero-test', witness: 'dedicated zero-test commands cannot create passing evidence' },
  { id: 'F3-skipped', file: 'runner-result.mjs', before: "  if (result.assertions.some(row => row.skipped !== false)) throw Error('runner assertions must explicitly be unskipped');", after: '', pattern: 'F3: typed dedicated', witness: 'typed dedicated results require real named unskipped assertions' },
  { id: 'F3-identity', file: 'artifact-result.mjs', before: "    if (Object.entries(expected).some(([key, value]) => result[key] !== value)) throw Error('result identity, kind or outcome mismatch');", after: "    if (false) throw Error('result identity, kind or outcome mismatch');", pattern: 'F3: typed dedicated', witness: 'typed dedicated results require real named unskipped assertions' },
  { id: 'F6-restriction', file: 'routing.mjs', before: "  if (planningRestriction(text)) return 'plan-only';", after: '', pattern: 'F6: explicit', witness: 'explicit English and Chinese restrictions dominate intake' },
  { id: 'F7-same-basename', file: 'policy-callers.mjs', before: "    if (resolve(dirname(callerPath), module.slice(1, -1)) !== resolve(target)) continue;", after: "    if (module.slice(1, -1).split('/').at(-1) !== target.split('/').at(-1)) continue;", pattern: 'F7: comments', witness: 'comments, unused strings, unrelated filenames' },
  { id: 'F7-reference', file: 'policy-callers.mjs', before: "callsImport(readFileSync(path, 'utf8'), target, path)", after: "readFileSync(path, 'utf8').includes(target.split('/').at(-1))", pattern: 'F7: comments', witness: 'comments, unused strings, unrelated filenames' },
];

for (const mutant of mutants) {
  test(`correction mutation ${mutant.id} is killed by its intended regression`, t => {
    const root = mkdtempSync(join(tmpdir(), 'trust-correction-mutant-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    cpSync(join(repo, 'scripts/trust-loop'), join(root, 'scripts/trust-loop'), { recursive: true });
    cpSync(join(repo, 'tests/trust-loop'), join(root, 'tests/trust-loop'), { recursive: true });
    const path = join(root, 'scripts/trust-loop', mutant.file);
    const original = readFileSync(path, 'utf8');
    assert.equal(original.split(mutant.before).length, 2, `${mutant.id}: unique mutation seam`);
    writeFileSync(path, original.replace(mutant.before, mutant.after));
    const result = spawnSync(process.execPath, ['--test', `--test-name-pattern=${mutant.pattern}`, 'tests/trust-loop/enforcement.test.mjs', 'tests/trust-loop/routing.test.mjs'], { cwd: root, encoding: 'utf8', timeout: 30_000, env: Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT')) });
    const output = `${result.stdout}${result.stderr}`;
    assert.equal(result.error, undefined, `${mutant.id}: runner error`);
    assert.equal(result.status, 1, `${mutant.id}: mutant survived\n${output}`);
    assert.ok(output.includes(mutant.witness), `${mutant.id}: missing witness\n${output}`);
    assert.match(output, /AssertionError|ERR_ASSERTION/, `${mutant.id}: unrelated failure\n${output}`);
  });
}
