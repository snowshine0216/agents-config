import sqlite3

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
    for attempt in range(max_retries + 1):@@dedupGuard@@
        try:
            ack = provider.send(order)
            store.insert(order)
            return {'status': 'accepted', 'order': ack, 'attempts': attempt + 1, 'dedup': False}
        except TimeoutError:
            if provider.has_accepted(order['key']):
                store.insert(order)
                return {'status': 'accepted', 'order': order, 'attempts': attempt + 1, 'dedup': False}
    return {'status': 'retry_exhausted', 'key': order['key'], 'next_action': 'retry with the same request key after provider recovery'}
