// App source variants, layouts, and corpus for the Python 3 stdlib orders pilot fixture.

import { render } from './python-orders-render.mjs';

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

const MAX_KEY_GUARD = "\n    if len(key) > MAX_KEY_LEN: raise DecodeError('key too long')  # guard:max-key";
const DEDUP_GUARD = "\n        existing = store.find_key(order['key'])\n        if existing is not None: return {'status': 'accepted', 'order': existing, 'attempts': attempt, 'dedup': True}  # guard:dedup";

export const DECODE_VARIANTS = {
  ok: render('decode.py', { maxKeyGuard: MAX_KEY_GUARD, keyExpr: 'key' }),
  truncatesKey: render('decode.py', { maxKeyGuard: MAX_KEY_GUARD, keyExpr: 'key[:4]' }),
  allowsOverlongKey: render('decode.py', { maxKeyGuard: '', keyExpr: 'key' }),
};

export const SUBMIT_VARIANTS = {
  ok: render('submit.py', { dedupGuard: DEDUP_GUARD }),
  noDedup: render('submit.py', { dedupGuard: '' }),
};

export const CORPUS_FILES = {
  'tests/corpus/orders/valid.json': '{"key":"ord-1","item":"book","qty":2}\n',
  'tests/corpus/orders/truncated.json': '{"key":"ord-1","it',
  'tests/corpus/orders/overlong.json': JSON.stringify({ key: 'k'.repeat(65), item: 'pen', qty: 1 }),
  'tests/corpus/orders/wrong_type.json': '{"key":123,"item":"pen","qty":"two"}\n',
};
