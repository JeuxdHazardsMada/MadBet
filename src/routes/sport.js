import { Router } from 'express';
const router = Router();
const API_BASE = 'https://v3.football.api-sports.io';
const KEY = () => (process.env.API_FOOTBALL_KEY || '').trim();
const cache = new Map();
const TTL = { status:60000, fixtures:60000, live:20000, leagues:3600000, detail:30000, stats:30000, odds:45000 };
function getCache(k,t){const x=cache.get(k);return x&&Date.now()-x.at<t?x.value:null;}
function putCache(k,v){cache.set(k,{at:Date.now(),value:v});if(cache.size>150){for(const [key] of [...cache.entries()].sort((a,b)=>a[1].at-b[1].at).slice(0,40))cache.delete(key);}return v;}
async function call(path,params={}){const key=KEY();if(!key){const e=new Error('API_FOOTBALL_KEY tsy voafaritra ao amin’ny Render.');e.status=503;throw e;}const url=new URL(API_BASE+path);for(const [k,v] of Object.entries(params))if(v!==undefined&&v!==null&&v!=='')url.searchParams.set(k,String(v));let r;try{r=await fetch(url,{headers:{'x-apisports-key':key,Accept:'application/json'},signal:AbortSignal.timeout(12000)});}catch{const e=new Error('Tsy afaka mifandray amin’ny API-Football.');e.status=502;throw e;}const body=await r.json().catch(()=>null);if(!body){const e=new Error('Valiny API tsy JSON.');e.status=502;throw e;}if(!r.ok||(body.errors&&Object.keys(body.errors).length)){const msg=typeof body.errors==='string'?body.errors:Object.values(body.errors||{}).flat().join('; ');const e=new Error(msg||`API-Football HTTP ${r.status}`);e.status=r.status===429?429:502;throw e;}return body;}
function fail(res,e){return res.status(e.status||502).json({ok:false,error:e.message||'Erreur fournisseur sportif.'});}
router.get('/status',async(_req,res)=>{const hit=getCache('status',TTL.status);if(hit)return res.json(hit);try{const p=await call('/status');const s=p.response?.subscription||{},q=p.response?.requests||{};return res.json(putCache('status',{ok:true,provider:'API-Football',message:'Connexion API-Football réussie.',subscription:{plan:s.plan||null,active:s.active??null,end:s.end||null},requests:{current:q.current??null,limit_day:q.limit_day??null},checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});
router.get('/leagues',async(req,res)=>{const params={current:req.query.current==='false'?'false':'true'};if(req.query.country)params.country=String(req.query.country).slice(0,80);if(req.query.search)params.search=String(req.query.search).slice(0,80);const k='leagues:'+JSON.stringify(params),hit=getCache(k,TTL.leagues);if(hit)return res.json(hit);try{const p=await call('/leagues',params);return res.json(putCache(k,{provider:'API-Football',results:p.results||0,leagues:p.response||[],checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});
router.get('/fixtures',async(req,res)=>{const date=String(req.query.date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date+'T00:00:00Z')))return res.status(400).json({error:'Daty tsy mety. Ampiasao YYYY-MM-DD.'});const params={date,timezone:'Indian/Antananarivo',league:req.query.league,season:req.query.season};const k='fixtures:'+JSON.stringify(params),hit=getCache(k,TTL.fixtures);if(hit)return res.json(hit);try{const p=await call('/fixtures',params);return res.json(putCache(k,{provider:'API-Football',date,timezone:params.timezone,results:p.results||0,fixtures:p.response||[],checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});
router.get('/live',async(_req,res)=>{const hit=getCache('live',TTL.live);if(hit)return res.json(hit);try{const p=await call('/fixtures',{live:'all',timezone:'Indian/Antananarivo'});return res.json(putCache('live',{provider:'API-Football',results:p.results||0,fixtures:p.response||[],checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});
router.get('/live/odds',async(req,res)=>{const fixture=String(req.query.fixture||'');if(fixture&&!/^\d{1,12}$/.test(fixture))return res.status(400).json({ok:false,error:'Fixture ID tsy mety.'});const params=fixture?{fixture}:{};const k='live-odds:'+JSON.stringify(params),hit=getCache(k,10000);if(hit)return res.json(hit);try{const p=await call('/odds/live',params);return res.json(putCache(k,{provider:'API-Football Live Odds',results:p.results||0,response:p.response||[],checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});

router.get('/fixtures/lineups',async(req,res)=>{const id=String(req.query.fixture||'');if(!/^\d{1,12}$/.test(id))return res.status(400).json({error:'Fixture ID tsy mety.'});const k='lineups:'+id,hit=getCache(k,TTL.stats);if(hit)return res.json(hit);try{const p=await call('/fixtures/lineups',{fixture:id});return res.json(putCache(k,{provider:'API-Football',results:p.results||0,response:p.response||[],checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});
router.get('/fixtures/:id',async(req,res)=>{const id=String(req.params.id);if(!/^\d{1,12}$/.test(id))return res.status(400).json({error:'Fixture ID tsy mety.'});const k='detail:'+id,hit=getCache(k,TTL.detail);if(hit)return res.json(hit);try{const p=await call('/fixtures',{id,timezone:'Indian/Antananarivo'});return res.json(putCache(k,{provider:'API-Football',fixture:p.response?.[0]||null}));}catch(e){return fail(res,e);}});
router.get('/fixtures/:id/events',async(req,res)=>{const id=String(req.params.id);if(!/^\d{1,12}$/.test(id))return res.status(400).json({error:'Fixture ID tsy mety.'});const k='events:'+id,hit=getCache(k,TTL.stats);if(hit)return res.json(hit);try{const p=await call('/fixtures/events',{fixture:id});return res.json(putCache(k,{provider:'API-Football',results:p.results||0,response:p.response||[],checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});
router.get('/fixtures/:id/odds',async(req,res)=>{const id=String(req.params.id);if(!/^\d{1,12}$/.test(id))return res.status(400).json({error:'Fixture ID tsy mety.'});const k='odds:'+id,hit=getCache(k,TTL.odds);if(hit)return res.json(hit);try{const p=await call('/odds',{fixture:id});return res.json(putCache(k,{provider:'API-Football',results:p.results||0,response:p.response||[],checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});
router.get('/fixtures/:id/statistics',async(req,res)=>{const id=String(req.params.id);if(!/^\d{1,12}$/.test(id))return res.status(400).json({error:'Fixture ID tsy mety.'});const k='stats:'+id,hit=getCache(k,TTL.stats);if(hit)return res.json(hit);try{const p=await call('/fixtures/statistics',{fixture:id});return res.json(putCache(k,{provider:'API-Football',results:p.results||0,statistics:p.response||[],checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});

// Catalogue étendu API-Football : chaque option pointe vers un endpoint officiel.
const DATA_ENDPOINTS = {
  countries:'/countries', seasons:'/leagues/seasons', leagues:'/leagues', teams:'/teams', venues:'/venues',
  standings:'/standings', rounds:'/fixtures/rounds', players:'/players',
  topscorers:'/players/topscorers', topassists:'/players/topassists', topyellowcards:'/players/topyellowcards',
  topredcards:'/players/topredcards', injuries:'/injuries', predictions:'/predictions',
  headtohead:'/fixtures/headtohead', transfers:'/transfers', trophies:'/trophies',
  sidelined:'/sidelined', coaches:'/coachs', bookmakers:'/odds/bookmakers', bets:'/odds/bets', livebets:'/odds/live/bets'
};
const ID_PARAMS = new Set(['league','season','team','player','fixture','country','search','name','id','h2h','type','venue','page','current','date','last','next','from','to','timezone','bookmaker','bet']);
for (const [slug, endpoint] of Object.entries(DATA_ENDPOINTS)) {
  router.get('/data/'+slug, async (req,res) => {
    const params={};
    for (const [key,value] of Object.entries(req.query)) {
      if (!ID_PARAMS.has(key) || typeof value!=='string') continue;
      const clean=value.trim().slice(0,100);
      if (clean) params[key]=clean;
    }
    const key='data:'+slug+':'+JSON.stringify(params);
    const hit=getCache(key, slug==='countries'||slug==='seasons'||slug==='bookmakers'||slug==='bets'?86400000:slug==='standings'?3600000:300000);
    if(hit)return res.json(hit);
    try { const payload=await call(endpoint,params); return res.json(putCache(key,{ok:true,provider:'API-Football',endpoint,results:payload.results||0,response:payload.response||[],paging:payload.paging||{},checkedAt:new Date().toISOString()})); }
    catch(e){return fail(res,e);}
  });
}

export default router;
