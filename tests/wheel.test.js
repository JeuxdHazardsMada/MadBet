import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateWheelSector, validateWheelSpin, WHEEL_SECTORS } from '../src/native/wheel.js';
test('wheel stake boundaries and reference', () => {
  assert.deepEqual(validateWheelSpin({stake:400,reference:'wheel:abc12345'}), {stake:400,reference:'wheel:abc12345'});
  assert.equal(validateWheelSpin({stake:500000,reference:'wheel:abc12345'}).stake,500000);
});
test('wheel rejects invalid stake and reference', () => {
  for (const stake of [399,500001,400.5,'NaN']) assert.throws(() => validateWheelSpin({stake,reference:'wheel:abc12345'}));
  assert.throws(() => validateWheelSpin({stake:400,reference:'bad'}));
});
test('wheel has twelve expected sectors', () => {
  assert.equal(WHEEL_SECTORS.length,12);
  assert.deepEqual(WHEEL_SECTORS.map(s=>s.multiplier),[0,0,0,0,0.5,0.5,0.5,1,1,1,1.5,3]);
});
test('sector evaluation validates index', () => {
  assert.equal(evaluateWheelSector(11).multiplier,3);
  assert.equal(evaluateWheelSector(4).label,'0.5x');
  for (const i of [-1,12,1.2,'2']) assert.throws(()=>evaluateWheelSector(i));
});
