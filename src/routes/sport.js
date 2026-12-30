import { Router } from 'express';

const router = Router();
const API_BASE = 'https://v3.football.api-sports.io';
const KEY = () => (process.env.API_FOOTBALL_KEY || '').trim();
const cache = new Map();
const CACHE_TTL = { status: 60_000, fixtures: 60_000, live: 30_000 };

function cached(key, ttl) {
  const entry = cache.get(key);
  if (!entry || Date.now() - entry.at > ttl) return null;
  return entry.value;
}
function store(key, value) {
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 100) {
    const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at).slice(0, 25);
    for (const [k] of oldest) cache.delete(k);
  }
  return value;
}

async function apiFootball(path, query = '') {
  const key = KEY();
  if (!key) {
    const error = new Error('API_FOOTBALL_KEY tsy voafaritra ao amin’ny environment backend.');
    error.status = 503;
    throw error;
  }
  const url = new URL(`${API_BASE}${path}`);
  if (query) url.search = query;
  let response;
  try {
    response = await fetch(url, {
      headers: { 'x-apisports-key': key, 'Accept': 'application/json' },
      signal: AbortSignal.timeout(12_000),
    });
  } catch (cause) {
    const error = new Error('Tsy afaka nifandray tamin’ny API-Football. Andramo indray afaka kelikely.');
    error.status = 502;
    error.cause = cause;
    throw error;
  }
  let payload;
  try { payload = await response.json(); }
  catch {
    const error = new Error('Valiny tsy JSON no naverin’ny API-Football.');
    error.status = 502;
    throw error;
  }
  if (!response.ok || (payload.errors && Object.keys(payload.errors).length)) {
    const message = typeof payload.errors === 'string'
      ? payload.errors
      : Object.values(payload.errors || {}).flat().join('; ');
    const error = new Error(message || `API-Football HTTP ${response.status}`);
    error.status = response.status === 429 ? 429 : (response.status >= 400 && response.status < 500 ? 502 : 503);
    throw error;
  }
  return payload;
}

// Public diagnostic endpoint: does not return the API key or account identity.
router.get('/status', async (_req, res) => {
  const hit = cached('status', CACHE_TTL.status);
  if (hit) return res.json(hit);
  try {
    const payload = await apiFootball('/status');
    const account = payload.response?.account || {};
    const subscription = payload.response?.subscription || {};
    const requests = payload.response?.requests || {};
    const result = {
      ok: true,
      provider: 'API-Football',
      message: 'Connexion API-Football réussie.',
      subscription: {
        plan: subscription.plan || null,
        active: subscription.active ?? null,
        end: subscription.end || null,
      },
      requests: {
        current: requests.current ?? null,
        limit_day: requests.limit_day ?? null,
      },
      checkedAt: new Date().toISOString(),
    };
    return res.json(store('status', result));
  } catch (error) {
    return res.status(error.status || 502).json({
      ok: false, provider: 'API-Football',
      error: error.message || 'Tsy nahomby ny fanamarinana API-Football.',
      checkedAt: new Date().toISOString(),
    });
  }
});

router.get('/fixtures', async (req, res) => {
  const date = typeof req.query.date === 'string' ? req.query.date : '';
  const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  if (!parsedDate || Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
    return res.status(400).json({ error: 'Daty tsy mety. Ampiasao YYYY-MM-DD.' });
  }
  const timezone = typeof req.query.timezone === 'string' ? req.query.timezone : 'Indian/Antananarivo';
  if (timezone.length > 64 || !/^[A-Za-z_+-]+(?:\/[A-Za-z0-9_+.-]+)*$/.test(timezone)) {
    return res.status(400).json({ error: 'Timezone tsy mety.' });
  }
  const params = new URLSearchParams({ date, timezone });
  for (const field of ['league', 'season']) {
    if (req.query[field] !== undefined) {
      const value = String(req.query[field]);
      if (!/^\d{1,6}$/.test(value)) return res.status(400).json({ error: `${field} tsy mety.` });
      params.set(field, value);
    }
  }
  const key = `fixtures:${params.toString()}`;
  const hit = cached(key, CACHE_TTL.fixtures);
  if (hit) return res.json(hit);
  try {
    const payload = await apiFootball('/fixtures', params.toString());
    const result = { provider: 'API-Football', date, timezone, results: payload.results ?? 0, fixtures: payload.response ?? [], checkedAt: new Date().toISOString() };
    res.set('Cache-Control', 'public, max-age=30');
    return res.json(store(key, result));
  } catch (error) {
    return res.status(error.status || 502).json({ error: error.message || 'Tsy azo ny lisitry ny lalao.' });
  }
});

router.get('/live', async (_req, res) => {
  const hit = cached('live', CACHE_TTL.live);
  if (hit) return res.json(hit);
  try {
    const payload = await apiFootball('/fixtures', 'live=all');
    const result = { provider: 'API-Football', results: payload.results ?? 0, fixtures: payload.response ?? [], checkedAt: new Date().toISOString() };
    res.set('Cache-Control', 'public, max-age=15');
    return res.json(store('live', result));
  } catch (error) {
    return res.status(error.status || 502).json({ error: error.message || 'Tsy azo ny lalao mivantana.' });
  }
});

export default router;
