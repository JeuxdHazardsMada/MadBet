import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { requireAuth } from '../middleware/auth.js';
import { WHEEL_SEGMENTS, WHEEL_PAYOUTS, validateWheelSpin } from '../native/lucky-wheel.js';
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
router.get('/rules', (_req, res) => res.json({ minimumStake: 400, maximumStake: 500000, currency: 'MGA', segments: WHEEL_SEGMENTS, payouts: WHEEL_PAYOUTS, payoutType: 'gross multiplier including returned stake', weightedRtp: 0.979 }));
router.post('/spin', async (req, res) => {
  try {
    const input = validateWheelSpin(req.body || {});
    const { data, error } = await getAdminClient().rpc('madbet_lucky_wheel_spin', { p_user_id: req.user.id, p_reference: input.reference, p_stake: input.stake });
    if (error) return res.status(/solde|mise|référence|roue/i.test(error.message || '') ? 400 : 503).json({ error: error.message || 'Lucky Wheel indisponible.' });
    res.set('Cache-Control', 'no-store'); return res.json(data);
  } catch (e) { return res.status(400).json({ error: e.message || 'Paramètres invalides.' }); }
});
router.get('/history', async (req, res) => {
  const limit = Math.max(1, Math.min(30, Math.trunc(Number(req.query.limit) || 30)));
  const { data, error } = await req.supabase.from('madbet_lucky_wheel_rounds').select('reference,stake,segment_id,segment_label,multiplier,payout,net_result,balance_after,created_at').eq('user_id', req.user.id).order('created_at', { ascending: false }).limit(limit);
  if (error) return res.status(503).json({ error: 'Historique temporairement indisponible.' });
  res.set('Cache-Control', 'no-store'); return res.json(data || []);
});
export default router;
