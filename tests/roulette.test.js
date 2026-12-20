import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRoulettePayout, getRouletteColor, validateRouletteBet } from '../src/native/roulette.js';

test('European roulette colors include zero as green', () => {
  assert.equal(getRouletteColor(0), 'green');
  assert.equal(getRouletteColor(1), 'red');
  assert.equal(getRouletteColor(2), 'black');
});

test('straight-up win pays 36x gross including stake', () => {
  assert.deepEqual(calculateRoulettePayout({ number: 17, betType: 'number', selection: '17', stake: 400 }),
    { won: true, grossPayout: 14400, color: 'black' });
});

test('zero loses even-money bets', () => {
  assert.equal(calculateRoulettePayout({ number: 0, betType: 'color', selection: 'red', stake: 400 }).grossPayout, 0);
  assert.equal(calculateRoulettePayout({ number: 0, betType: 'parity', selection: 'even', stake: 400 }).grossPayout, 0);
});

test('dozen and column bets pay 3x gross', () => {
  assert.equal(calculateRoulettePayout({ number: 12, betType: 'dozen', selection: '1', stake: 400 }).grossPayout, 1200);
  assert.equal(calculateRoulettePayout({ number: 10, betType: 'column', selection: '1', stake: 400 }).grossPayout, 1200);
});

test('stake and selection validation rejects invalid bets', () => {
  assert.throws(() => validateRouletteBet({ stake: 399, betType: 'color', selection: 'red' }));
  assert.throws(() => validateRouletteBet({ stake: 400, betType: 'number', selection: '37' }));
  assert.equal(validateRouletteBet({ stake: 400, betType: 'color', selection: 'RED' }).selection, 'red');
});
