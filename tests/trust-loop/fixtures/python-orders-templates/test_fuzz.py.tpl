import hashlib, os, pathlib, random, tempfile, unittest
from tests import COUNTS
from @@decodeModule@@ import DecodeError, decode_order
from @@submitModule@@ import OrderStore, submit_order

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
        invalid_samples.extend([b'\xff\xfe', ('{"key":"' + 'z' * 70 + '","item":"x","qty":1}').encode('utf-8')])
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
