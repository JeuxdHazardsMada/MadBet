export const WHEEL_MIN_STAKE = 400;
export const WHEEL_MAX_STAKE = 500_000;

// Twelve equal sectors; multipliers are gross (the stake is included).
export const WHEEL_SECTORS = Object.freeze([
  { id: 0, multiplier: 0, label: '0x' }, { id: 1, multiplier: 0, label: '0x' },
  { id: 2, multiplier: 0, label: '0x' }, { id: 3, multiplier: 0, label: '0x' },
  { id: 4, multiplier: 0.5, label: '0.5x' }, { id: 5, multiplier: 0.5, label: '0.5x' },
  { id: 6, multiplier: 0.5, label: '0.5x' }, { id: 7, multiplier: 1, label: '1x' },
  { id: 8, multiplier: 1, label: '1x' }, { id: 9, multiplier: 1, label: '1x' },
  { id: 10, multiplier: 1.5, label: '1.5x' }, { id: 11, multiplier: 3, label: '3x' },
]);
export function validateWheelSpin({ stake, reference }) {
  const amount = Number(stake);
  if (!Number.isSafeInteger(amount) || amount < WHEEL_MIN_STAKE || amount > WHEEL_MAX_STAKE) throw new Error('La mise doit être comprise entre 400 et 500000 MGA.');
  const ref = String(reference || '');
  if (!/^[A-Za-z0-9:_-]{8,80}$/.test(ref)) throw new Error('Référence de partie invalide.');
  return { stake: amount, reference: ref };
}
export function evaluateWheelSector(index) {
  if (!Number.isInteger(index) || index < 0 || index >= WHEEL_SECTORS.length) throw new Error('Secteur de roue invalide.');
  return WHEEL_SECTORS[index];
}
