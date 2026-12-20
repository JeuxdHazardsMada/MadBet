export const BLACKJACK_MIN_STAKE = 400;
export const BLACKJACK_MAX_STAKE = 500_000;

export const BLACKJACK_RULES = Object.freeze({
  variant: 'Classic Blackjack',
  deckCount: 6,
  dealerStandsOn: 'soft-17',
  blackjackPayout: '3:2',
  standardWinPayout: '1:1',
  pushPayout: 'stake-returned',
  minimumStake: BLACKJACK_MIN_STAKE,
  maximumStake: BLACKJACK_MAX_STAKE,
  actions: ['deal', 'hit', 'stand']
});

export function validateBlackjackAction({ action, stake, reference, actionId }) {
  const normalizedAction = String(action || '').toLowerCase();
  if (!BLACKJACK_RULES.actions.includes(normalizedAction)) throw new Error('Action Blackjack invalide.');
  if (normalizedAction === 'deal' && (!Number.isSafeInteger(stake) || stake < BLACKJACK_MIN_STAKE || stake > BLACKJACK_MAX_STAKE)) {
    throw new Error(`La mise doit être comprise entre ${BLACKJACK_MIN_STAKE} et ${BLACKJACK_MAX_STAKE} MGA.`);
  }
  const safeRef = String(reference || '');
  const safeActionId = String(actionId || '');
  if (!/^[A-Za-z0-9:_-]{8,80}$/.test(safeRef)) throw new Error('Référence de partie invalide.');
  if (!/^[A-Za-z0-9:_-]{8,100}$/.test(safeActionId)) throw new Error('Identifiant d’action invalide.');
  return { action: normalizedAction, stake, reference: safeRef, actionId: safeActionId };
}

export function cardValue(card) {
  if (!Number.isInteger(card) || card < 0 || card > 51) throw new Error('Carte invalide.');
  const rank = card % 13;
  if (rank === 0) return 11;
  if (rank >= 9) return 10;
  return rank + 1;
}

export function handValue(cards) {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    const value = cardValue(card);
    total += value;
    if (value === 11) aces += 1;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return { total, soft: aces > 0 };
}

export function evaluateInitialHand(playerCards, dealerCards, stake) {
  const player = handValue(playerCards);
  const dealer = handValue(dealerCards);
  const playerNatural = playerCards.length === 2 && player.total === 21;
  const dealerNatural = dealerCards.length === 2 && dealer.total === 21;
  if (!playerNatural && !dealerNatural) return { status: 'active', payout: 0 };
  if (playerNatural && dealerNatural) return { status: 'push', payout: stake };
  if (playerNatural) return { status: 'blackjack', payout: stake * 2.5 };
  return { status: 'lost', payout: 0 };
}
