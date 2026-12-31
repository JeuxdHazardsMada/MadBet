// Moteur DÉMO : argent fictif, dans le navigateur. Aucun appel au serveur.
const RATE={aviad:.06,jetav:.06,skyme:.06,oriz:.06,protex:.06,splix:.06,rocketa:.06,balona:.06,helika:.06,kintana:.06};
const W={balance:10000,plays:[],g:{},mine:[],chat:[],n:0};
async function round(id,no){const seed=hex(crypto.getRandomValues(new Uint8Array(32))),point=await pointFrom(seed,id,no,92,CAPS[id]);
 return{round_no:no,seed,seed_hash:hex(await crypto.subtle.digest('SHA-512',new TextEncoder().encode(seed))),point,start:Date.now()+5000,bets:[],done:false}}
function pay(b,m){b.status='won';b.multiplier=m;b.payout=Math.min(1e7,Math.floor(b.stake*m));W.balance+=b.payout}
const did=n=>String(1000000+(n*2654435761)%1000000),MYID=(()=>{let v;try{v=localStorage.getItem('mb-demo-id')}catch{}v||=String(1000000+crypto.getRandomValues(new Uint32Array(1))[0]%1000000);try{localStorage.setItem('mb-demo-id',v)}catch{}return v})();
const stakeOf=(t,v)=>{const[a,b]=t<.75?[1,20]:t<.95?[20,100]:t<.999?[100,500]:[500,5000];return Math.round(a+(b-a)*v*v)*100};
// Participants simulés d'un tour : la mise et la cible de chacun sont fixées au départ.
// Les 300 premiers sont des habitués : même ID et mise proche d'un tour à l'autre.
const rnd=seed=>{let s=seed%2147483646+1;return()=>(s=(s*48271)%2147483647)/2147483647};
const habit=i=>{const u=rnd(i*104729+7);u();u();return{player:did(i+1000),stake:stakeOf(u(),u())}};
const crowd=no=>{const u=rnd(no*7919+1);u();u();
 return Array.from({length:1800+(no*397)%1200},(_,i)=>{const h=habit(i<300?i:300+no*3000+i),v=u(),w=u();
  return{player:h.player,stake:h.stake,target:Math.floor(100*(v<.08?1.2+.8*w:v<.8?2+3*w*w:5+25*w*w*w))/100}})};
// Compteurs simulés calculés à chaque image, pour une baisse joueur par joueur.
function crowdNow(id,m,joined=1){const r=W.g[id]?.cur;if(!r)return null;r.crowd||(r.crowd=budget(crowd(r.round_no)));
 let players=0,out=0,staked=0,won=0;const paid=[],n=Math.floor(r.crowd.length*joined);
 for(let i=0;i<n;i++){const p=r.crowd[i];players++;staked+=p.stake;if(p.target<=m){out++;won+=Math.floor(p.stake*p.target);paid.push(p)}}
 for(const b of r.bets){players++;staked+=b.stake;if(b.status==='won'){out++;won+=b.payout}}
 return{round:id+r.round_no,players,remaining:players-out,staked,won,paid}}
// Simulation : au-delà de 90 % des mises redistribuées, plus aucun participant simulé n'encaisse.
function budget(list){const max=Math.min(5e7,.9*list.reduce((n,p)=>n+p.stake,0));let paid=0;
 [...list].sort((a,b)=>a.target-b.target).forEach(p=>{const g=Math.floor(p.stake*p.target);if(paid+g<=max)paid+=g;else p.target=Infinity});return list}
