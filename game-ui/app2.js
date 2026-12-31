// Chaque jeu : ciel [haut, bas], décor, trajectoire (p de 0 à 1 → [x, y]).
(() => {
const W = 580, many = (n, f) => { for (let k = 0; k < n; k++) f(k); };
const dot = (c, x, y, r) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const T = {
  aviad:{ sky:['#140f33','#e08a2c'], path:p=>[30+500*p, 240-190*p*p] },
  jetav:{ sky:['#02030c','#3b1d6e'], path:p=>[30+500*p, 240-200*Math.sqrt(p)],
    deco:(c,t)=>many(50,k=>{c.fillStyle='#fff';c.fillRect(mod(k*97-t/(4+k%5),W),k*53%260,2+k%3*5,2)}) },
  skyme:{ sky:['#1c7ed6','#bfe3ff'], path:(p,t)=>[290+120*Math.sin(t/900), 225-180*p],
    deco:(c,t)=>many(7,k=>{const x=mod(k*120-t/60,W+80)-40,y=40+k*61%180;c.fillStyle='#ffffffaa';dot(c,x,y,18);dot(c,x+20,y+5,22);dot(c,x+42,y,15)}) },
  oriz:{ sky:['#001b18','#0b4d3c'], path:(p,t)=>[30+500*p, 200-130*p+35*Math.sin(p*18+t/500)],
    deco:(c,t)=>{c.strokeStyle='#54f0a855';c.lineWidth=1;many(5,k=>{c.beginPath();c.arc(290,260,mod(k*60+t/25,300),Math.PI,0);c.stroke()})} },
  protex:{ sky:['#0a1030','#24356f'], path:p=>[290, 215-150*p],
    deco:(c,t)=>{c.strokeStyle='#6d8bff44';c.lineWidth=2;many(12,k=>{c.beginPath();const x=k%6*110+(k>5?55:0),y=k>5?180:80;many(7,i=>c.lineTo(x+45*Math.cos(i*1.047),y+45*Math.sin(i*1.047)));c.stroke()})} },
  splix:{ sky:['#12021f','#43106b'], path:p=>[290+(20+200*p)*Math.cos(p*14), 130+(10+90*p)*Math.sin(p*14)],
    deco:(c,t)=>many(90,k=>{const a=k*.35+t/2000,r=k*3.4;c.fillStyle='#c96bff66';dot(c,290+r*Math.cos(a),130+r*.6*Math.sin(a),2+k/30)}) },
  rocketa:{ sky:['#1a0500','#8a2a0a'], path:p=>[40+490*p, 40+180*p],
    deco:(c,t)=>many(18,k=>{c.fillStyle='#ffb02077';dot(c,mod(k*83-t/8,W),mod(k*47+t/14,260),1+k%4)}) },
  balona:{ sky:['#ff8fc7','#ffe3b3'], path:(p,t)=>[290+25*Math.sin(t/700), 190-100*p],
    deco:(c,t)=>many(9,k=>{c.fillStyle=['#7c4dff66','#00a2ff66','#ffffff99'][k%3];dot(c,k*71%W,280-mod(k*53+t/30,310),9+k%3*4)}) },
  helika:{ sky:['#0c1a24','#37544a'], path:(p,t)=>[60+440*p, 175-110*Math.min(1,p*2)+5*Math.sin(t/120)],
    deco:(c,t)=>many(16,k=>{const x=mod(k*48-t/30,W+60)-40,h=30+k*37%70;c.fillStyle='#08131a';c.fillRect(x,260-h,34,h);c.fillStyle='#ffe14d';c.fillRect(x+8,268-h,5,5);c.fillRect(x+22,284-h,5,5)}) },
  kintana:{ sky:['#000010','#1b1b4a'], path:p=>[30+500*p, 230-180*Math.abs(Math.sin(p*4.7))],
    deco:(c,t)=>many(70,k=>{c.fillStyle='#ffe14d';c.globalAlpha=.3+.7*Math.abs(Math.sin(t/600+k));dot(c,k*131%W,k*67%260,1+k%2);c.globalAlpha=1}) } };

// Outil propre à chaque jeu (affichage et aide à la saisie ; les gains restent calculés par le serveur).
const $$ = () => document.querySelectorAll('.bet');
const autos = (a, b) => $$().forEach((x, i) => { x.querySelectorAll('input[type=number]')[1].value = i ? b ?? a : a; });
const buttons = (title, list) => `<b>${title}</b><div class="quick">${list.map(v => `<button data-v="${v[0]}">${v[1]}</button>`).join('')}</div>`;
let lost = 0, seen = '';
const TOOL = {
  aviad:{ html:'<b>Duo : deux mises indépendantes, une pour sécuriser, une pour viser haut.</b>'+buttons('',[['1.5','Préparer 1,50x et 5x']]), click:()=>autos(1.5,5) },
  jetav:{ html:buttons('Turbo : cible en un geste',[['1.5','1,5x'],['2','2x'],['5','5x'],['10','10x']]), click:v=>autos(v) },
  skyme:{ html:'' },
  oriz:{ html:'' },
  splix:{ html:buttons('Split : partager un budget entre 1,5x et 3x',[['1000','1 000'],['2000','2 000'],['5000','5 000']]), click:v=>{$$().forEach(x=>{x.querySelector('input').value=v/2});autos(1.5,3);render()} },
  rocketa:{ html:buttons('Propulsion : ajuster la mise',[['.5','÷2'],['2','×2']]), click:v=>{$$().forEach(x=>{const i=x.querySelector('input');i.value=Math.min(500000,Math.max(100,i.value*v))});render()} },
  balona:{ html:'' },
  protex:{ html:'' },
  helika:{ html:'<b>Limite de pertes : arrête la mise automatique</b><input type="number" id="limit" value="5000" min="1000" step="1000" aria-label="Limite en MGA"><output></output>',
    live:()=>{const key=state.round_no, l=state.my_bets.filter(b=>b.status==='lost').reduce((n,b)=>n+b.stake,0);
      if(state.phase==='crashed'&&seen!==key){seen=key;lost+=l}
      if(lost>=+$('limit').value)$$().forEach(x=>{x.querySelector('[type=checkbox]').checked=false});return[0,`Pertes cette session : ${fmt(lost)} MGA`]} },
  kintana:{ html:'' } };

window.FX = {
  draw(c, id, t, moving) {
    const g = c.createLinearGradient(0, 0, 0, 260); g.addColorStop(0, T[id].sky[0]); g.addColorStop(1, T[id].sky[1]);
    c.fillStyle = g; c.fillRect(0, 0, W, 260);
    if (id === 'aviad') decor(moving ? t : 0); else T[id].deco(c, moving ? t : 0);
  },
  path: (id, p, t) => T[id].path(p, t),
  select(id) {
    document.body.dataset.game = id; lost = 0; seen = '';
    const el = $('tool'), tool = TOOL[id]; el.innerHTML = tool.html; el.hidden = !tool.html;
    el.onclick = e => { const v = e.target.dataset.v; if (v !== undefined) tool.click(v); };
    $$()[1].hidden = !!tool.one;
  },
  live(id, m) {
    const tool = TOOL[id]; if (!tool.live) return;
    const [value, text] = tool.live(m), el = $('tool'), bar = el.querySelector('progress');
    if (bar) bar.value = value; el.querySelector('output').textContent = text;
  } };
})();
