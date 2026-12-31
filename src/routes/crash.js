import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const call = (fn, args, status = 200) => async (req, res, next) => {
  try {
    const { data, error } = await req.supabase.rpc(fn, args(req));
    if (error) return res.status(400).json({ error: error.message });
    res.set('Cache-Control', 'no-store');
    return res.status(status).json(data);
  } catch (e) { return next(e); }
};

router.get('/:game/state', call('mb_crash_state', r => ({ p_game: r.params.game })));
router.post('/:game/bet', call('mb_crash_bet', r => ({
  p_game: r.params.game, p_stake: r.body?.stake, p_slot: r.body?.slot ?? 1, p_auto: r.body?.auto ?? null }), 201));
router.get('/:game/extra', call('mb_crash_extra', r => ({ p_game: r.params.game })));
router.post('/:game/chat', call('mb_crash_say', r => ({ p_game: r.params.game, p_body: String(r.body?.text || '') }), 201));
router.get('/:game/lists', call('mb_crash_lists', r => ({ p_game: r.params.game })));
router.post('/scratch', call('mb_scratch_play', r => ({ p_stake: r.body?.stake }), 201));
router.post('/play', call('mb_casino_play', r => ({ p_game: r.body?.game, p_choice: String(r.body?.choice), p_stake: r.body?.stake }), 201));
router.post('/cancel', call('mb_crash_cancel', r => ({ p_bet: r.body?.betId })));
router.post('/cashout', call('mb_crash_cashout', r => ({ p_bet: r.body?.betId })));

// Fait tourner les jeux même sans joueur connecté.
const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
if (url && key) {
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  let busy = false;
  setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      const { error } = await admin.rpc('mb_crash_tick');
      if (error) console.error('[crash-tick]', error.message);
    } catch (e) { console.error('[crash-tick]', e.message); }
    finally { busy = false; }
  }, 1000).unref();
} else console.warn('[crash-tick] désactivé : sans SUPABASE_SERVICE_ROLE_KEY, les tours n’avancent que si un joueur est connecté.');

export default router;
