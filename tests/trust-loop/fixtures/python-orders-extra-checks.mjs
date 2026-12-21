// Python bounded model, replay suite, and trust-loop/check-v1 envelope runner for the orders pilot.

const moduleImport = (path) => path.replace(/\.py$/, '').replace(/\//g, '.');

export const testModelPy = (layout) => `import itertools, os, tempfile, unittest
from ${moduleImport(layout.submitPath)} import OrderStore, submit_order

class ClockedProvider:
    def __init__(self, mode): self.mode, self.accepted = mode, set()
    def has_accepted(self, key): return key in self.accepted
    def send(self, order):
        self.accepted.add(order['key'])
        if self.mode == 'lost_ack': raise TimeoutError('lost_ack')
        return order

def run_bounded(dedup=True):
    events = ('accepted', 'lost_ack', 'retry', 'late_ack')
    visited, counterexample = 0, None
    for seq in itertools.product(events, repeat=3):
        visited += 1
        with tempfile.TemporaryDirectory() as tmp:
            store, prov, oracle = OrderStore(os.path.join(tmp, 'm.db')), ClockedProvider('ok'), set()
            order = {'key': 'm-1', 'item': 'book', 'qty': 1}
            try:
                for ev in seq:
                    prov.mode = 'lost_ack' if ev == 'lost_ack' else 'ok'
                    if dedup: submit_order(order, store, prov)
                    else: store.insert(order)
                    oracle.add('m-1')
                if store.all_keys() != sorted(oracle):
                    counterexample = list(seq); break
            finally: store.close()
    return visited, counterexample

class ModelTests(unittest.TestCase):
    def test_bounded_model(self):
        visited, cx = run_bounded(dedup=True)
        self.assertIsNone(cx, f'model counterexample: {cx}')
        self.assertGreater(visited, 0)
`;

export const testReplayPy = (layout) => `import os, tempfile, unittest
from ${moduleImport(layout.submitPath)} import OrderStore, submit_order

class ReplayProvider:
    def __init__(self, script): self.script, self.calls, self.accepted = list(script), [], set()
    def has_accepted(self, key): return key in self.accepted
    def send(self, order):
        action = self.script.pop(0)
        self.calls.append((action, order['key']))
        self.accepted.add(order['key'])
        if action == 'lost_ack': raise TimeoutError('lost_ack')
        return {'key': order['key'], 'item': order['item'], 'qty': order['qty']}

def replay_once():
    with tempfile.TemporaryDirectory() as tmp:
        store, prov = OrderStore(os.path.join(tmp, 'r.db')), ReplayProvider(['lost_ack', 'ok'])
        try:
            r1 = submit_order({'key': 'rep-1', 'item': 'book', 'qty': 1}, store, prov)
            r2 = submit_order({'key': 'rep-1', 'item': 'book', 'qty': 1}, store, prov)
            r3 = submit_order({'key': 'rep-2', 'item': 'pen', 'qty': 3}, store, prov)
            return {'results': [r1['status'], r2['status'], r3['status']], 'calls': prov.calls, 'keys': store.all_keys()}
        finally: store.close()

class ReplayTests(unittest.TestCase):
    def test_replay_deterministic(self):
        first, second = replay_once(), replay_once()
        self.assertEqual(first, second)
        self.assertEqual(first['keys'], ['rep-1', 'rep-2'])
        self.assertEqual(len(first['calls']), 2)
`;

export const runCheckPy = () => `import json, os, pathlib, subprocess, sys, unittest

sys.path.insert(0, str(pathlib.Path('.').resolve()))
from tests import COUNTS
CTX = json.loads(os.environ.get('TRUST_LOOP_CONTEXT', '{"task":"local","runId":"local","commit":"local"}'))
OUT_DIR = os.environ.get('TRUST_LOOP_RESULT_DIR')
STAGE_OVERRIDE = os.environ.get('TRUST_LOOP_STAGE')
SEED = int(os.environ.get('TRUST_LOOP_SEED', '1'))

def run_case(name, test_id):
    res = unittest.TestResult()
    unittest.defaultTestLoader.loadTestsFromName(test_id).run(res)
    problems = [*res.failures, *res.errors]
    if res.testsRun == 1 and not problems and not res.skipped and not res.expectedFailures and not res.unexpectedSuccesses:
        return {'name': name, 'ok': True, 'skipped': False}
    if res.skipped and res.testsRun == 1 and not problems:
        return {'name': name, 'ok': False, 'skipped': True, 'failure': {'kind': 'assertion', 'message': f'skipped: {res.skipped[0][1]}'}}
    msg = problems[0][1].splitlines()[-1] if problems else f'expected exactly one executed test, ran {res.testsRun}; expectedFailures={len(res.expectedFailures)} unexpectedSuccesses={len(res.unexpectedSuccesses)}'
    kind = 'setup' if any(e in msg for e in ('SyntaxError', 'ImportError', 'ModuleNotFoundError')) else 'assertion'
    return {'name': name, 'ok': False, 'skipped': False, 'failure': {'kind': kind, 'message': msg}}

FAULT_FILE = pathlib.Path('scripts/fault.txt')
FAULT = FAULT_FILE.read_text('utf-8').strip() if FAULT_FILE.exists() else ''

def inject_fault(cls, rows):
    # Test-only malformed evidence produced by the native runner itself (committed scripts/fault.txt), before the receipt is hashed.
    if FAULT == 'fuzz-empty' and cls == 'fuzz': return cls, []
    if FAULT == 'fuzz-as-property' and cls == 'fuzz': return 'property', rows
    if FAULT == 'drop-dedup' and cls == 'integration': return cls, [r for r in rows if r['name'] != 'orders.submit.dedup-on-lost-ack']
    return cls, rows

def zero_count(cls, extra):
    if FAULT == 'property-zero-count' and cls == 'property': return {**extra, 'cases': 0}
    if FAULT == 'fuzz-zero-count' and cls == 'fuzz': return {**extra, 'corpus': 0}
    return extra

def emit(cls, default_stage, rows, **extra):
    stage = STAGE_OVERRIDE or default_stage
    file_cls, ok = cls, bool(rows) and all(r['ok'] for r in rows)
    cls, rows = inject_fault(cls, rows)
    extra = zero_count(cls, extra)
    if FAULT == 'fuzz-missing' and cls == 'fuzz': return 0
    env = {'schema': 'trust-loop/check-v1', 'task': CTX['task'], 'runId': CTX['runId'], 'commit': CTX['commit'], 'stage': stage, 'id': cls, 'type': cls, 'status': 'PASS' if ok else 'FAIL', 'assertions': rows, **extra}
    if OUT_DIR: pathlib.Path(OUT_DIR, f'{stage}-{file_cls}.json').write_text(json.dumps(env), 'utf-8')
    print(f'{cls}: {"PASS" if ok else "FAIL"} ({len(rows)} assertions)')
    return 0 if ok else 1

def do_unit():
    return emit('unit', 'full', [run_case('orders.submit.retry-limit-recoverable', 'tests.test_submit.SubmitTests.test_retry_limit_recoverable')])

def do_static():
    proc = subprocess.run([sys.executable, 'scripts/check.py'], capture_output=True, text=True)
    row = {'name': 'orders.static.no-forbidden-sqlite-import', 'ok': proc.returncode == 0, 'skipped': False}
    if proc.returncode != 0: row['failure'] = {'kind': 'assertion', 'message': proc.stdout.strip() or proc.stderr.strip()}
    return emit('static', 'full', [row])

def do_integration():
    return emit('integration', 'full', [
        run_case('orders.decode.valid-contract', 'tests.test_submit.DecodeTests.test_valid_contract'),
        run_case('orders.decode.rejects-overlong-key', 'tests.test_submit.DecodeTests.test_rejects_overlong_key'),
        run_case('orders.decode.rejects-invalid-json', 'tests.test_submit.DecodeTests.test_rejects_invalid_json'),
        run_case('orders.submit.dedup-on-lost-ack', 'tests.test_submit.SubmitTests.test_dedup_on_lost_ack'),
        run_case('orders.submit.distinct-keys-persist', 'tests.test_submit.SubmitTests.test_distinct_keys_persist'),
    ])

def need_count(row, counter):
    # A generator that executed zero cases proves nothing: fail the row at the producer.
    if COUNTS.get(counter, 0) > 0: return row
    return {**row, 'ok': False, 'failure': {'kind': 'assertion', 'message': f'{counter} executed zero generated cases'}}

def do_property():
    rows = [need_count(run_case('orders.decode.property', 'tests.test_properties.PropertyTests.test_decode_property'), 'property'),
            need_count(run_case('orders.submit.property', 'tests.test_properties.PropertyTests.test_submit_property'), 'submit_property')]
    return emit('property', 'deep', rows, seed=SEED, cases=COUNTS.get('property', 0) + COUNTS.get('submit_property', 0))

def do_fuzz():
    from tests.test_fuzz import corpus_digest
    row = need_count(run_case('orders.decode.fuzz', 'tests.test_fuzz.FuzzTests.test_decode_fuzz'), 'fuzz')
    return emit('fuzz', 'deep', [row], seed=SEED + 7, corpus=COUNTS.get('fuzz', 0), corpusDigest=corpus_digest())

def do_model():
    from tests.test_model import run_bounded
    visited, cx = run_bounded(dedup=True)
    _, broken_cx = run_bounded(dedup=False)
    models = [{'id': 'submit-retry-model', 'kind': 'bounded', 'holds': cx is None, 'counterexample': cx, 'invariant': 'stored keys equal distinct accepted keys', 'coveredSymbols': ['submit_order'], 'assumptions': ['single writer', 'max 3 events'], 'bounds': {'depth': 3}, 'statesExplored': visited, 'brokenVariant': {'id': 'no-dedup', 'rejected': broken_cx is not None, 'counterexample': broken_cx or []}}]
    return emit('model', 'deep', [run_case('orders.submit.model', 'tests.test_model.ModelTests.test_bounded_model')], models=models)

def do_mutation():
    proc = subprocess.run([sys.executable, 'scripts/mutate.py'], capture_output=True, text=True)
    faults = json.loads(proc.stdout)
    ok = all(f['killed'] for f in faults)
    row = {'name': 'orders.mutation.guards-killed', 'ok': ok, 'skipped': False}
    if not ok: row['failure'] = {'kind': 'assertion', 'message': f'mutant survived: {faults}'}
    return emit('mutation', 'deep', [row], faults=faults)

def do_replay():
    return emit('replay', 'replay', [run_case('orders.submit.replay', 'tests.test_replay.ReplayTests.test_replay_deterministic')])

HANDLERS = {'unit': do_unit, 'static': do_static, 'integration': do_integration, 'property': do_property, 'fuzz': do_fuzz, 'model': do_model, 'mutation': do_mutation, 'replay': do_replay}
sys.exit(max(fn() for fn in HANDLERS.values()) if sys.argv[1] == 'all' else HANDLERS[sys.argv[1]]())
`;
