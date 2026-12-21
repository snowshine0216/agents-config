import os, tempfile, unittest
from @@submitModule@@ import OrderStore, submit_order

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
