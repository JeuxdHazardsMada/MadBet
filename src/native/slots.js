export const SLOT_MIN_STAKE = 400;
export const SLOT_MAX_STAKE = 500_000;
export const SLOT_SYMBOLS = Object.freeze(['CHERRY','LEMON','ORANGE','GRAPE','GEM','SEVEN']);
// Gross payout multipliers for three identical symbols on the centre payline.
export const SLOT_PAYOUTS = Object.freeze({ CHERRY: 2, LEMON: 3, ORANGE: 5, GRAPE: 8, GEM: 20, SEVEN: 100 });
export function validateSlotSpin({ stake, game, reference }) {
  const amount = Number(stake);
  if (!Number.isSafeInteger(amount) || amount < SLOT_MIN_STAKE || amount > SLOT_MAX_STAKE) throw new Error('La mise doit être comprise entre 400 et 500000 MGA.');
  const id = String(game || '').toLowerCase();
  if (!['777','fruit','gems'].includes(id)) throw new Error('Machine à sous invalide.');
  const ref = String(reference || '');
  if (!/^[A-Za-z0-9:_-]{8,80}$/.test(ref)) throw new Error('Référence de partie invalide.');
  return { stake: amount, game: id, reference: ref };
}
export function evaluateSlot(reels) {
  if (!Array.isArray(reels) || reels.length !== 3 || reels.some(x => !SLOT_SYMBOLS.includes(x))) throw new Error('Résultat de rouleaux invalide.');
  const symbol = reels[0] === reels[1] && reels[1] === reels[2] ? reels[0] : null;
  return { symbol, multiplier: symbol ? SLOT_PAYOUTS[symbol] : 0 };
}
