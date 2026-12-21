// Generated-input classes must report a positive executed count to prove anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePlan as evaluateStrict } from '../../scripts/trust-loop/rules.mjs';
import { CHECK_CLASSES } from '../../scripts/trust-loop/adapter.mjs';

const attempts = CHECK_CLASSES.map((c) => ({ class: c, status: 0 }));
const row = (name) => [{ name, ok: true, skipped: false }];
const planFor = (cls) => ({ obligations: [{ id: cls, rule: 'check.classes', class: cls }, { id: 'b', rule: 'behavior.proof', class: cls, assertions: ['w'] }], gaps: [], models: {} });
const evaluate = (cls, extra) => evaluateStrict({ plan: planFor(cls), results: [{ type: cls, assertions: row('w'), ...extra }], attempts });
const FIELD = { property: 'cases', fuzz: 'corpus' };

for (const cls of ['property', 'fuzz']) {
  test(`${cls}: a positive executed count proves both the class and the behavior`, () => {
    const res = evaluate(cls, { [FIELD[cls]]: 3 });
    assert.deepEqual([res.rules['check.classes'].verdict, res.rules['behavior.proof'].verdict], ['PASS', 'PASS']);
  });

  for (const [label, extra] of [['zero', { [FIELD[cls]]: 0 }], ['missing', {}], ['non-integer', { [FIELD[cls]]: '5' }]]) {
    test(`${cls}: a ${label} executed count is UNPROVEN for the class and the behavior`, () => {
      const res = evaluate(cls, extra);
      assert.deepEqual([res.rules['check.classes'].verdict, res.rules['behavior.proof'].verdict], ['UNPROVEN', 'UNPROVEN']);
      assert.match(res.rules['check.classes'].obligations[0].detail, /positive executed count/);
    });
  }
}

test('other classes do not need a count', () => {
  assert.equal(evaluate('unit', {}).rules['check.classes'].verdict, 'PASS');
});
