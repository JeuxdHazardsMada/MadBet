import { Router } from 'express';
import { createClient } from '@supabase/supabase-js';
import { createHash, timingSafeEqual } from 'node:crypto';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
let adminClient;
function getAdminClient() {
  if (adminClient) return adminClient;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('SUPABASE_SERVICE_ROLE_KEY manquant côté serveur.');
  adminClient = createClient(url, key, { auth: { persistSession:false, autoRefreshToken:false, detectSessionInUrl:false } });
  return adminClient;
}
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
    { id:'1x2', name:'Résultat final · 1X2', selections:[
      {id:'home',label:'1',detail:'Domicile',odds:odds('1',1.45)},
      {id:'draw',label:'X',detail:'Match nul',odds:odds('X',2.85)},
      {id:'away',label:'2',detail:'Extérieur',odds:odds('2',1.65)}]},
    { id:'double-chance', name:'Double chance', selections:[
      {id:'1x',label:'1X',detail:'Domicile ou nul',odds:odds('1X',1.18,55)},
      {id:'12',label:'12',detail:'Domicile ou extérieur',odds:odds('12',1.22,60)},
      {id:'x2',label:'X2',detail:'Nul ou extérieur',odds:odds('X2',1.25,65)}]},
    { id:'goals25', name:'Total de buts · 2,5', selections:[
      {id:'over',label:'Plus de 2,5',odds:odds('O25',1.62)}, {id:'under',label:'Moins de 2,5',odds:odds('U25',1.72)}]},
    { id:'goals15', name:'Total de buts · 1,5', selections:[
      {id:'over',label:'Plus de 1,5',odds:odds('O15',1.28,55)}, {id:'under',label:'Moins de 1,5',odds:odds('U15',2.65,100)}]},
    { id:'goals35', name:'Total de buts · 3,5', selections:[
      {id:'over',label:'Plus de 3,5',odds:odds('O35',2.25)}, {id:'under',label:'Moins de 3,5',odds:odds('U35',1.32,65)}]},
    { id:'btts', name:'Les deux équipes marquent', selections:[
      {id:'yes',label:'Oui',odds:odds('BTTSY',1.70)}, {id:'no',label:'Non',odds:odds('BTTSN',1.90)}]},
    { id:'home-goals', name:'Buts équipe domicile · 1,5', selections:[
      {id:'over',label:'Domicile +1,5',odds:odds('H15',2.05)}, {id:'under',label:'Domicile -1,5',odds:odds('H15U',1.48)}]},
    { id:'away-goals', name:'Buts équipe extérieure · 1,5', selections:[
      {id:'over',label:'Extérieur +1,5',odds:odds('A15',2.15)}, {id:'under',label:'Extérieur -1,5',odds:odds('A15U',1.42)}]},
    { id:'odd-even', name:'Nombre total de buts', selections:[
      {id:'odd',label:'Impair',odds:odds('ODD',1.88)}, {id:'even',label:'Pair',odds:odds('EVEN',1.88)}]},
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
  const id = `klsvf-${slot}-${index}`;
  const goalMinutes = (side) => {
    const count = pick(hash(`${side}:${seed}`), 4);
    return Array.from({length:count},(_,n)=>8+pick(hash(`${side}:${seed}:${n}`),81)).sort((a,b)=>a-b);
  };
  const homeGoalMinutes = goalMinutes('H'), awayGoalMinutes = goalMinutes('A');
  const eventMinute = status === 'finished' ? 90 : minute;
  const events = status === 'upcoming' ? [] : [
    ...homeGoalMinutes.filter(m=>m<=eventMinute).map((m,n)=>({id:`${id}-hg-${n}`,type:'goal',minute:m,team:'home',player:`Joueur ${n+1}`})),
    ...awayGoalMinutes.filter(m=>m<=eventMinute).map((m,n)=>({id:`${id}-ag-${n}`,type:'goal',minute:m,team:'away',player:`Joueur ${n+1}`})),
    ...[1,2].filter(n=>pick(hash(`YC:${seed}:${n}`),3)===0).map((n)=>({id:`${id}-yc-${n}`,type:'yellow_card',minute:Math.min(88,12+n*31+pick(hash(`YCM:${seed}:${n}`),18)),team:n===1?'home':'away',player:`Joueur ${n+4}`})),
  ].filter(e=>e.minute<=eventMinute).sort((a,b)=>a.minute-b.minute);
  const score = status === 'upcoming' ? null : {
    home:events.filter(e=>e.type==='goal'&&e.team==='home').length,
    away:events.filter(e=>e.type==='goal'&&e.team==='away').length,
  };
  return {
    id, round:slot, competition,
    home:{ name:TEAMS[homeIndex][0], short:TEAMS[homeIndex][1] },
    away:{ name:TEAMS[awayIndex][0], short:TEAMS[awayIndex][1] },
    kickoff:new Date(kickoff).toISOString(), status,
    minute:status === 'live' ? minute : status === 'finished' ? 90 : 0,
    score, events,
    eventType:'KLSBET_VIRTUAL', engineVersion:ENGINE_VERSION,
    label:'FOOTBALL VIRTUEL MadBet', markets:marketsFor(id),
  };
}
function currentMatches(now = Date.now()) {
  // Chaque compétition garde cinq rencontres à venir, renouvelées toutes les deux minutes.
  const slot = Math.floor(now / PERIOD_MS);
  const rows = [];
  for (let offset = 0; offset <= 5; offset++) {
    for (let competitionIndex = 0; competitionIndex < COMPETITIONS.length; competitionIndex++) {
      rows.push(fixtureFor(slot + offset, competitionIndex, now));
    }
  }
  return rows;
}
function historyMatches(now = Date.now(), limit = 30) {
  const slot = Math.floor(now / PERIOD_MS);
  const rows = [];
  // Les cinq dernières rencontres terminées de chaque compétition.
  for (let offset = 1; offset <= 5; offset++) {
    for (let competitionIndex = 0; competitionIndex < COMPETITIONS.length; competitionIndex++) {
      rows.push(fixtureFor(slot - offset, competitionIndex, now));
    }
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

// Placement : toutes les données sensibles (match, cote, sélection, gain) sont recalculées côté serveur.
function selectionWins(selection, home, away) {
  const total = home + away;
  const homeWin = home > away, draw = home === away, awayWin = away > home;
  switch (`${selection.marketId}:${selection.selectionId}`) {
    case '1x2:home': return homeWin;
    case '1x2:draw': return draw;
    case '1x2:away': return awayWin;
    case 'double-chance:1x': return homeWin || draw;
    case 'double-chance:12': return homeWin || awayWin;
    case 'double-chance:x2': return draw || awayWin;
    case 'goals25:over': return total >= 3;
    case 'goals25:under': return total <= 2;
    case 'goals15:over': return total >= 2;
    case 'goals15:under': return total <= 1;
    case 'goals35:over': return total >= 4;
    case 'goals35:under': return total <= 3;
    case 'btts:yes': return home > 0 && away > 0;
    case 'btts:no': return home === 0 || away === 0;
    case 'home-goals:over': return home >= 2;
    case 'home-goals:under': return home <= 1;
    case 'away-goals:over': return away >= 2;
    case 'away-goals:under': return away <= 1;
    case 'odd-even:odd': return total % 2 === 1;
    case 'odd-even:even': return total % 2 === 0;
    default: return null;
  }
}
function fixtureFromId(id, now) {
  const match = /^klsvf-(\d+)-(\d+)$/.exec(String(id || ''));
  return match ? fixtureFor(Number(match[1]), Number(match[2]), now) : null;
}

router.post('/bet', async (req,res) => {
  try {
    const stake = Number(req.body?.stake);
    const requestId = String(req.body?.requestId || '');
    const requested = req.body?.selections;
    const builderMatchIds = new Set(Array.isArray(req.body?.builderMatchIds) ? req.body.builderMatchIds.map(String) : []);
    if (!Number.isSafeInteger(stake) || stake < 1000 || stake > 500000) return res.status(400).json({error:'Mise comprise entre 1 000 et 500 000 MGA.'});
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) return res.status(400).json({error:'Identifiant de requête invalide.'});
    // Reprise après coupure réseau : renvoyer le ticket déjà validé avant de revérifier le kickoff.
    const admin = getAdminClient();
    const {data:existing,error:existingError} = await admin.from('klsbet_virtual_cash_tickets').select('id,stake,selections,combined_odds,potential_payout').eq('user_id',req.user.id).eq('request_id',requestId).maybeSingle();
    if (existingError) throw existingError;
    if (existing) {
      const storedCore = (existing.selections || []).map(x => ({matchId:x.matchId,marketId:x.marketId,selectionId:x.selectionId,odds:Number(x.odds)}));
      const requestedCore = Array.isArray(requested) ? requested.map(x => ({matchId:x.matchId,marketId:x.marketId,selectionId:x.selectionId,odds:Number(x.odds)})) : [];
      if (Number(existing.stake) !== stake || JSON.stringify(storedCore) !== JSON.stringify(requestedCore)) return res.status(409).json({error:'Identifiant de requête déjà utilisé.'});
      const {data:wallet,error:walletError} = await admin.from('cash_wallets').select('balance').eq('user_id',req.user.id).maybeSingle();
      if (walletError) throw walletError;
      return res.json({ok:true,replay:true,ticket_id:existing.id,stake:existing.stake,combined_odds:existing.combined_odds,potential_payout:existing.potential_payout,balance:Number(wallet?.balance||0)});
    }
    if (!Array.isArray(requested) || requested.length < 1 || requested.length > 30) return res.status(400).json({error:'Coupon invalide : 1 à 30 sélections maximum.'});
    const now = Date.now();
    const byId = new Map(currentMatches(now).map(m => [m.id,m]));
    const selections = [];
    const seen = new Set();
    const matchLegCounts = new Map();
    let combinedOdds = 1;
    for (const item of requested) {
      const match = byId.get(String(item?.matchId || ''));
      if (!match || match.status !== 'upcoming') return res.status(400).json({error:'Match introuvable ou pari fermé. Actualisez les matchs.'});
      const legKey = `${match.id}:${item?.marketId}:${item?.selectionId}`;
      if (seen.has(legKey)) return res.status(400).json({error:'Cette sélection est déjà présente dans le coupon.'});
      seen.add(legKey);
      const count = (matchLegCounts.get(match.id) || 0) + 1;
      matchLegCounts.set(match.id,count);
      if (count > 1 && !builderMatchIds.has(match.id)) return res.status(400).json({error:'Activez Builder Bet pour combiner plusieurs choix sur le même match.'});
      const market = match.markets.find(x => x.id === item?.marketId);
      const selection = market?.selections.find(x => x.id === item?.selectionId);
      if (!selection) return res.status(400).json({error:'Sélection invalide ou cote expirée.'});
      combinedOdds *= Number(selection.odds);
      selections.push({matchId:match.id,marketId:market.id,selectionId:selection.id,odds:Number(selection.odds),home:match.home.name,away:match.away.name,competition:match.competition.name,kickoff:match.kickoff,selectionLabel:selection.label,marketName:market.name});
    }
    combinedOdds = Number(combinedOdds.toFixed(4));
    const potentialPayout = Math.floor(stake * combinedOdds);
    if (!Number.isSafeInteger(potentialPayout) || potentialPayout < 0 || potentialPayout > 9007199254740991) return res.status(400).json({error:'Gain potentiel hors limite.'});
    const {data:control,error:controlError} = await admin.from('madbet_game_controls').select('is_active,maintenance_message').eq('game_key','foot-virtuel').maybeSingle();
    if (controlError) throw controlError;
    if (control && control.is_active === false) return res.status(423).json({error:control.maintenance_message || 'Foot Virtuel en maintenance.'});
    const {data,error} = await admin.rpc('klsbet_virtual_v5_place_bet_service', {
      p_user_id:req.user.id,p_request_id:requestId,p_stake:stake,p_selections:selections,
      p_combined_odds:combinedOdds,p_potential_payout:potentialPayout
    });
    if (error) return res.status(/solde|mise|requête|sélection|portefeuille/i.test(error.message||'') ? 400 : 503).json({error:error.message || 'Placement indisponible.'});
    res.set('Cache-Control','no-store'); return res.json(data);
  } catch (e) { return res.status(503).json({error:e.message || 'Placement temporairement indisponible.'}); }
});

// Historique personnel : règlement automatique uniquement après la fin calculée du match.
router.get('/my-bets', async (req,res) => {
  try {
    const admin = getAdminClient();
    const {data:tickets,error} = await admin.from('klsbet_virtual_cash_tickets').select('*')
      .eq('user_id',req.user.id).order('created_at',{ascending:false}).limit(100);
    if (error) throw error;
    for (const ticket of (tickets || []).filter(t => t.status === 'pending')) {
      const picks = Array.isArray(ticket.selections) ? ticket.selections : [];
      let allWon = true, anyLost = false, ready = picks.length > 0;
      const results = [];
      for (const pick of picks) {
        const match = fixtureFromId(pick.matchId,Date.now());
        if (!match || match.status !== 'finished' || !match.score) { ready = false; break; }
        const won = selectionWins(pick,match.score.home,match.score.away);
        if (won === null) { ready = false; break; }
        if (!won) { allWon = false; anyLost = true; }
        results.push({matchId:match.id,home:match.home.name,away:match.away.name,homeScore:match.score.home,awayScore:match.score.away,market:pick.marketName,selection:pick.selectionLabel,won});
      }
      if (!ready) continue;
      const status = anyLost ? 'lost' : allWon ? 'won' : 'lost';
      const payout = status === 'won' ? Number(ticket.potential_payout) : 0;
      const {error:settleError} = await admin.rpc('klsbet_virtual_v6_settle_ticket_service', {
        p_ticket_id:ticket.id,p_status:status,p_payout:payout,
        p_settlement_data:{engine:'MadBet Virtual Engine',engineVersion:ENGINE_VERSION,results}
      });
      if (settleError) console.error('[virtual] settlement failed',ticket.id,settleError.message);
    }
    const {data:updated,error:readError} = await admin.from('klsbet_virtual_cash_tickets').select('*')
      .eq('user_id',req.user.id).order('created_at',{ascending:false}).limit(100);
    if (readError) throw readError;
    const items = (updated || []).map(t => {
      const details = Array.isArray(t.selections) ? t.selections : [];
      const results = Array.isArray(t.settlement_data?.results) ? t.settlement_data.results : [];
      const matchDetails = details.map(pick => { const match = fixtureFromId(pick.matchId, Date.now()); return match ? {matchId:match.id,competition:match.competition.name,home:match.home.name,away:match.away.name,status:match.status,minute:match.minute,score:match.score,events:match.events,kickoff:match.kickoff} : {matchId:pick.matchId,status:'unavailable'}; });
      return {id:t.id,ticket_id:t.id,game:'Foot Virtuel',status:t.status,stake:t.stake,payout:t.payout,combined_odds:t.combined_odds,potential_payout:t.potential_payout,selection:details.map(x=>`${x.home} - ${x.away} · ${x.marketName}: ${x.selectionLabel}`).join(' | '),market:details.map(x=>x.marketName).join(', '),created_at:t.created_at,selections:details,results,matchDetails};
    });
    res.set('Cache-Control','no-store'); return res.json({items});
  } catch (e) { return res.status(503).json({error:e.message || 'Historique indisponible.'}); }
});

export default router;
