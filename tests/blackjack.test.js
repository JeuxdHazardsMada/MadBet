import test from 'node:test';
import assert from 'node:assert/strict';
import { cardValue, handValue, evaluateInitialHand, validateBlackjackAction } from '../src/native/blackjack.js';

test('card ranks value ace as eleven and face cards as ten', () => {
  assert.equal(cardValue(0), 11);
  assert.equal(cardValue(9), 10);
  assert.equal(cardValue(12), 10);
  assert.equal(cardValue(1), 2);
});

test('hand total downgrades aces to avoid bust where possible', () => {
  assert.deepEqual(handValue([0, 9]), { total: 21, soft: true });
  assert.deepEqual(handValue([0, 13, 22]), { total: 12, soft: false });
});

test('natural blackjack pays 3:2 gross, natural push returns stake', () => {
  assert.deepEqual(evaluateInitialHand([0, 9], [14, 22], 4000), { status: 'blackjack', payout: 10000 });
  assert.deepEqual(evaluateInitialHand([0, 9], [26, 35], 4000), { status: 'push', payout: 4000 });
});

test('action validation enforces stake and idempotency identifiers', () => {
  assert.equal(validateBlackjackAction({ action: 'deal', stake: 400, reference: 'hand_00001', actionId: 'action_001' }).action, 'deal');
  assert.throws(() => validateBlackjackAction({ action: 'deal', stake: 399, reference: 'hand_00001', actionId: 'action_001' }));
  assert.throws(() => validateBlackjackAction({ action: 'double', reference: 'hand_00001', actionId: 'action_001' }));
});
