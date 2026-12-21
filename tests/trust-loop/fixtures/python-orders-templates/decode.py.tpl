import json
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
        raise DecodeError('key must be non-empty string')@@maxKeyGuard@@
    if not isinstance(item, str) or not item.strip():
        raise DecodeError('item must be non-empty string')
    if isinstance(qty, bool) or not isinstance(qty, int) or qty <= 0:
        raise DecodeError('qty must be positive int')
    return {'key': @@keyExpr@@, 'item': item, 'qty': qty}
