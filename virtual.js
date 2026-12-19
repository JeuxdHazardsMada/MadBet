import { Router } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
const PERIOD_MS = 120_000;
const ENGINE_VERSION = '1.0.0';
const COMPETITIONS = [
  { id: 'ucl', name: 'Champions League', country: 'Europe', badge: 'UCL' },
  { id: 'epl', name: 'Premier League', country: 'Angleterre', badge: 'EPL' },
  { id: 'wc', name: 'Coupe du Monde', country: 'International', badge: 'WC' },
  { id: 'bundesliga', name: 'Bundesliga', country: 'Allemagne', badge: 'BL' },
  { id: 'laliga', name: 'La Liga', country: 'Espagne', badge: 'LL' },
  { id: 'super-copa', name: 'Super Copa', country: 'International', badge: 'SC' },
];
const TEAMS = [
  ['Real Madrid','RMA'], ['FC Barcelona','BAR'], ['Manchester City','MCI'], ['Liverpool','LIV'],
  ['Arsenal','ARS'], ['Bayern Munich','BAY'], ['Borussia Dortmund','BVB'], ['Paris Saint-Germain','PSG'],
  ['Inter Milan','INT'], ['AC Milan','MIL'], ['Atlético Madrid','ATM'], ['Chelsea','CHE'],
  ['Juventus','JUV'], ['Napoli','NAP'], ['Benfica','BEN'], ['Ajax','AJA'],
  ['Tottenham','TOT'], ['Manchester United','MUN'], ['Leverkusen','LEV'], ['Sevilla','SEV'],
  ['Porto','POR'], ['Monaco','MON'], ['Newcastle','NEW'], ['Roma','ROM'],
];

