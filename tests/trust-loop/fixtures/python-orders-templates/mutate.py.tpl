import ast, json, pathlib, shutil, subprocess, sys, tempfile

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
    src = '\n'.join(out) + '\n'
    ast.parse(src)
    return src

HARNESS = """import json, sys, unittest
import tests
class Recorder(unittest.TestResult):
    def __init__(self):
        super().__init__()
        self.ran, self.markers = [], {}
    def startTest(self, test):
        super().startTest(test)
        self.ran.append(test.id())
    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.markers[test.id()] = err[1].marker if isinstance(err[1], tests.MarkedFailure) else None
res = Recorder()
unittest.defaultTestLoader.loadTestsFromName(sys.argv[1]).run(res)
print(json.dumps({'ran': res.ran, 'skipped': len(res.skipped), 'expected': len(res.expectedFailures), 'unexpected': len(res.unexpectedSuccesses),
                  'failed': res.markers, 'errors': [t.id() for t, _ in res.errors], 'executed': list(tests.EXECUTED)}))
"""

def run_suite(cwd, module):
    proc = subprocess.run([sys.executable, '-c', HARNESS, module], cwd=cwd, capture_output=True, text=True)
    try:
        return json.loads(proc.stdout)
    except ValueError:
        return {'ran': [], 'skipped': 0, 'expected': 0, 'unexpected': 0, 'failed': {}, 'errors': ['harness'], 'executed': []}

def is_clean(res, test_id, marker):
    # The intended assertion must have executed (recorded by the assertion itself) and nothing may have failed.
    unexpected = res['skipped'] or res['expected'] or res['unexpected'] or res['failed'] or res['errors']
    return test_id in res['ran'] and marker in res['executed'] and not unexpected

def is_kill(res, test_id, marker):
    # Structured identity: the failure object of the intended test is a MarkedFailure whose marker equals the assertion.
    odd = res['skipped'] or res['expected'] or res['unexpected'] or res['errors']
    return test_id in res['ran'] and not odd and res['failed'].get(test_id) == marker and marker in res['executed']

def run_mutant(rel: str, marker: str, test_id: str, behavior: str, variant: str, assertion: str):
    survived = {'behavior': behavior, 'variant': variant, 'killed': False, 'killedBy': []}
    module = '.'.join(test_id.split('.')[:2])
    with tempfile.TemporaryDirectory() as tmp:
        copy = pathlib.Path(tmp) / 'repo'
        shutil.copytree('.', copy, ignore=shutil.ignore_patterns('.git', '__pycache__'))
        target = copy / rel
        original = target.read_text('utf-8')
        mutated = drop_guard(target, marker)
        if mutated is None or not is_clean(run_suite(copy, module), test_id, assertion):
            return survived
        target.write_text(mutated, 'utf-8')
        killed = is_kill(run_suite(copy, module), test_id, assertion)
        target.write_text(original, 'utf-8')
        killed = killed and is_clean(run_suite(copy, module), test_id, assertion)
        return {**survived, 'killed': killed, 'killedBy': [assertion] if killed else []}

def all_faults():
    return [
        run_mutant('@@submitPath@@', '# guard:dedup', 'tests.test_submit.SubmitTests.test_dedup_on_lost_ack', 'submit.dedup-retry', 'drop-dedup-guard', 'orders.submit.dedup-on-lost-ack'),
        run_mutant('@@decodePath@@', '# guard:max-key', 'tests.test_submit.DecodeTests.test_rejects_overlong_key', 'decode.max-key-guard', 'drop-max-key-guard', 'orders.decode.rejects-overlong-key'),
    ]

if __name__ == '__main__':
    faults = all_faults()
    print(json.dumps(faults))
    sys.exit(0 if all(f['killed'] for f in faults) else 1)
