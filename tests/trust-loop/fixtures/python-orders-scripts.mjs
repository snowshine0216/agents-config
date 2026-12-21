// Static AST checker, mutation runner, Makefile, and adapter builder for the Python orders pilot.
import { createHash } from 'node:crypto';
import { DEFAULT_LAYOUT, SUBMIT_VARIANTS } from './python-orders-app.mjs';

export const sha256 = (text) => createHash('sha256').update(text).digest('hex');

export const checkPy = (layout) => `import ast, pathlib, sys
ROOT = pathlib.Path('.').resolve()
ALLOWED = '${layout.submitPath}'
bad = []
for path in sorted(ROOT.rglob('*.py')):
    rel = path.relative_to(ROOT).as_posix()
    if rel.startswith('tests/') or rel.startswith('scripts/') or rel == ALLOWED:
        continue
    tree = ast.parse(path.read_text('utf-8'), filename=rel)
    for node in ast.walk(tree):
        if isinstance(node, ast.Import) and any(a.name == 'sqlite3' for a in node.names):
            bad.append(f'{rel}: forbidden import sqlite3')
        if isinstance(node, ast.ImportFrom) and node.module == 'sqlite3':
            bad.append(f'{rel}: forbidden from sqlite3 import')
if bad:
    print('\\n'.join(bad))
    sys.exit(1)
print('static AST check ok')
`;

export const mutatePy = (layout) => `import ast, json, pathlib, shutil, subprocess, sys, tempfile

def drop_guard(path: pathlib.Path, marker: str):
    lines = path.read_text('utf-8').splitlines()
    out, replaced = [], False
    for line in lines:
        if marker in line:
            out.append(f'{line[:len(line) - len(line.lstrip())]}pass  # mutated')
            replaced = True
        else:
            out.append(line)
    if not replaced:
        return None
    src = '\\n'.join(out) + '\\n'
    ast.parse(src)
    return src

HARNESS = """import json, sys, unittest
class Recorder(unittest.TestResult):
    def __init__(self):
        super().__init__()
        self.ran = []
    def startTest(self, test):
        super().startTest(test)
        self.ran.append(test.id())
res = Recorder()
unittest.defaultTestLoader.loadTestsFromName(sys.argv[1]).run(res)
print(json.dumps({'ran': res.ran, 'skipped': len(res.skipped), 'expected': len(res.expectedFailures), 'unexpected': len(res.unexpectedSuccesses),
                  'failed': {t.id(): msg for t, msg in res.failures}, 'errors': [t.id() for t, _ in res.errors]}))
"""

def run_suite(cwd, module):
    proc = subprocess.run([sys.executable, '-c', HARNESS, module], cwd=cwd, capture_output=True, text=True)
    try:
        return json.loads(proc.stdout)
    except ValueError:
        return {'ran': [], 'skipped': 0, 'expected': 0, 'unexpected': 0, 'failed': {}, 'errors': ['harness']}

def is_clean(res, test_id):
    unexpected = res['skipped'] or res['expected'] or res['unexpected'] or res['failed'] or res['errors']
    return test_id in res['ran'] and not unexpected

def is_kill(res, test_id, marker):
    # The intended assertion must be the one that failed: its unique marker must appear in the test's own failure.
    odd = res['skipped'] or res['expected'] or res['unexpected'] or res['errors']
    return test_id in res['ran'] and not odd and marker in res['failed'].get(test_id, '')

def run_mutant(rel: str, marker: str, test_id: str, behavior: str, variant: str, assertion: str):
    survived = {'behavior': behavior, 'variant': variant, 'killed': False, 'killedBy': []}
    module = '.'.join(test_id.split('.')[:2])
    with tempfile.TemporaryDirectory() as tmp:
        copy = pathlib.Path(tmp) / 'repo'
        shutil.copytree('.', copy, ignore=shutil.ignore_patterns('.git', '__pycache__'))
        target = copy / rel
        original = target.read_text('utf-8')
        mutated = drop_guard(target, marker)
        if mutated is None or not is_clean(run_suite(copy, module), test_id):
            return survived
        target.write_text(mutated, 'utf-8')
        killed = is_kill(run_suite(copy, module), test_id, assertion)
        target.write_text(original, 'utf-8')
        killed = killed and is_clean(run_suite(copy, module), test_id)
        return {**survived, 'killed': killed, 'killedBy': [assertion] if killed else []}

def all_faults():
    return [
        run_mutant('${layout.submitPath}', '# guard:dedup', 'tests.test_submit.SubmitTests.test_dedup_on_lost_ack', 'submit.dedup-retry', 'drop-dedup-guard', 'orders.submit.dedup-on-lost-ack'),
        run_mutant('${layout.decodePath}', '# guard:max-key', 'tests.test_submit.DecodeTests.test_rejects_overlong_key', 'decode.max-key-guard', 'drop-max-key-guard', 'orders.decode.rejects-overlong-key'),
    ]

if __name__ == '__main__':
    faults = all_faults()
    print(json.dumps(faults))
    sys.exit(0 if all(f['killed'] for f in faults) else 1)
`;

