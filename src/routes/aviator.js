import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

function fail(res, error, status = 400) {
  return res.status(status).json({ error: error?.message || 'Erreur Aviator GM.' });
}

router.get('/state', async (req, res) => {
  const { data, error } = await req.supabase.rpc('klsbet_aviator_state');
  if (error) return fail(res, error, 503);
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.set('Pragma', 'no-cache');
  return res.json(data);
});

router.get('/proofs', async (req, res) => {
  const limit = Math.max(1, Math.min(100, Number(req.query.limit) || 30));
  const { data, error } = await req.supabase.rpc('klsbet_aviator_list_proofs', { p_limit: limit });
  if (error) return fail(res, error, 503);
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.set('Pragma', 'no-cache');
  return res.json(Array.isArray(data) ? data : []);
});

router.get('/proof/:roundId', async (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.roundId)) return res.status(400).json({ error: 'Identifiant de tour invalide.' });
  const { data, error } = await req.supabase.rpc('klsbet_aviator_get_proof', { p_round_id: req.params.roundId });
  if (error) return fail(res, error, 404);
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate');
  return res.json(data);
});

router.get('/round/:roundId/activity', async (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.roundId)) return res.status(400).json({ error: 'Identifiant de tour invalide.' });
  const { data, error } = await req.supabase.rpc('klsbet_aviator_public_history', { p_round_id: req.params.roundId });
  if (error) return fail(res, error, 503);
  return res.json(data || {});
});

router.get('/round/:roundId/stats', async (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.roundId)) return res.status(400).json({ error: 'Identifiant de tour invalide.' });
  const { data, error } = await req.supabase.rpc('klsbet_aviator_round_stats', { p_round_id: req.params.roundId });
  if (error) return fail(res, error, 503);
  return res.json(data || {});
});

router.get('/bets', async (req, res) => {
  const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 100));
  const { data, error } = await req.supabase.rpc('klsbet_aviator_my_bets', { p_limit: limit });
  if (error) return fail(res, error, 503);
  return res.json(Array.isArray(data) ? data : []);
});

router.post('/bet', async (req, res) => {
  const slot = String(req.body?.slot || '');
  const stake = Number(req.body?.stake);
  if (!['one', 'two'].includes(slot) || !Number.isSafeInteger(stake) || stake < 400 || stake > 500000) {
    return res.status(400).json({ error: 'Mise Aviator invalide : 400 à 500 000 MGA.' });
  }
  const { data, error } = await req.supabase.rpc('klsbet_aviator_place_bet', { p_slot: slot, p_stake: stake });
  if (error) return fail(res, error);
  return res.status(201).json(data);
});

router.post('/cashout', async (req, res) => {
  const betId = String(req.body?.betId || '');
  if (!/^[0-9a-f-]{36}$/i.test(betId)) return res.status(400).json({ error: 'Identifiant de mise invalide.' });
  const { data, error } = await req.supabase.rpc('klsbet_aviator_cashout', { p_bet_id: betId });
  if (error) return fail(res, error);
  return res.json(data);
});

export default router;
