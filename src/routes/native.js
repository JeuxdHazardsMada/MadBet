import { Router } from 'express';
import { MADBET_GAMES, GAME_CATEGORIES, getGameById, getGamesCatalog } from '../games/registry.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const API_VERSION = '1';

// Public, read-only capability and catalogue endpoints. No wallet or user data is exposed.
router.get('/health', (_req, res) => res.json({
  status: 'ok',
  service: 'MadBet Native API',
  apiVersion: API_VERSION,
  engine: 'madbet-native',
  catalogueGames: MADBET_GAMES.length,
  categories: GAME_CATEGORIES.length,
  wageringEnabled: false
}));

router.get('/catalog', (_req, res) => res.json({
  service: 'MadBet Native API',
  apiVersion: API_VERSION,
  categories: getGamesCatalog(),
  totalGames: MADBET_GAMES.length
}));

router.get('/games/:gameId', (req, res) => {
  const game = getGameById(req.params.gameId);
  if (!game) return res.status(404).json({ error: 'Jeu MadBet introuvable.' });
  const category = GAME_CATEGORIES.find(item => item.id === game.category);
  return res.json({ game, category: category || null });
});

// Authenticated identity check for future game sessions; intentionally no balance mutation.
router.get('/me', requireAuth, (req, res) => res.json({
  user: { id: req.user.id, email: req.user.email || null },
  engine: 'madbet-native',
  apiVersion: API_VERSION,
  availableGames: MADBET_GAMES.length,
  wageringEnabled: false
}));

export default router;
