export const BACCARAT_MIN_STAKE = 400;
export const BACCARAT_MAX_STAKE = 500_000;
export const BACCARAT_RULES = Object.freeze({
  variant: 'Punto Banco', deckCount: 8, minimumStake: BACCARAT_MIN_STAKE,
  maximumStake: BACCARAT_MAX_STAKE,
  bets: { player: { grossMultiplier: 2 }, banker: { grossMultiplier: 1.95, commission: '5%' }, tie: { grossMultiplier: 9 } },
  natural: '8 or 9; drawing stops', playerDraw: '0–5 draws; 6–7 stands',
  bankerDraw: 'standard third-card table',
  payoutMeaning: 'gross payout includes returned stake'
});
export function validateBaccaratBet({ stake, bet, reference }) {
  const amount = Number(stake);
  const side = String(bet || '').toLowerCase();
  const ref = String(reference || '');
  if (!Number.isSafeInteger(amount) || amount < BACCARAT_MIN_STAKE || amount > BACCARAT_MAX_STAKE)
    throw new Error(`La mise doit être comprise entre ${BACCARAT_MIN_STAKE} et ${BACCARAT_MAX_STAKE} MGA.`);
  if (!['player', 'banker', 'tie'].includes(side)) throw new Error('Pari Baccarat invalide.');
  if (!/^[A-Za-z0-9:_-]{8,80}$/.test(ref)) throw new Error('Référence de partie invalide.');
  return { stake: amount, bet: side, reference: ref };
}
export function baccaratValue(card) {
  if (!Number.isInteger(card) || card < 0 || card > 51) throw new Error('Carte invalide.');
  const rank = card % 13;
  return rank === 0 ? 1 : rank >= 9 ? 0 : rank + 1;
}
export function baccaratTotal(cards) { return cards.reduce((sum, card) => sum + baccaratValue(card), 0) % 10; }