export const renderMakefile = (layout) => {
  const targets = [...Object.values(layout.commands), 'check-fast', 'verify', 'gate'];
  return [
    `.PHONY: ${targets.join(' ')}\n`,
    ...Object.entries(layout.commands).map(([cls, target]) => `${target}:\n\tpython3 scripts/run_check.py ${cls}\n`),
    'check-fast:\n\tpython3 scripts/run_check.py unit\n',
    'verify:\n\tpython3 scripts/run_check.py all\n',
    'gate:\n\tpython3 scripts/gate.py\n',
  ].join('\n');
};

export const gatePy = () => `import os, subprocess, sys, tempfile, time
# Blocking gate: run then verify through the pinned runner copy; verify's exit code is the gate's (0 proved, 1 FAIL, 2 UNPROVEN).
RUNNER = 'tools/trust-loop/trust-loop.mjs'

def resolve(rev):
    proc = subprocess.run(['git', 'rev-parse', '--verify', '--quiet', rev + '^{commit}'], capture_output=True, text=True)
    return proc.stdout.strip() if proc.returncode == 0 else None

def reviewed_base():
    base = os.environ.get('BASE', '').strip()
    if not base: sys.exit('gate: BASE is required, the reviewed base revision (for example: make gate BASE=origin/main)')
    if resolve(base) is None: sys.exit(f'gate: cannot resolve BASE {base}')
    if resolve(base) == resolve('HEAD'): sys.exit(f'gate: BASE {base} resolves to HEAD, so the comparison is empty; pass the reviewed base revision')
    return base

def main():
    out = os.environ.get('OUT') or tempfile.mkdtemp(prefix='orders-gate-')
    run_id = os.environ.get('RUN_ID') or f'gate-{int(time.time())}'
    args = ['--repo', '.', '--base', reviewed_base(), '--task', os.environ.get('TASK', 'orders-gate'), '--run-id', run_id, '--out', out]
    subprocess.call(['node', RUNNER, 'run', *args])
    return subprocess.call(['node', RUNNER, 'verify', *args])

if __name__ == '__main__':
    raise SystemExit(main())
`;

export const adapterForPythonOrders = (layout = DEFAULT_LAYOUT, { withPropertyFuzz = true, reviewedSubmit = SUBMIT_VARIANTS.ok } = {}) => ({
  schema: 'trust-loop/adapter-v1',
  capabilities: [
    { id: 'decode', paths: [layout.decodePath], boundaries: ['untrusted-input', 'typed'], behaviors: [
      { id: 'decode.preserves-key', class: 'property', assertions: ['orders.decode.property'] },
      { id: 'decode.rejects-malformed', class: 'fuzz', assertions: ['orders.decode.fuzz'] },
      { id: 'decode.max-key-guard', class: 'integration', assertions: ['orders.decode.rejects-overlong-key'], safeguard: true },
    ] },
    { id: 'submit', paths: [layout.submitPath, layout.retryPolicyPath], boundaries: ['variable-input', 'concurrency', 'external-integration', 'critical-invariant'], behaviors: [
      { id: 'submit.dedup-retry', class: 'integration', assertions: ['orders.submit.dedup-on-lost-ack'], safeguard: true },
      { id: 'submit.distinct-keys', class: 'integration', assertions: ['orders.submit.distinct-keys-persist'] },
      { id: 'submit.property-keys', class: 'property', assertions: ['orders.submit.property'] },
      { id: 'submit.replay-deterministic', class: 'replay', assertions: ['orders.submit.replay'] },
      { id: 'submit.retry-limit', class: 'unit', assertions: ['orders.submit.retry-limit-recoverable'] },
    ], model: {
      id: 'submit-retry-model', invariant: 'stored keys equal distinct accepted keys',
      symbols: ['submit_order'], events: ['accepted', 'lost_ack', 'retry', 'late_ack'], files: [layout.submitPath],
      reviewed: { revision: 'pilot-review', events: ['accepted', 'lost_ack', 'retry', 'late_ack'], files: { [layout.submitPath]: sha256(reviewedSubmit) } },
    } },
  ],
  edges: [{ from: 'decode', to: 'submit' }],
  cases: {
    'decode.valid': { class: 'integration', assertions: ['orders.decode.valid-contract'] },
    'decode.invalid': { class: 'integration', assertions: ['orders.decode.rejects-overlong-key', 'orders.decode.rejects-invalid-json'] },
  },
  commands: withPropertyFuzz
    ? { ...layout.commands }
    : Object.fromEntries(Object.entries(layout.commands).filter(([k]) => k !== 'property' && k !== 'fuzz')),
  exempt: ['tests/**', 'tools/**', 'scripts/**', 'pyproject.toml', 'Makefile', 'verification/**', 'AGENTS.md', 'CLAUDE.md', '.agents/**', '.claude/**'],
  ledger: 'verification/corrections.md',
});
