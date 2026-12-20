/**
 * MadBet Native Game Registry
 * Catalogue metadata and native wagering readiness.
 */
export const GAME_CATEGORIES = Object.freeze([
  { id: 'casino', title: 'CASINO', subtitle: 'CLASSIC CASINO GAMES', order: 1 },
  { id: 'instant-games', title: 'INSTANT GAMES', subtitle: 'FAST & EXCITING GAMES', order: 2 },
  { id: 'slots', title: 'SLOTS', subtitle: 'DISCOVER YOUR LUCK', order: 3 },
  { id: 'lucky-games', title: 'LUCKY GAMES', subtitle: 'SPIN YOUR LUCK', order: 4 },
  { id: 'live-casino', title: 'LIVE CASINO', subtitle: 'REAL-TIME CASINO EXPERIENCE', order: 5 }
]);

const implemented = {
  roulette: 'native-european-roulette',
  blackjack: 'native-classic-blackjack'
};

export const MADBET_GAMES = Object.freeze([
  { id: 'roulette', name: 'Roulette', category: 'casino', mode: 'rng', order: 1 },
  { id: 'blackjack', name: 'Blackjack', category: 'casino', mode: 'rng', order: 2 },
  { id: 'baccarat', name: 'Baccarat', category: 'casino', mode: 'rng', order: 3 },
  { id: 'plinko', name: 'Plinko', category: 'instant-games', mode: 'rng', order: 1 },
  { id: 'dice', name: 'Dice', category: 'instant-games', mode: 'rng', order: 2 },
  { id: 'slots-777', name: '777', category: 'slots', mode: 'rng', order: 1 },
  { id: 'slots-fruit', name: 'Fruit', category: 'slots', mode: 'rng', order: 2 },
  { id: 'slots-gems', name: 'Gems', category: 'slots', mode: 'rng', order: 3 },
  { id: 'lucky-wheel', name: 'Lucky Wheel', category: 'lucky-games', mode: 'rng', order: 1 },
  { id: 'live-roulette', name: 'Live Roulette', category: 'live-casino', mode: 'live', order: 1 },
  { id: 'live-baccarat', name: 'Live Baccarat', category: 'live-casino', mode: 'live', order: 2 }
].map(game => Object.freeze({
  ...game,
  implementation: implemented[game.id] || 'planned',
  wageringEnabled: Boolean(implemented[game.id])
})));

export function getGameById(id) {
  return MADBET_GAMES.find(game => game.id === id) || null;
}

export function getGamesCatalog() {
  return GAME_CATEGORIES.map(category => ({
    ...category,
    games: MADBET_GAMES.filter(game => game.category === category.id).sort((a, b) => a.order - b.order)
  }));
}
