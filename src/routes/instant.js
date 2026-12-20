import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { requireAuth } from '../middleware/auth.js';
import { PLINKO_TABLES, validatePlinko, validateDice } from '../native/instant.js';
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
router.get('/rules', (_req, res) => res.json({ minimumStake: 400, maximumStake: 500000, plinko: { rows: 8, risks: PLINKO_TABLES }, dice: { targetRange: [2, 98], houseEdgePercent: 2, payout: 'floor(stake * 98 / (98 - target))' } }));
router.post('/plinko/drop', async (req, res) => {
  try {
    const input = validatePlinko(req.body || {});
    const { data, error } = await getAdminClient().rpc('madbet_plinko_drop', { p_user_id: req.user.id, p_reference: input.reference, p_stake: input.stake, p_risk: input.risk });
    if (error) return res.status(/solde|mise|référence|risque/i.test(error.message || '') ? 400 : 503).json({ error: error.message || 'Plinko indisponible.' });
    res.set('Cache-Control', 'no-store'); return res.json(data);
  } catch (e) { return res.status(400).json({ error: e.message || 'Paramètres Plinko invalides.' }); }
});
router.post('/dice/roll', async (req, res) => {
  try {
    const input = validateDice(req.body || {});
    const { data, error } = await getAdminClient().rpc('madbet_dice_roll', { p_user_id: req.user.id, p_reference: input.reference, p_stake: input.stake, p_target: input.target, p_direction: input.direction });
    if (error) return res.status(/solde|mise|référence|seuil|choix/i.test(error.message || '') ? 400 : 503).json({ error: error.message || 'Dice indisponible.' });
    res.set('Cache-Control', 'no-store'); return res.json(data);
  } catch (e) { return res.status(400).json({ error: e.message || 'Paramètres Dice invalides.' }); }
});
router.get('/:game/history', async (req, res) => {
  const game = String(req.params.game || '');
  if (!['plinko', 'dice'].includes(game)) return res.status(404).json({ error: 'Jeu introuvable.' });
  const limit = Math.max(1, Math.min(30, Math.trunc(Number(req.query.limit) || 30)));
  const table = game === 'plinko' ? 'madbet_plinko_rounds' : 'madbet_dice_rounds';
  const { data, error } = await req.supabase.from(table).select('*').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(limit);
  if (error) return res.status(503).json({ error: 'Historique temporairement indisponible.' });
  res.set('Cache-Control', 'no-store'); return res.json(data || []);
});
export default router;
