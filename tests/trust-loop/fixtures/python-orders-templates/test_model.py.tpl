import itertools, os, tempfile, unittest
from @@submitModule@@ import OrderStore, submit_order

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
