import { Router } from 'express';
const router = Router();
const API_BASE = 'https://v3.football.api-sports.io';
const KEY = () => (process.env.API_FOOTBALL_KEY || '').trim();
const cache = new Map();
const TTL = { status:60000, fixtures:60000, live:20000, leagues:3600000, detail:30000, stats:30000 };
function getCache(k,t){const x=cache.get(k);return x&&Date.now()-x.at<t?x.value:null;}
function putCache(k,v){cache.set(k,{at:Date.now(),value:v});if(cache.size>150){for(const [key] of [...cache.entries()].sort((a,b)=>a[1].at-b[1].at).slice(0,40))cache.delete(key);}return v;}
async function call(path,params={}){const key=KEY();if(!key){const e=new Error('API_FOOTBALL_KEY tsy voafaritra ao amin’ny Render.');e.status=503;throw e;}const url=new URL(API_BASE+path);for(const [k,v] of Object.entries(params))if(v!==undefined&&v!==null&&v!=='')url.searchParams.set(k,String(v));let r;try{r=await fetch(url,{headers:{'x-apisports-key':key,Accept:'application/json'},signal:AbortSignal.timeout(12000)});}catch{const e=new Error('Tsy afaka mifandray amin’ny API-Football.');e.status=502;throw e;}const body=await r.json().catch(()=>null);if(!body){const e=new Error('Valiny API tsy JSON.');e.status=502;throw e;}if(!r.ok||(body.errors&&Object.keys(body.errors).length)){const msg=typeof body.errors==='string'?body.errors:Object.values(body.errors||{}).flat().join('; ');const e=new Error(msg||`API-Football HTTP ${r.status}`);e.status=r.status===429?429:502;throw e;}return body;}
function fail(res,e){return res.status(e.status||502).json({ok:false,error:e.message||'Erreur fournisseur sportif.'});}
router.get('/status',async(_req,res)=>{const hit=getCache('status',TTL.status);if(hit)return res.json(hit);try{const p=await call('/status');const s=p.response?.subscription||{},q=p.response?.requests||{};return res.json(putCache('status',{ok:true,provider:'API-Football',message:'Connexion API-Football réussie.',subscription:{plan:s.plan||null,active:s.active??null,end:s.end||null},requests:{current:q.current??null,limit_day:q.limit_day??null},checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});
router.get('/leagues',async(req,res)=>{const params={current:req.query.current==='false'?'false':'true'};if(req.query.country)params.country=String(req.query.country).slice(0,80);if(req.query.search)params.search=String(req.query.search).slice(0,80);const k='leagues:'+JSON.stringify(params),hit=getCache(k,TTL.leagues);if(hit)return res.json(hit);try{const p=await call('/leagues',params);return res.json(putCache(k,{provider:'API-Football',results:p.results||0,leagues:p.response||[],checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});
router.get('/fixtures',async(req,res)=>{const date=String(req.query.date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date+'T00:00:00Z')))return res.status(400).json({error:'Daty tsy mety. Ampiasao YYYY-MM-DD.'});const params={date,timezone:'Indian/Antananarivo',league:req.query.league,season:req.query.season};const k='fixtures:'+JSON.stringify(params),hit=getCache(k,TTL.fixtures);if(hit)return res.json(hit);try{const p=await call('/fixtures',params);return res.json(putCache(k,{provider:'API-Football',date,timezone:params.timezone,results:p.results||0,fixtures:p.response||[],checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});
router.get('/live',async(_req,res)=>{const hit=getCache('live',TTL.live);if(hit)return res.json(hit);try{const p=await call('/fixtures',{live:'all',timezone:'Indian/Antananarivo'});return res.json(putCache('live',{provider:'API-Football',results:p.results||0,fixtures:p.response||[],checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});
router.get('/fixtures/:id',async(req,res)=>{const id=String(req.params.id);if(!/^\d{1,12}$/.test(id))return res.status(400).json({error:'Fixture ID tsy mety.'});const k='detail:'+id,hit=getCache(k,TTL.detail);if(hit)return res.json(hit);try{const p=await call('/fixtures',{id,timezone:'Indian/Antananarivo'});return res.json(putCache(k,{provider:'API-Football',fixture:p.response?.[0]||null}));}catch(e){return fail(res,e);}});
router.get('/fixtures/:id/statistics',async(req,res)=>{const id=String(req.params.id);if(!/^\d{1,12}$/.test(id))return res.status(400).json({error:'Fixture ID tsy mety.'});const k='stats:'+id,hit=getCache(k,TTL.stats);if(hit)return res.json(hit);try{const p=await call('/fixtures/statistics',{fixture:id});return res.json(putCache(k,{provider:'API-Football',results:p.results||0,statistics:p.response||[],checkedAt:new Date().toISOString()}));}catch(e){return fail(res,e);}});
export default router;

// BALLDONTLIE NBA — separate provider; API key remains server-side.
const BDL_BASE = 'https://api.balldontlie.io/v1';
const BDL_KEY = () => (process.env.BALLDONTLIE_API_KEY || '').trim();
const bdlRequestTimes = [];
async function bdlCall(path, params = {}) {
  const key = BDL_KEY();
  if (!key) { const e = new Error('BALLDONTLIE_API_KEY tsy voafaritra ao amin’ny Render.'); e.status = 503; throw e; }
  const now = Date.now();
  while (bdlRequestTimes.length && now - bdlRequestTimes[0] >= 60000) bdlRequestTimes.shift();
  if (bdlRequestTimes.length >= 5) { const e = new Error('Fetra ny fetra BALLDONTLIE Free (5 requêtes/min). Andraso kely dia avereno.'); e.status = 429; throw e; }
  bdlRequestTimes.push(now);
  const url = new URL(BDL_BASE + path);
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  let response;
  try { response = await fetch(url, { headers: { Authorization: key, Accept: 'application/json' }, signal: AbortSignal.timeout(12000) }); }
  catch { const e = new Error('Tsy afaka mifandray amin’ny BALLDONTLIE.'); e.status = 502; throw e; }
  const body = await response.json().catch(() => null);
  if (!body) { const e = new Error('Valiny BALLDONTLIE tsy JSON.'); e.status = 502; throw e; }
  if (!response.ok) {
    const message = body.error || body.message || (response.status === 401 ? 'API key BALLDONTLIE tsy mety.' : `BALLDONTLIE HTTP ${response.status}`);
    const e = new Error(message); e.status = response.status === 429 ? 429 : response.status === 401 ? 401 : 502; throw e;
  }
  return body;
}
router.get('/basketball/status', async (_req, res) => {
  if (!BDL_KEY()) return res.status(503).json({ ok:false, provider:'BALLDONTLIE', error:'BALLDONTLIE_API_KEY tsy voafaritra ao amin’ny Render.' });
  try { const p = await bdlCall('/teams', { per_page:1 }); return res.json({ ok:true, provider:'BALLDONTLIE', sport:'NBA', connected:Array.isArray(p.data), message:'Connexion BALLDONTLIE réussie.' }); }
  catch (e) { return fail(res,e); }
});
router.get('/basketball/games', async (req, res) => {
  const date = String(req.query.date || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date+'T00:00:00Z'))) return res.status(400).json({ ok:false, error:'Daty tsy mety. Ampiasao YYYY-MM-DD.' });
  const perPage = Math.max(1, Math.min(100, Number(req.query.per_page) || 100));
  const cacheKey = `bdl:games:${date}:${perPage}`; const cached = getCache(cacheKey, 45000); if (cached) return res.json(cached);
  try {
    const p = await bdlCall('/games', { 'dates[]': date, per_page: perPage });
    return res.json(putCache(cacheKey, { ok:true, provider:'BALLDONTLIE', sport:'NBA', date, games:p.data || [], meta:p.meta || null, checkedAt:new Date().toISOString() }));
  } catch (e) { return fail(res,e); }
});
router.get('/basketball/games/:id', async (req, res) => {
  const id = String(req.params.id); if (!/^\d{1,12}$/.test(id)) return res.status(400).json({ ok:false, error:'Game ID tsy mety.' });
  const cacheKey = `bdl:game:${id}`; const cached = getCache(cacheKey, 60000); if (cached) return res.json(cached);
  try { const p = await bdlCall(`/games/${id}`); return res.json(putCache(cacheKey, { ok:true, provider:'BALLDONTLIE', game:p.data || null, checkedAt:new Date().toISOString() })); }
  catch (e) { return fail(res,e); }
});
