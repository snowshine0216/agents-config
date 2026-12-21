import json, os, random, tempfile, unittest
from tests import COUNTS
from @@decodeModule@@ import decode_order
from @@submitModule@@ import OrderStore, submit_order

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
