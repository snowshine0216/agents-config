// The guarded call wrapper: a fake live client is blocked at zero budget and at each ceiling.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { LIB } from './eval-suite-helpers.mjs';

const { createGuard } = await import(join(LIB, 'guard.mjs'));
const usd = (amount) => ({ amount, currency: 'USD' });
const limits = (edit) => ({ spend: usd(10), calls: 10, retries: 0, requestTimeoutMs: 1000, ...edit });
const fake = (answer = async () => ({ value: 'ok', usage: { cost: usd(1) } })) => {
  let seen = [];
  return { seen: () => seen, send: (args) => { seen = [...seen, args]; return answer(args); } };
};
const settle = (guard, client, n, cost = usd(1)) =>
  Promise.allSettled(Array.from({ length: n }, () => guard.call({ worstCost: cost, send: client.send })));

test('zero budget blocks every live call, even a free one', async () => {
  for (const ceiling of [{ spend: usd(0) }, { calls: 0 }]) {
    const client = fake();
    const guard = createGuard(limits(ceiling));
    const out = await settle(guard, client, 3, usd(0));
    assert.deepEqual([client.seen().length, out.map((o) => o.status)], [0, ['rejected', 'rejected', 'rejected']]);
    assert.ok(guard.stopped());
  }
});

test('stops at the spend ceiling by reserving the worst case before dispatch', async () => {
  const client = fake(async () => ({ value: 'ok', usage: { cost: null } }));
  const guard = createGuard(limits({ spend: usd(2.5) }));
  await settle(guard, client, 5);
  assert.deepEqual([client.seen().length, guard.stopped()], [2, 'spend']);
});

test('a known actual cost releases the rest of the reservation', async () => {
  const client = fake(async () => ({ value: 'ok', usage: { cost: usd(0.1) } }));
  const guard = createGuard(limits({ spend: usd(2) }));
  for (const _ of [1, 2, 3]) await guard.call({ worstCost: usd(1), send: client.send });
  assert.deepEqual([client.seen().length, guard.stopped()], [3, null]);
});

test('an actual cost above the ceiling stops the run', async () => {
  const guard = createGuard(limits({ spend: usd(2) }));
  await guard.call({ worstCost: usd(1), send: fake(async () => ({ value: 1, usage: { cost: usd(9) } })).send });
  assert.equal(guard.stopped(), 'spend');
});

test('stops at the calls ceiling, also for parallel calls', async () => {
  const client = fake();
  const guard = createGuard(limits({ calls: 2 }));
  await settle(guard, client, 6);
  assert.deepEqual([client.seen().length, guard.stopped()], [2, 'calls']);
});

test('parallel calls cannot exceed the spend ceiling', async () => {
  const client = fake(() => new Promise((done) => setTimeout(() => done({ value: 1, usage: {} }), 5)));
  const guard = createGuard(limits({ spend: usd(3) }));
  await settle(guard, client, 8);
  assert.equal(client.seen().length, 3);
});

test('a request ends at its retry ceiling and the run goes on', async () => {
  const client = fake(async () => { throw new Error('503'); });
  const guard = createGuard(limits({ retries: 2 }));
  for (const sent of [3, 6]) {
    const [out] = await settle(guard, client, 1);
    assert.deepEqual([out.status, client.seen().length, guard.stopped()], ['rejected', sent, null]);
  }
});

test('retries that reach the calls ceiling stop the run', async () => {
  const client = fake(async () => { throw new Error('503'); });
  const guard = createGuard(limits({ calls: 2, retries: 5 }));
  await settle(guard, client, 1);
  assert.deepEqual([client.seen().length, guard.stopped()], [2, 'calls']);
});

test('a request ends at its time ceiling, is aborted, and the run goes on', async () => {
  const client = fake(() => new Promise(() => {}));
  const guard = createGuard(limits({ requestTimeoutMs: 10 }));
  const [first] = await settle(guard, client, 1);
  await settle(guard, client, 1);
  assert.deepEqual([first.reason.timedOut, client.seen().length, guard.stopped()], [true, 2, null]);
  assert.equal(client.seen()[0].signal.aborted, true);
});

test('a call without a usable worst-case cost is never sent', async () => {
  for (const cost of [undefined, usd(-1), usd(NaN), { amount: 1, currency: 'CNY' }]) {
    const client = fake();
    await assert.rejects(createGuard(limits()).call({ worstCost: cost, send: client.send }));
    assert.equal(client.seen().length, 0);
  }
});

test('a ceiling that is not a number blocks every call', async () => {
  for (const edit of [{ spend: usd('10') }, { spend: usd(undefined) }, { calls: undefined }]) {
    const client = fake();
    await settle(createGuard(limits(edit)), client, 1);
    assert.equal(client.seen().length, 0, JSON.stringify(edit));
  }
});

test('a reply with a null usage is not retried', async () => {
  const client = fake(async () => ({ value: 'ok', usage: null }));
  const value = await createGuard(limits({ retries: 3 })).call({ worstCost: usd(1), send: client.send });
  assert.deepEqual([value, client.seen().length], ['ok', 1]);
});
