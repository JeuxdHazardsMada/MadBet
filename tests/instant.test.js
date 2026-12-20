import test from 'node:test';
import assert from 'node:assert/strict';
import { validateStake, validatePlinko, validateDice, plinkoPayout, dicePayout, PLINKO_TABLES } from '../src/native/instant.js';
test('stake boundaries',()=>{assert.equal(validateStake(400),400);assert.equal(validateStake(500000),500000);assert.throws(()=>validateStake(399));assert.throws(()=>validateStake(500001));});
test('Plinko validates risk, reference and stake',()=>{assert.deepEqual(validatePlinko({stake:400,risk:'HIGH',reference:'plinko:123456'}),{stake:400,risk:'high',reference:'plinko:123456'});assert.throws(()=>validatePlinko({stake:500,risk:'extreme',reference:'plinko:123456'}));});
test('Plinko payout table covers nine slots',()=>{for(const risk of Object.keys(PLINKO_TABLES)){assert.equal(PLINKO_TABLES[risk].length,9);assert.equal(plinkoPayout(1000,risk,4),Math.floor(1000*PLINKO_TABLES[risk][4]));}assert.throws(()=>plinkoPayout(1000,'low',9));});
test('Dice validates threshold and direction',()=>{assert.equal(validateDice({stake:400,target:50,direction:'over',reference:'dice:123456'}).target,50);assert.throws(()=>validateDice({stake:400,target:1,direction:'over',reference:'dice:123456'}));assert.throws(()=>validateDice({stake:400,target:50,direction:'side',reference:'dice:123456'}));});
test('Dice payout uses 2 percent house edge formula',()=>{assert.equal(dicePayout(1000,50),2041);assert.equal(dicePayout(1000,2),1020);});
