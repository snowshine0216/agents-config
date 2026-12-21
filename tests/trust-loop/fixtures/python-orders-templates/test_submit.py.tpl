import os, tempfile, unittest
from tests import assert_marked
from @@decodeModule@@ import DecodeError, decode_order
from @@submitModule@@ import OrderStore, submit_order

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
        raised = False
        try: decode_order(('{"key":"' + 'x' * 65 + '","item":"book","qty":1}').encode('utf-8'))
        except DecodeError: raised = True
        assert_marked('orders.decode.rejects-overlong-key', raised, True)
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
        assert_marked('orders.submit.dedup-on-lost-ack', self.store.all_keys(), ['dup-1'])
    def test_retry_limit_recoverable(self):
        res = submit_order({'key': 'r-1', 'item': 'book', 'qty': 1}, self.store, FakeProvider(always_timeout=True), max_retries=2)
        self.assertEqual(res['status'], 'retry_exhausted')
        self.assertIn('same request key', res['next_action'])
        self.assertEqual(self.store.all_keys(), [])
