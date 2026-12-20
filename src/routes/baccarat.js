import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { requireAuth } from '../middleware/auth.js';
import { BACCARAT_RULES, validateBaccaratBet } from '../native/baccarat.js';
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
router.get('/rules', (_req, res) => res.json({ game: 'baccarat', ...BACCARAT_RULES }));
router.post('/bet', async (req, res) => {
  try {
    const input = validateBaccaratBet({ stake: req.body?.stake, bet: req.body?.bet, reference: req.body?.reference });
    const { data, error } = await getAdminClient().rpc('madbet_baccarat_bet', {
      p_user_id: req.user.id, p_reference: input.reference, p_stake: input.stake, p_bet: input.bet
    });
    if (error) {
      const message = error.message || 'Impossible de traiter ce pari Baccarat.';
      const status = /solde|mise|pari|référence|paramètres/i.test(message) ? 400 : 503;
      return res.status(status).json({ error: message });
    }
    res.set('Cache-Control', 'no-store');
    return res.status(200).json(data);
  } catch (error) { return res.status(400).json({ error: error.message || 'Pari Baccarat invalide.' }); }
});
router.get('/history', async (req, res) => {
  const limit = Math.max(1, Math.min(100, Math.trunc(Number(req.query.limit) || 30)));
  const { data, error } = await req.supabase.from('madbet_baccarat_rounds')
    .select('reference,stake,bet,player_cards,banker_cards,player_total,banker_total,winner,payout,net_result,balance_after,created_at')
    .eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(limit);
  if (error) return res.status(503).json({ error: 'Historique Baccarat temporairement indisponible.' });
  res.set('Cache-Control', 'no-store');
  return res.json(Array.isArray(data) ? data : []);
});
export default router;