const hash = value => {
  let h = 2166136261;
  for (const c of value) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
const pick = (seed, n) => seed % n;
const safeEqual = (a, b) => {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
};

// Secret serveur uniquement. Ne jamais placer cette clé dans app.js ou le navigateur.
function requireVirtualApiKey(req, res, next) {
  const configured = process.env.KLSBET_VIRTUAL_API_KEY || '';
  const supplied = req.get('x-klsbet-api-key') || '';
  if (configured.length < 32) {
    return res.status(503).json({ error: 'Clé API MadBet Virtuel non configurée côté serveur.' });
  }
  if (!supplied || !safeEqual(supplied, configured)) {
    return res.status(401).json({ error: 'Clé API MadBet invalide ou absente.' });
  }
  next();
}

function marketsFor(matchId) {
  const odds = (key, base, span = 140) => (base + (hash(`${matchId}:${key}`) % span) / 100).toFixed(2);
  return [
    { id:'1x2', name:'Résultat du match · 1X2', selections:[
      { id:'home', label:'1', detail:'Domicile', odds:odds('1',1.45) },
      { id:'draw', label:'X', detail:'Nul', odds:odds('X',2.85) },
      { id:'away', label:'2', detail:'Extérieur', odds:odds('2',1.65) },
    ]},
    { id:'double-chance', name:'Double chance', selections:[
      { id:'1x',label:'1X',detail:'Domicile ou nul',odds:odds('1X',1.18,55) },
      { id:'12',label:'12',detail:'Domicile ou extérieur',odds:odds('12',1.22,60) },
      { id:'x2',label:'X2',detail:'Nul ou extérieur',odds:odds('X2',1.25,65) },
    ]},
    { id:'goals', name:'Total de buts · 2,5', selections:[
      { id:'over',label:'Plus de 2,5',detail:'Over',odds:odds('O25',1.62) },
      { id:'under',label:'Moins de 2,5',detail:'Under',odds:odds('U25',1.72) },
    ]},
    { id:'btts', name:'Les deux équipes marquent', selections:[
      { id:'yes',label:'Oui',detail:'BTTS Oui',odds:odds('BTTSY',1.70) },
      { id:'no',label:'Non',detail:'BTTS Non',odds:odds('BTTSN',1.90) },
    ]},
  ];
}

// Calendrier global déterministe : deux utilisateurs obtiennent le même tour et le même score.
// Il s'agit d'événements de football virtuel créés par KLSBET, pas de matchs sportifs réels.
function fixtureFor(slot, index, now) {
  const competition = COMPETITIONS[index % COMPETITIONS.length];
  const seed = hash(`KLSBET-VIRTUAL:${slot}:${index}`);
  const homeIndex = pick(seed, TEAMS.length);
  let awayIndex = pick(seed >>> 3, TEAMS.length);
  if (awayIndex === homeIndex) awayIndex = (awayIndex + 5) % TEAMS.length;
  const kickoff = slot * PERIOD_MS + index * 6_000;
  const elapsed = Math.max(0, now - kickoff);
  const status = now < kickoff ? 'upcoming' : elapsed < 115_000 ? 'live' : 'finished';
  const minute = Math.min(90, Math.floor(elapsed * 90 / 115_000));
  const homeGoals = status === 'upcoming' ? null : pick(hash(`H:${seed}:${Math.floor(minute / 12)}`), 4);
  const awayGoals = status === 'upcoming' ? null : pick(hash(`A:${seed}:${Math.floor(minute / 15)}`), 4);
  const id = `klsvf-${slot}-${index}`;
  return {
    id, round:slot, competition,
    home:{ name:TEAMS[homeIndex][0], short:TEAMS[homeIndex][1] },
    away:{ name:TEAMS[awayIndex][0], short:TEAMS[awayIndex][1] },
    kickoff:new Date(kickoff).toISOString(), status,
    minute:status === 'live' ? minute : status === 'finished' ? 90 : 0,
    score:status === 'upcoming' ? null : { home:homeGoals, away:awayGoals },
    eventType:'KLSBET_VIRTUAL', engineVersion:ENGINE_VERSION,
    label:'FOOTBALL VIRTUEL MadBet', markets:marketsFor(id),
  };
}
function currentMatches(now = Date.now()) {
  const slot = Math.floor(now / PERIOD_MS);
  return Array.from({ length:18 }, (_, index) => fixtureFor(slot, index, now));
}
function historyMatches(now = Date.now(), limit = 30) {
  const slot = Math.floor(now / PERIOD_MS);
  const rows = [];
  for (let s = slot - 12; s <= slot; s++) {
    for (let i = 0; i < 18; i++) rows.push(fixtureFor(s, i, now));
  }
  return rows.filter(match => match.status === 'finished')
    .sort((a,b) => b.kickoff.localeCompare(a.kickoff)).slice(0, limit);
}
function livePayload(now = Date.now()) {
  return {
    serverTime:new Date(now).toISOString(), periodMs:PERIOD_MS,
    nextRoundAt:new Date((Math.floor(now / PERIOD_MS) + 1) * PERIOD_MS).toISOString(),
    matches:currentMatches(now), engine:'MadBet Virtual Engine', engineVersion:ENGINE_VERSION,
    mode:'KLSBET_VIRTUAL',
    notice:'Événements de football virtuel générés par le moteur MadBet. Ils ne représentent pas des matchs sportifs réels.',
  };
}

// API KLSBET machine-to-machine : accès réservé aux services possédant la clé privée.
router.use('/system', requireVirtualApiKey);
router.get('/system/status', (_req,res) => res.json({
  api:'MadBet FOOT VIRTUEL API', status:'ok', engine:'MadBet Virtual Engine',
  engineVersion:ENGINE_VERSION, mode:'KLSBET_VIRTUAL', periodMs:PERIOD_MS,
  authentication:'x-klsbet-api-key',
}));
router.get('/system/competitions', (_req,res) => res.json({ competitions:COMPETITIONS }));
router.get('/system/live', (_req,res) => res.json(livePayload()));
router.get('/system/history', (req,res) => {
  const requested = Number.parseInt(req.query.limit, 10);
  const limit = Number.isFinite(requested) ? Math.max(1, Math.min(requested, 100)) : 30;
  res.set('Cache-Control','no-store');
  res.json({ serverTime:new Date().toISOString(), matches:historyMatches(Date.now(), limit), mode:'KLSBET_VIRTUAL' });
});
router.use('/system', (_req,res) => res.status(404).json({ error:'Route système MadBet Virtuel introuvable.' }));

// API utilisée par l'application : authentification individuelle via session Supabase.
router.use(requireAuth);
router.get('/status', (_req,res) => res.json({
  api:'MadBet FOOT VIRTUEL API', status:'ok', engine:'MadBet Virtual Engine',
  engineVersion:ENGINE_VERSION, mode:'KLSBET_VIRTUAL', periodMs:PERIOD_MS,
}));
router.get('/competitions', (_req,res) => res.json({ competitions:COMPETITIONS }));
router.get('/wallet', async (req,res) => {
  const { data, error } = await req.supabase.from('cash_wallets')
    .select('balance').eq('user_id', req.user.id).maybeSingle();
  if (error) return res.status(503).json({ error:'Lecture du solde du compte impossible.' });
  res.set('Cache-Control','no-store');
  return res.json({ currency:'MGA', balance:Number(data?.balance ?? 0), source:'cash_wallets', readOnly:true });
});
router.get('/live', (_req,res) => {
  res.set('Cache-Control','no-store');
  return res.json(livePayload());
});
router.get('/markets', (_req,res) => {
  const payload = livePayload();
  return res.json({ serverTime:payload.serverTime, matches:payload.matches, mode:payload.mode });
});
router.get('/results', (_req,res) => {
  const now = Date.now();
  res.set('Cache-Control','no-store');
  return res.json({ serverTime:new Date(now).toISOString(), results:historyMatches(now, 100), mode:'KLSBET_VIRTUAL' });
});
router.get('/history', (_req,res) => {
  const now = Date.now();
  res.set('Cache-Control','no-store');
  return res.json({ serverTime:new Date(now).toISOString(), matches:historyMatches(now, 30), mode:'KLSBET_VIRTUAL' });
});

// Les mises en argent réel restent verrouillées : cette version ne débite pas cash_wallets.
router.post('/bet', (_req,res) => res.status(423).json({
  error:'Les paris en MGA ne sont pas activés dans cette version de l’API. Aucun débit ni crédit de portefeuille ne sera effectué.',
}));

export default router;
