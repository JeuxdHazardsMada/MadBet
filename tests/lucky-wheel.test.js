import test from 'node:test';
import assert from 'node:assert/strict';
import { WHEEL_SEGMENTS, WHEEL_PAYOUTS, validateWheelSpin } from '../src/native/lucky-wheel.js';
test('wheel distribution weights sum to 100 and define 9 segments',()=>{
 assert.equal(WHEEL_SEGMENTS.length,9);
 assert.equal(WHEEL_SEGMENTS.reduce((n,s)=>n+s.weight,0),100);
});
test('weighted theoretical gross return is 97.9%',()=>{
 const r=WHEEL_SEGMENTS.reduce((n,s)=>n+s.weight*s.multiplier/100,0);
 assert.equal(Number(r.toFixed(3)),0.979);
});
test('payout map matches segment definitions',()=>{
 for (const s of WHEEL_SEGMENTS) assert.equal(WHEEL_PAYOUTS[s.id],s.multiplier);
});
test('accepts valid MGA stake and reference',()=>{
 assert.deepEqual(validateWheelSpin({stake:400,reference:'wheel:12345678'}),{stake:400,reference:'wheel:12345678'});
});
test('rejects invalid stake and reference',()=>{
 assert.throws(()=>validateWheelSpin({stake:399,reference:'wheel:12345678'}));
 assert.throws(()=>validateWheelSpin({stake:500001,reference:'wheel:12345678'}));
 assert.throws(()=>validateWheelSpin({stake:400,reference:'bad'}));
});
