import test from 'node:test';
import assert from 'node:assert/strict';
import { validateBaccaratBet, baccaratValue, baccaratTotal, BACCARAT_RULES } from '../src/native/baccarat.js';
test('rules expose the Punto Banco bet set and limits',()=>{ assert.deepEqual(Object.keys(BACCARAT_RULES.bets),['player','banker','tie']); assert.equal(BACCARAT_RULES.minimumStake,400); });
test('validates a player bet',()=>{ assert.deepEqual(validateBaccaratBet({stake:400,bet:'player',reference:'round_1234'}),{stake:400,bet:'player',reference:'round_1234'}); });
test('rejects invalid stake, side and reference',()=>{ assert.throws(()=>validateBaccaratBet({stake:399,bet:'player',reference:'round_1234'})); assert.throws(()=>validateBaccaratBet({stake:400,bet:'dragon',reference:'round_1234'})); assert.throws(()=>validateBaccaratBet({stake:400,bet:'tie',reference:'x'})); });
test('maps baccarat card values correctly',()=>{ assert.equal(baccaratValue(0),1); assert.equal(baccaratValue(9),0); assert.equal(baccaratValue(10),0); assert.equal(baccaratValue(12),0); });
test('totals wrap modulo ten',()=>{ assert.equal(baccaratTotal([0,1]),3); assert.equal(baccaratTotal([8,9]),9); });