async function demoApi(path,body){
 if(path.endsWith('/me')){const k=path.split('/')[0];return{id:MYID,history:[...W.mine,...W.plays].filter(x=>x.game===k).sort((x,y)=>y.at-x.at).slice(0,30)}}
 if(path==='share'){const b=W.mine.find(x=>x.id===body.betId);if(!b||!b.point)throw Error('Partage possible après la fin du tour.');W.chat.push({game:b.game,player:MYID,card:{...b},mine:true});return{}}
 const [a,f]=path.split('/'),id=f?a:game,G=W.g[id]||(W.g[id]={h:[],p:round(id,1)});let r=await G.p,t=Date.now();
 G.cur=r;let end=r.start+Math.log(r.point)/RATE[id]*1000;
 if(r.done&&t>end+5000){if(!r.next){r.next=true;G.p=round(id,r.round_no+1)}r=await G.p;t=Date.now();end=r.start+Math.log(r.point)/RATE[id]*1000}
 const m=t>=end?r.point:Math.max(1,Math.floor(Math.exp(RATE[id]*(t-r.start)/1000)*100)/100);
 if(t>=r.start)r.bets.forEach(b=>{if(b.status==='pending'&&b.auto&&b.auto<=m)pay(b,b.auto)});
 if(t>=end&&!r.done){r.done=true;r.bets.forEach(b=>{if(b.status==='pending')b.status='lost'});r.bets.forEach(b=>b.point=r.point);G.h.unshift({rtp:92,cap:CAPS[id],starts_at:new Date(r.start).toISOString(),round_no:r.round_no,point:r.point,seed:r.seed,seed_hash:r.seed_hash})}
 const find=()=>r.bets.find(b=>b.id===body.betId);
 if(a==='play'){const{game:k,choice:c,stake:s}=body;if(!(s>=100&&s<=500000))throw Error('Mise autorisée : 100 à 500 000 MGA.');if(s>W.balance)throw Error('Solde insuffisant.');
  const n=Math.floor(Math.random()*(k==='dice'?100:37)),red=[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36].includes(n);
  const x=k==='dice'?(n<+c?96/+c:0):c==='red'?(red?2:0):c==='black'?(n&&!red?2:0):c==='even'?(n&&n%2===0?2:0):c==='odd'?(n%2?2:0):n===+c?36:0;W.balance+=s*x-s;W.plays.push({id:'c'+ ++W.n,multiplier:x,game:k,at:Date.now(),stake:s,payout:s*x,status:x?'won':'lost'});return{result:n,payout:s*x,balance:W.balance}}
 if(a==='scratch'){const s=body.stake;if(!(s>=100&&s<=500000))throw Error('Mise autorisée : 100 à 500 000 MGA.');if(s>W.balance)throw Error('Solde insuffisant.');
  const n=Math.floor(Math.random()*1000),x=n<2?50:n<7?20:n<47?5:n<177?2:n<437?1:0;W.balance+=s*x-s;W.plays.push({id:'s'+ ++W.n,multiplier:x,game:'scratch',at:Date.now(),stake:s,payout:s*x,status:x?'won':'lost'});return{multiplier:x,payout:s*x,balance:W.balance}}
 if(f==='bet'){if(t>=r.start)throw Error('Les paris sont fermés.');if(!(body.stake>=100&&body.stake<=500000))throw Error('Mise autorisée : 100 à 500 000 MGA.');
  if(body.auto&&body.auto<1.01)throw Error('Encaissement auto : 1,01 minimum.');if(body.stake>W.balance)throw Error('Solde insuffisant.');
  W.balance-=body.stake;const b={id:String(++W.n),slot:body.slot,stake:body.stake,auto:body.auto,status:'pending',at:Date.now(),game:id,round_no:r.round_no};r.bets.push(b);W.mine.unshift(b);return{}}
 if(a==='cancel'){const b=find();if(!b||t>=r.start)throw Error('Trop tard.');W.balance+=b.stake;r.bets.splice(r.bets.indexOf(b),1);W.mine.splice(W.mine.indexOf(b),1);return{}}
 if(a==='cashout'){const b=find();if(!b||b.status!=='pending'||t>=end)throw Error('Trop tard.');pay(b,m);return{}}
 if(f==='extra'){r.crowd||(r.crowd=budget(crowd(r.round_no)));const now=r.done?r.point:t<r.start?0:m;
  const all=[...r.bets.map(x=>({...x,player:MYID})),...r.crowd.map(p=>{const w=p.target<=now;return{player:p.player,stake:p.stake,multiplier:w?p.target:null,status:w?'won':r.done?'lost':'pending'}})];
  const won=all.filter(x=>x.status==='won');
  return{bets:all.sort((x,y)=>y.stake-x.stake).slice(0,20),chat:W.chat.filter(c=>c.game===id),totals:{simulated:true,players:all.length,remaining:all.length-won.length,
   staked:all.reduce((n,x)=>n+x.stake,0),won:won.reduce((n,x)=>n+Math.floor(x.stake*x.multiplier),0)}}}
 if(f==='chat'){W.chat.push({game:id,player:MYID,body:body.text,mine:true});return{}}
 if(f==='lists')return{mine:W.mine.filter(b=>b.game===id).slice(0,30),top:W.mine.filter(b=>b.game===id&&b.status==='won').map(b=>({...b,player:MYID})).sort((x,y)=>y.payout-x.payout).slice(0,20)};
 return{phase:r.done?'crashed':t<r.start?'betting':'running',server_now:new Date().toISOString(),starts_at:new Date(r.start).toISOString(),rate:RATE[id],seed_hash:r.seed_hash,
  crash_point:r.done?r.point:null,balance:W.balance,my_bets:r.bets.map(b=>({...b})),history:G.h.slice(0,30)}}
// Les tours de démonstration tournent en continu, indépendamment des tours réels.
setInterval(()=>Object.keys(GAMES).forEach(id=>demoApi(id+'/state').catch(()=>{})),1000);
