import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { requireAuth } from '../middleware/auth.js';
import { ROULETTE_RULES, validateRouletteBet } from '../native/roulette.js';

const router = Router();
router.use(requireAuth);

let adminClient;
function getAdminClient() {
  if (adminClient) return adminClient;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('SUPABASE_SERVICE_ROLE_KEY manquant côté serveur.');
  adminClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  return adminClient;
}

function safeReference(value) {
  const reference = String(value || '');
  if (!/^[A-Za-z0-9:_-]{8,80}$/.test(reference)) throw new Error('Référence de pari invalide.');
  return reference;
}

router.get('/rules', (_req, res) => res.json({ game: 'roulette', ...ROULETTE_RULES }));

router.post('/spin', async (req, res) => {
  try {
    const bet = validateRouletteBet({
      stake: Number(req.body?.stake),
      betType: String(req.body?.betType || ''),
      selection: req.body?.selection
    });
    const reference = safeReference(req.body?.reference);
    const { data, error } = await getAdminClient().rpc('madbet_roulette_spin', {
      p_user_id: req.user.id,
      p_reference: reference,
      p_stake: bet.stake,
      p_bet_type: bet.betType,
      p_selection: bet.selection
    });
    if (error) {
      const message = error.message || 'Impossible de terminer le pari Roulette.';
      const status = /solde|mise|paramètres|référence|sélection/i.test(message) ? 400 : 503;
      return res.status(status).json({ error: message });
    }
    res.set('Cache-Control', 'no-store');
    return res.status(201).json(data);
  } catch (error) {
    return res.status(400).json({ error: error.message || 'Pari Roulette invalide.' });
  }
});

router.get('/history', async (req, res) => {
  const rawLimit = Number(req.query.limit) || 30;
  const limit = Math.max(1, Math.min(100, Math.trunc(rawLimit)));
  const { data, error } = await req.supabase
    .from('madbet_roulette_spins')
    .select('id,reference,stake,bet_type,selection,result_number,result_color,gross_payout,net_result,balance_after,created_at')
    .eq('user_id', req.user.id)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) return res.status(503).json({ error: 'Historique Roulette temporairement indisponible.' });
  res.set('Cache-Control', 'no-store');
  return res.json(Array.isArray(data) ? data : []);
});

export default router;
