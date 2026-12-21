// App source variants, layouts, and corpus for the Python 3 stdlib orders pilot fixture.

export const DEFAULT_LAYOUT = Object.freeze({
  pkg: 'orders', decodePath: 'orders/decode.py', submitPath: 'orders/submit.py', retryPolicyPath: 'orders/retry_policy.py',
  commands: Object.freeze({
    unit: 'test', static: 'check', integration: 'contract', property: 'property',
    fuzz: 'fuzz', model: 'model', mutation: 'mutate', replay: 'replay',
  }),
});

export const PORTED_LAYOUT = Object.freeze({
  pkg: 'ingest', decodePath: 'ingest/parse.py', submitPath: 'ingest/dispatch.py', retryPolicyPath: 'ingest/retry_policy.py',
  commands: Object.freeze({
    unit: 'py-unit', static: 'py-ast', integration: 'py-contract', property: 'py-prop',
    fuzz: 'py-fuzz', model: 'py-model', mutation: 'py-mutate', replay: 'py-replay',
  }),
});

export const RETRY_POLICY_PY = 'DEFAULT_MAX_RETRIES = 2\n';

const decodeBody = ({ maxKeyGuard, keyExpr }) => `import json
MAX_KEY_LEN = 64

class DecodeError(ValueError):
    pass

def decode_order(raw: bytes) -> dict:
    try:
        data = json.loads(raw.decode('utf-8'))
    except Exception as exc:
        raise DecodeError(f'invalid payload: {exc}') from exc
    if not isinstance(data, dict):
        raise DecodeError('payload must be object')
    key, item, qty = data.get('key'), data.get('item'), data.get('qty')
    if not isinstance(key, str) or not key.strip():
        raise DecodeError('key must be non-empty string')${maxKeyGuard ? `\n    if len(key) > MAX_KEY_LEN: raise DecodeError('key too long')  # guard:max-key` : ''}
    if not isinstance(item, str) or not item.strip():
        raise DecodeError('item must be non-empty string')
    if isinstance(qty, bool) or not isinstance(qty, int) or qty <= 0:
        raise DecodeError('qty must be positive int')
    return {'key': ${keyExpr}, 'item': item, 'qty': qty}
`;

export const DECODE_VARIANTS = {
  ok: decodeBody({ maxKeyGuard: true, keyExpr: 'key' }),
  truncatesKey: decodeBody({ maxKeyGuard: true, keyExpr: 'key[:4]' }),
  allowsOverlongKey: decodeBody({ maxKeyGuard: false, keyExpr: 'key' }),
};

const submitBody = ({ dedup }) => `import sqlite3

class OrderStore:
    def __init__(self, db_path: str):
        self.conn = sqlite3.connect(db_path)
        self.conn.execute('CREATE TABLE IF NOT EXISTS orders (id INTEGER PRIMARY KEY AUTOINCREMENT, req_key TEXT NOT NULL, item TEXT NOT NULL, qty INTEGER NOT NULL)')
        self.conn.commit()

    def find_key(self, req_key: str):
        row = self.conn.execute('SELECT req_key, item, qty FROM orders WHERE req_key = ?', (req_key,)).fetchone()
        return None if row is None else {'key': row[0], 'item': row[1], 'qty': row[2]}

    def insert(self, order: dict) -> dict:
        self.conn.execute('INSERT INTO orders (req_key, item, qty) VALUES (?, ?, ?)', (order['key'], order['item'], order['qty']))
        self.conn.commit()
        return order

    def all_keys(self) -> list:
        return [r[0] for r in self.conn.execute('SELECT req_key FROM orders ORDER BY id').fetchall()]

    def close(self):
        self.conn.close()

def submit_order(order: dict, store: OrderStore, provider, max_retries: int = 2) -> dict:
    for attempt in range(max_retries + 1):${dedup ? `\n        existing = store.find_key(order['key'])\n        if existing is not None: return {'status': 'accepted', 'order': existing, 'attempts': attempt, 'dedup': True}  # guard:dedup` : ''}
        try:
            ack = provider.send(order)
            store.insert(order)
            return {'status': 'accepted', 'order': ack, 'attempts': attempt + 1, 'dedup': False}
        except TimeoutError:
            if provider.has_accepted(order['key']):
                store.insert(order)
                return {'status': 'accepted', 'order': order, 'attempts': attempt + 1, 'dedup': False}
    return {'status': 'retry_exhausted', 'key': order['key'], 'next_action': 'retry with the same request key after provider recovery'}
`;

export const SUBMIT_VARIANTS = {
  ok: submitBody({ dedup: true }),
  noDedup: submitBody({ dedup: false }),
};

export const CORPUS_FILES = {
  'tests/corpus/orders/valid.json': '{"key":"ord-1","item":"book","qty":2}\n',
  'tests/corpus/orders/truncated.json': '{"key":"ord-1","it',
  'tests/corpus/orders/overlong.json': JSON.stringify({ key: 'k'.repeat(65), item: 'pen', qty: 1 }),
  'tests/corpus/orders/wrong_type.json': '{"key":123,"item":"pen","qty":"two"}\n',
};
