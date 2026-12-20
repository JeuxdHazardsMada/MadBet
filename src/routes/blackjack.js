import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { requireAuth } from '../middleware/auth.js';
import { BLACKJACK_RULES, validateBlackjackAction } from '../native/blackjack.js';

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

router.get('/rules', (_req, res) => res.json({ game: 'blackjack', ...BLACKJACK_RULES }));

router.post('/action', async (req, res) => {
  try {
    const input = validateBlackjackAction({
      action: req.body?.action,
      stake: req.body?.stake === undefined ? undefined : Number(req.body.stake),
      reference: req.body?.reference,
      actionId: req.body?.actionId
    });
    const { data, error } = await getAdminClient().rpc('madbet_blackjack_action', {
      p_user_id: req.user.id,
      p_reference: input.reference,
      p_action_id: input.actionId,
      p_action: input.action,
      p_stake: input.action === 'deal' ? input.stake : null
    });
    if (error) {
      const message = error.message || 'Impossible de traiter cette action Blackjack.';
      const status = /solde|mise|partie|action|référence|identifiant|paramètres/i.test(message) ? 400 : 503;
      return res.status(status).json({ error: message });
    }
    res.set('Cache-Control', 'no-store');
    return res.status(200).json(data);
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Action Blackjack invalide.' });
  }
});

router.get('/history', async (req, res) => {
  const rawLimit = Number(req.query.limit) || 30;
  const limit = Math.max(1, Math.min(100, Math.trunc(rawLimit)));
  const { data, error } = await req.supabase
    .from('madbet_blackjack_hands')
    .select('reference,stake,player_cards,dealer_cards,status,payout,net_result,balance_after,created_at,settled_at')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return res.status(503).json({ error: 'Historique Blackjack temporairement indisponible.' });
  res.set('Cache-Control', 'no-store');
  return res.json(Array.isArray(data) ? data : []);
});

export default router;
