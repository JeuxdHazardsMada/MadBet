export const INSTANT_MIN_STAKE = 400;
export const INSTANT_MAX_STAKE = 500_000;
export const PLINKO_TABLES = Object.freeze({
  low: [5.6, 2.1, 1.1, 1.0, 0.5, 1.0, 1.1, 2.1, 5.6],
  medium: [13, 3, 1.3, 0.7, 0.4, 0.7, 1.3, 3, 13],
  high: [29, 4, 1.5, 0.3, 0.2, 0.3, 1.5, 4, 29]
});
export function validateStake(stake) {
  const n = Number(stake);
  if (!Number.isSafeInteger(n) || n < INSTANT_MIN_STAKE || n > INSTANT_MAX_STAKE) throw new Error(`La mise doit être comprise entre ${INSTANT_MIN_STAKE} et ${INSTANT_MAX_STAKE} MGA.`);
  return n;
}
export function validatePlinko({ stake, risk = 'medium', reference }) {
  const amount = validateStake(stake);
  const level = String(risk).toLowerCase();
  if (!Object.hasOwn(PLINKO_TABLES, level)) throw new Error('Risque Plinko invalide.');
  const ref = String(reference || '');
  if (!/^[A-Za-z0-9:_-]{8,80}$/.test(ref)) throw new Error('Référence de partie invalide.');
  return { stake: amount, risk: level, reference: ref };
}
export function validateDice({ stake, target, direction, reference }) {
  const amount = validateStake(stake), line = Number(target), side = String(direction || '').toLowerCase();
  if (!Number.isInteger(line) || line < 2 || line > 98) throw new Error('Le seuil Dice doit être compris entre 2 et 98.');
  if (!['over', 'under'].includes(side)) throw new Error('Choix Dice invalide.');
  const ref = String(reference || '');
  if (!/^[A-Za-z0-9:_-]{8,80}$/.test(ref)) throw new Error('Référence de partie invalide.');
  return { stake: amount, target: line, direction: side, reference: ref };
}
export function plinkoPayout(stake, risk, slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot > 8) throw new Error('Case Plinko invalide.');
  return Math.floor(validateStake(stake) * PLINKO_TABLES[risk][slot]);
}
export function dicePayout(stake, target) { return Math.floor(validateStake(stake) * 98 / (98 - target)); }
