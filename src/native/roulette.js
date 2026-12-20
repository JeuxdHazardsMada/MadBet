export const ROULETTE_MIN_STAKE = 400;
export const ROULETTE_MAX_STAKE = 500_000;

export const RED_NUMBERS = Object.freeze([
  1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36
]);

export const ROULETTE_RULES = Object.freeze({
  variant: 'European Roulette',
  pockets: 37,
  minimumStake: ROULETTE_MIN_STAKE,
  maximumStake: ROULETTE_MAX_STAKE,
  bets: Object.freeze({
    number: { selections: '0..36', grossMultiplier: 36 },
    color: { selections: ['red', 'black'], grossMultiplier: 2 },
    parity: { selections: ['even', 'odd'], grossMultiplier: 2 },
    half: { selections: ['low', 'high'], grossMultiplier: 2 },
    dozen: { selections: ['1', '2', '3'], grossMultiplier: 3 },
    column: { selections: ['1', '2', '3'], grossMultiplier: 3 }
  })
});

export function validateRouletteBet({ stake, betType, selection }) {
  if (!Number.isSafeInteger(stake) || stake < ROULETTE_MIN_STAKE || stake > ROULETTE_MAX_STAKE) {
    throw new Error(`La mise doit être comprise entre ${ROULETTE_MIN_STAKE} et ${ROULETTE_MAX_STAKE} MGA.`);
  }
  if (!Object.hasOwn(ROULETTE_RULES.bets, betType)) throw new Error('Type de pari Roulette invalide.');
  const value = String(selection ?? '').toLowerCase();
  if (betType === 'number' && !/^(?:[0-9]|[12][0-9]|3[0-6])$/.test(value)) {
    throw new Error('Choisissez un numéro entre 0 et 36.');
  }
  if (betType === 'color' && !['red', 'black'].includes(value)) throw new Error('Couleur invalide.');
  if (betType === 'parity' && !['even', 'odd'].includes(value)) throw new Error('Parité invalide.');
  if (betType === 'half' && !['low', 'high'].includes(value)) throw new Error('Plage invalide.');
  if (['dozen', 'column'].includes(betType) && !['1', '2', '3'].includes(value)) {
    throw new Error('Sélection invalide : choisissez 1, 2 ou 3.');
  }
  return { stake, betType, selection: value };
}

export function getRouletteColor(number) {
  if (!Number.isInteger(number) || number < 0 || number > 36) throw new Error('Numéro Roulette invalide.');
  if (number === 0) return 'green';
  return RED_NUMBERS.includes(number) ? 'red' : 'black';
}

// Pure payout calculation used by automated tests and server-side validation.
// Returned amount is gross payout (stake included), or zero on a loss.
export function calculateRoulettePayout({ number, betType, selection, stake }) {
  const color = getRouletteColor(number);
  const pick = String(selection).toLowerCase();
  let won = false;
  let multiplier = 0;

  switch (betType) {
    case 'number': won = number === Number(pick); multiplier = 36; break;
    case 'color': won = color === pick; multiplier = 2; break;
    case 'parity': won = number !== 0 && (number % 2 === 0 ? 'even' : 'odd') === pick; multiplier = 2; break;
    case 'half': won = number !== 0 && (number <= 18 ? 'low' : 'high') === pick; multiplier = 2; break;
    case 'dozen': won = number !== 0 && Math.ceil(number / 12) === Number(pick); multiplier = 3; break;
    case 'column': {
      const column = number === 0 ? 0 : ((number - 1) % 3) + 1;
      won = column === Number(pick); multiplier = 3; break;
    }
    default: throw new Error('Type de pari Roulette invalide.');
  }
  return { won, grossPayout: won ? stake * multiplier : 0, color };
}
