import { Router } from 'express';
import { createHmac, createHash } from 'node:crypto';
const router=Router();
// A single epoch-based clock makes every visitor see the same round number and multiplier.
const PERIOD_MS=25_000;
const FLIGHT_MS=20_000;
function seedFor(no){
  const secret=process.env.AVIATOR_ROUND_SECRET;
  if(!secret||secret.length<32)throw new Error('AVIATOR_ROUND_SECRET doit contenir au moins 32 caractères dans le backend.');
  return createHmac('sha256',secret).update(`KLSBET-AVIATOR-GM:${no}`).digest('hex');
}
function crashFor(no){
  const seed=seedFor(no);
  const n=parseInt(seed.slice(0,13),16)/0x1fffffffffffff;
  // Maximum chosen so the full curve reaches its crash point inside FLIGHT_MS.
  const crashAt=Math.max(1.01,Math.floor((1.05+n*8.85)*100)/100);
  return {seed,crashAt};
}
function roundInfo(no,now){
  const startMs=no*PERIOD_MS;
  const {seed,crashAt}=crashFor(no);
  const elapsed=Math.max(0,Math.min(FLIGHT_MS,now-startMs));
  const crashElapsed=Math.min(FLIGHT_MS,Math.log(crashAt)/0.00012);
  const crashed=elapsed>=crashElapsed;
  const multiplier=crashed?crashAt:Math.max(1,Math.exp(elapsed*0.00012));
  const hash=createHash('sha256').update(seed).digest('hex');
  return {no,startAt:new Date(startMs).toISOString(),endsAt:new Date(startMs+Math.ceil(crashElapsed)).toISOString(),status:now<startMs+crashElapsed?'FLYING':now<startMs+FLIGHT_MS?'CRASHED':'WAITING',multiplier:Number(multiplier.toFixed(2)),crashAt:Number(crashAt.toFixed(2)),elapsedMs:elapsed,serverSeedHash:hash,serverSeed:now>=startMs+crashElapsed?seed:null,nonce:no};
}
router.get('/live',(_req,res)=>{
  try{
    const now=Date.now();const no=Math.floor(now/PERIOD_MS);const current=roundInfo(no,now);
    const history=Array.from({length:30},(_,i)=>{
      const n=no-i-(current.status==='WAITING'?1:0);
      return roundInfo(n,n*PERIOD_MS+PERIOD_MS);
    }).filter(r=>r.no>0);
    res.set('Cache-Control','no-store, no-cache, must-revalidate, proxy-revalidate');
    // No fabricated players or bets: only real, server-recorded activity is shown.
    res.json({mode:'KLSBET_SHARED_LIVE',serverTime:new Date(now).toISOString(),periodMs:PERIOD_MS,flightMs:FLIGHT_MS,current,history,players:[],botCount:0,activitySource:'real_bets_only'});
  }catch(e){res.status(503).json({error:e.message});}
});
export default router;
