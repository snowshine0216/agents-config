// Python unittest suites (submit, property, fuzz) for the disposable orders pilot fixture.

const moduleImport = (path) => path.replace(/\.py$/, '').replace(/\//g, '.');

export const testSubmitPy = (layout) => `import os, tempfile, unittest
from ${moduleImport(layout.decodePath)} import DecodeError, decode_order
from ${moduleImport(layout.submitPath)} import OrderStore, submit_order

class FakeProvider:
    def __init__(self, lose_first_ack=False, always_timeout=False):
        self.accepted, self.calls = set(), 0
        self.lose_first_ack, self.always_timeout = lose_first_ack, always_timeout
    def has_accepted(self, key): return key in self.accepted
    def send(self, order):
        self.calls += 1
        if self.always_timeout: raise TimeoutError('provider down')
        self.accepted.add(order['key'])
        if self.lose_first_ack and self.calls == 1: raise TimeoutError('ack lost')
        return order

class DecodeTests(unittest.TestCase):
    def test_valid_contract(self):
        self.assertEqual(decode_order(b'{"key":"k1","item":"book","qty":2}'), {'key': 'k1', 'item': 'book', 'qty': 2})
    def test_rejects_overlong_key(self):
        with self.assertRaises(DecodeError, msg='orders.decode.rejects-overlong-key'):
            decode_order(('{"key":"' + 'x' * 65 + '","item":"book","qty":1}').encode('utf-8'))
    def test_rejects_invalid_json(self):
        with self.assertRaises(DecodeError): decode_order(b'{bad json')

class SubmitTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.store = OrderStore(os.path.join(self.tmp.name, 'orders.db'))
    def tearDown(self):
        self.store.close(); self.tmp.cleanup()
    def test_distinct_keys_persist(self):
        prov = FakeProvider()
        submit_order({'key': 'a', 'item': 'book', 'qty': 1}, self.store, prov)
        submit_order({'key': 'b', 'item': 'pen', 'qty': 2}, self.store, prov)
        self.assertEqual(self.store.all_keys(), ['a', 'b'])
    def test_dedup_on_lost_ack(self):
        prov, order = FakeProvider(lose_first_ack=True), {'key': 'dup-1', 'item': 'book', 'qty': 1}
        submit_order(order, self.store, prov)
        submit_order(order, self.store, prov)
        self.assertEqual(self.store.all_keys(), ['dup-1'], 'orders.submit.dedup-on-lost-ack')
    def test_retry_limit_recoverable(self):
        res = submit_order({'key': 'r-1', 'item': 'book', 'qty': 1}, self.store, FakeProvider(always_timeout=True), max_retries=2)
        self.assertEqual(res['status'], 'retry_exhausted')
        self.assertIn('same request key', res['next_action'])
        self.assertEqual(self.store.all_keys(), [])
`;

export const testPropertiesPy = (layout) => `import json, os, random, tempfile, unittest
from tests import COUNTS
from ${moduleImport(layout.decodePath)} import decode_order
from ${moduleImport(layout.submitPath)} import OrderStore, submit_order

class StubProvider:
    def __init__(self, rng): self.rng, self.accepted = rng, set()
    def has_accepted(self, key): return key in self.accepted
    def send(self, order):
        self.accepted.add(order['key'])
        if self.rng.random() < 0.35: raise TimeoutError('lost ack')
        return order

class PropertyTests(unittest.TestCase):
    def test_decode_property(self):
        seed = int(os.environ.get('TRUST_LOOP_SEED', '1'))
        rng = random.Random(seed)
        for i in range(120):
            key = f'ord-{i}-{rng.randint(0, 99999)}'
            raw = json.dumps({'key': key, 'item': 'item', 'qty': rng.randint(1, 20)}).encode('utf-8')
            self.assertEqual(decode_order(raw)['key'], key, f'key mutated for seed={seed} case={i}')
            COUNTS['property'] = i + 1
    def test_submit_property(self):
        seed = int(os.environ.get('TRUST_LOOP_SEED', '1')) + 11
        rng = random.Random(seed)
        with tempfile.TemporaryDirectory() as tmp:
            store, prov = OrderStore(os.path.join(tmp, 'prop.db')), StubProvider(rng)
            try:
                keys = [f'k-{i}' for i in range(15)]
                for n in range(60):
                    submit_order({'key': rng.choice(keys), 'item': 'toy', 'qty': 1}, store, prov)
                    COUNTS['submit_property'] = n + 1
                self.assertEqual(len(store.all_keys()), len(prov.accepted))
                self.assertEqual(set(store.all_keys()), prov.accepted)
            finally: store.close()
`;

export const testFuzzPy = (layout) => `import hashlib, os, pathlib, random, tempfile, unittest
from tests import COUNTS
from ${moduleImport(layout.decodePath)} import DecodeError, decode_order
from ${moduleImport(layout.submitPath)} import OrderStore, submit_order

CORPUS = pathlib.Path('tests/corpus/orders')

class LocalProvider:
    def __init__(self): self.accepted = set()
    def has_accepted(self, key): return key in self.accepted
    def send(self, order):
        self.accepted.add(order['key']); return order

def handle_raw_order(raw: bytes, store: OrderStore, provider: LocalProvider):
    return submit_order(decode_order(raw), store, provider)

def corpus_digest():
    h = hashlib.sha256()
    for p in sorted(CORPUS.iterdir()): h.update(p.name.encode('utf-8') + p.read_bytes())
    return h.hexdigest()

class FuzzTests(unittest.TestCase):
    def test_decode_fuzz(self):
        rng = random.Random(int(os.environ.get('TRUST_LOOP_SEED', '1')) + 7)
        invalid_samples = [p.read_bytes() for p in sorted(CORPUS.iterdir()) if p.name != 'valid.json']
        invalid_samples.extend([b'\\xff\\xfe', ('{"key":"' + 'z' * 70 + '","item":"x","qty":1}').encode('utf-8')])
        with tempfile.TemporaryDirectory() as tmp:
            store, prov = OrderStore(os.path.join(tmp, 'fuzz.db')), LocalProvider()
            try:
                handle_raw_order((CORPUS / 'valid.json').read_bytes(), store, prov)
                self.assertEqual(store.all_keys(), ['ord-1'])
                for raw in invalid_samples:
                    rejected = False
                    try: handle_raw_order(raw, store, prov)
                    except DecodeError: rejected = True
                    self.assertTrue(rejected, f'invalid sample accepted; db={store.all_keys()}')
                    self.assertEqual(store.all_keys(), ['ord-1'])
                for i in range(150):
                    raw = bytes(rng.randrange(256) for _ in range(rng.randint(0, 80)))
                    before = list(store.all_keys())
                    COUNTS['fuzz'] = i + 1
                    try:
                        res = handle_raw_order(raw, store, prov)
                        self.assertLessEqual(len(res['order']['key']), 64, f'overlong key on mutation {i}')
                        self.assertGreater(res['order']['qty'], 0)
                    except DecodeError:
                        self.assertEqual(store.all_keys(), before)
            finally: store.close()
`;
