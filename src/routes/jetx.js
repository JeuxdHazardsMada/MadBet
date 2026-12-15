import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

function fail(res, error, status = 400) {
  return res.status(status).json({ error: error?.message || 'Erreur JetX.' });
}

router.get('/live', async (req, res) => {
  const { data, error } = await req.supabase.rpc('klsbet_jetx_live');
  if (error) return fail(res, error, 503);
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  return res.json(data);
});

router.get('/my-bet', async (req, res) => {
  const { data, error } = await req.supabase.rpc('klsbet_jetx_my_active_bet');
  if (error) return fail(res, error, 503);
  res.set('Cache-Control', 'no-store');
  return res.json(data || null);
});

router.get('/bets', async (req, res) => {
  const filter = ['all', 'previous', 'top'].includes(req.query.filter) ? req.query.filter : 'all';
  const { data, error } = await req.supabase.rpc('klsbet_jetx_bets', { p_filter: filter });
  if (error) return fail(res, error, 503);
  return res.json({ bets: Array.isArray(data) ? data : [] });
});


router.get('/my-bets', async (req, res) => {
  const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 100));
  const { data, error } = await req.supabase.rpc('klsbet_jetx_my_bets', { p_limit: limit });
  if (error) return fail(res, error, 503);
  return res.json(Array.isArray(data) ? data : []);
});

router.get('/activity', async (req, res) => {
  const { data, error } = await req.supabase.rpc('klsbet_jetx_activity');
  if (error) return fail(res, error, 503);
  return res.json(data || {});
});

router.post('/bet', async (req, res) => {
  const stake = Number(req.body?.stake);
  if (!Number.isSafeInteger(stake) || stake < 1000 || stake > 100000) {
    return res.status(400).json({ error: 'La mise doit être comprise entre 1 000 et 100 000 MGA.' });
  }
  const { data, error } = await req.supabase.rpc('klsbet_jetx_place_bet', { p_stake: stake });
  if (error) return fail(res, error);
  return res.status(201).json(data);
});

router.post('/cashout', async (req, res) => {
  const betId = String(req.body?.betId || '');
  const target = req.body?.target == null ? null : Number(req.body.target);
  if (!/^[0-9a-f-]{36}$/i.test(betId) || (target !== null && (!Number.isFinite(target) || target < 1.01 || target > 1000))) {
    return res.status(400).json({ error: 'Paramètres cashout invalides.' });
  }
  const { data, error } = await req.supabase.rpc('klsbet_jetx_cashout', { p_bet_id: betId, p_target: target });
  if (error) return fail(res, error);
  return res.json(data);
});

export default router;
