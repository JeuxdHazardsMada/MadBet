import { Router } from 'express';
import rouletteRoutes from './roulette.js';
import blackjackRoutes from './blackjack.js';
import baccaratRoutes from './baccarat.js';
import instantRoutes from './instant.js';
import slotsRoutes from './slots.js';
import luckyWheelRoutes from './lucky-wheel.js';
import { requireAuth } from '../middleware/auth.js';

/**
 * Point d'entrée unique des API des 11 jeux MadBet.
 * Les 9 jeux RNG réutilisent leurs routeurs existants afin de conserver
 * validation, authentification, historique et RPC Supabase déjà implémentés.
 */
const games = Router();
games.use('/roulette', rouletteRoutes);
games.use('/blackjack', blackjackRoutes);
games.use('/baccarat', baccaratRoutes);
games.use('/instant', instantRoutes); // Plinko + Dice
games.use('/slots', slotsRoutes); // 777 + Fruit + Gems
games.use('/lucky-wheel', luckyWheelRoutes);

// Les deux jeux Live restent bloqués tant qu'un fournisseur Live Dealer réel
// (vidéo, tables, événements et règlement des paris) n'est pas intégré.
const liveUnavailable = (game) => (_req, res) => res.status(501).json({
  game,
  status: 'provider_required',
  error: 'Un fournisseur Live Dealer réel et son flux vidéo doivent être intégrés avant activation.'
});
for (const [path, game] of [
  ['/live-roulette', 'live-roulette'],
  ['/live-baccarat', 'live-baccarat']
]) {
  games.get(`${path}/status`, requireAuth, liveUnavailable(game));
  games.post(`${path}/bet`, requireAuth, liveUnavailable(game));
}

export default games;
