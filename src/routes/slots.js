import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { requireAuth } from '../middleware/auth.js';
import { SLOT_PAYOUTS, SLOT_SYMBOLS, validateSlotSpin } from '../native/slots.js';
const router = Router();
router.use(requireAuth);
let adminClient;
function getAdminClient() {
  if (adminClient) return adminClient;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('SUPABASE_SERVICE_ROLE_KEY manquant côté serveur.');
  adminClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
  return adminClient;
}
router.get('/rules', (_req, res) => res.json({ minimumStake: 400, maximumStake: 500000, games: ['777','fruit','gems'], reels: 3, paylines: 1, symbols: SLOT_SYMBOLS, payouts: SLOT_PAYOUTS, payoutType: 'gross multiplier on three matching symbols' }));
router.post('/spin', async (req, res) => {
  try {
    const input = validateSlotSpin(req.body || {});
    const { data, error } = await getAdminClient().rpc('madbet_slots_spin', { p_user_id: req.user.id, p_reference: input.reference, p_stake: input.stake, p_game: input.game });
    if (error) return res.status(/solde|mise|référence|machine/i.test(error.message || '') ? 400 : 503).json({ error: error.message || 'Machine à sous indisponible.' });
    res.set('Cache-Control', 'no-store'); return res.json(data);
  } catch (e) { return res.status(400).json({ error: e.message || 'Paramètres invalides.' }); }
});
router.get('/:game/history', async (req, res) => {
  const game = String(req.params.game || '').toLowerCase();
  if (!['777','fruit','gems'].includes(game)) return res.status(404).json({ error: 'Jeu introuvable.' });
  const limit = Math.max(1, Math.min(30, Math.trunc(Number(req.query.limit) || 30)));
  const { data, error } = await req.supabase.from('madbet_slot_rounds').select('*').eq('user_id', req.user.id).eq('game', game).order('created_at', { ascending: false }).limit(limit);
  if (error) return res.status(503).json({ error: 'Historique temporairement indisponible.' });
  res.set('Cache-Control', 'no-store'); return res.json(data || []);
});
export default router;
