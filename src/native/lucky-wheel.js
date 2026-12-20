export const WHEEL_SEGMENTS = Object.freeze([
  { id: 'lose', label: 'Perdu', multiplier: 0, weight: 20 },
  { id: 'half', label: '0.5×', multiplier: 0.5, weight: 25 },
  { id: 'one', label: '1×', multiplier: 1, weight: 25 },
  { id: 'one-two', label: '1.2×', multiplier: 1.2, weight: 12 },
  { id: 'one-five', label: '1.5×', multiplier: 1.5, weight: 8 },
  { id: 'two', label: '2×', multiplier: 2, weight: 5 },
  { id: 'three', label: '3×', multiplier: 3, weight: 3 },
  { id: 'five', label: '5×', multiplier: 5, weight: 1 },
  { id: 'ten', label: '10×', multiplier: 10, weight: 1 },
]);
export const WHEEL_PAYOUTS = Object.freeze(Object.fromEntries(WHEEL_SEGMENTS.map(s => [s.id, s.multiplier])));
export function validateWheelSpin(body = {}) {
  const stake = Number(body.stake);
  const reference = String(body.reference || '');
  if (!Number.isSafeInteger(stake) || stake < 400 || stake > 500000) throw new Error('La mise doit être comprise entre 400 et 500 000 MGA.');
  if (!/^[A-Za-z0-9:_-]{8,80}$/.test(reference)) throw new Error('Référence de tour invalide (8 à 80 caractères).');
  return { stake, reference };
}
