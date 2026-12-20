import test from 'node:test';
import assert from 'node:assert/strict';
import { SLOT_SYMBOLS, SLOT_PAYOUTS, validateSlotSpin, evaluateSlot } from '../src/native/slots.js';
test('accepts each supported slot game', () => { for (const game of ['777','fruit','gems']) assert.equal(validateSlotSpin({stake:400,game,reference:'slot-ref-0001'}).game,game); });
test('rejects invalid stakes and game identifiers', () => { assert.throws(()=>validateSlotSpin({stake:399,game:'777',reference:'slot-ref-0001'})); assert.throws(()=>validateSlotSpin({stake:400,game:'other',reference:'slot-ref-0001'})); });
test('requires a valid idempotency reference', () => assert.throws(()=>validateSlotSpin({stake:400,game:'fruit',reference:'x'})));
test('pays only three matching symbols', () => { assert.deepEqual(evaluateSlot(['GEM','GEM','GEM']),{symbol:'GEM',multiplier:20}); assert.deepEqual(evaluateSlot(['GEM','GEM','SEVEN']),{symbol:null,multiplier:0}); });
test('all symbols have configured payouts', () => { assert.equal(SLOT_SYMBOLS.length,6); for (const symbol of SLOT_SYMBOLS) assert.ok(SLOT_PAYOUTS[symbol]>0); });
