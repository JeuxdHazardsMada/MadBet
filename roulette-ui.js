/* MadBet — Roulette UI/API connector. Loaded after app.js. */
(() => {
  'use strict';
  const VIEW = 'madbet-roulette';
  let busy = false;
  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v);
    }
    for (const child of children) node.append(child);
    return node;
  };
  const style = el('style', {text: `
  .mb-roulette{max-width:900px;margin:0 auto;padding:18px;color:#f8f4e9}.mb-r-head{display:flex;align-items:center;justify-content:space-between;gap:12px}.mb-r-head h1{margin:0;font-size:25px}.mb-r-back,.mb-r-btn{border:1px solid #b99b5b;border-radius:12px;padding:11px 15px;background:#1a211c;color:#f7e6b6;font-weight:800;cursor:pointer}.mb-r-board{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin:18px 0}.mb-r-cell{min-height:45px;border:1px solid #ffffff24;border-radius:8px;color:#fff;font-weight:800;background:#161b19;cursor:pointer}.mb-r-cell.red{background:#8d2929}.mb-r-cell.black{background:#17191d}.mb-r-cell.green{background:#17643d}.mb-r-cell.selected{outline:3px solid #e5c66f}.mb-r-panel{padding:15px;margin:14px 0;border:1px solid #b99b5b55;border-radius:16px;background:#111815}.mb-r-panel label{display:block;margin:8px 0;color:#d9d4c7;font-size:13px}.mb-r-panel select,.mb-r-panel input{width:100%;padding:12px;border-radius:10px;border:1px solid #59645b;background:#080d0b;color:#fff}.mb-r-actions{display:grid;grid-template-columns:1fr 1fr;gap:9px}.mb-r-result{padding:14px;border-radius:12px;background:#20271f;color:#f8e8b6;text-align:center;font-weight:800}.mb-r-history{display:grid;gap:8px}.mb-r-history article{display:flex;justify-content:space-between;gap:10px;padding:10px;border-radius:10px;background:#1a211e;font-size:13px}.mb-r-muted{color:#aeb8b0;font-size:12px}.mb-r-primary{background:linear-gradient(135deg,#d9bd72,#927039);color:#17140c;border:0}.mb-r-error{color:#ffaaa4}.mb-r-scroll{overflow:auto}@media(max-width:520px){.mb-roulette{padding:12px}.mb-r-head h1{font-size:20px}.mb-r-cell{min-height:39px}}
  `});
  document.head.append(style);
  let selectedNumber = 0;
  let selectedType = 'number';
  let selected = '0';
  function ensureView() {
    let root = document.querySelector(`[data-view="${VIEW}"]`);
    if (root) return root;
    root = el('section', { 'data-view': VIEW, class: 'section', hidden: '' });
    root.innerHTML = `<div class="mb-roulette"><header class="mb-r-head"><button class="mb-r-back" type="button" data-r-back>← Jeux</button><h1>♛ Roulette européenne</h1><span class="mb-r-muted">0–36</span></header><div class="mb-r-panel"><div class="mb-r-muted">Choisissez un numéro ou un type de pari.</div><div class="mb-r-board" data-r-board></div><div class="mb-r-actions"><label>Type de pari<select data-r-type><option value="number">Numéro · 36×</option><option value="color">Couleur · 2×</option><option value="parity">Pair / impair · 2×</option><option value="half">1–18 / 19–36 · 2×</option><option value="dozen">Douzaine · 3×</option><option value="column">Colonne · 3×</option></select></label><label>Sélection<select data-r-selection></select></label></div><label>Mise (MGA)<input data-r-stake type="number" min="400" max="500000" step="1" value="400"></label><button class="mb-r-btn mb-r-primary" data-r-spin type="button">Lancer la roulette</button><p class="mb-r-muted">Mise minimale : 400 MGA · maximale : 500 000 MGA. Résultat et paiement calculés côté serveur.</p><div data-r-result class="mb-r-result" aria-live="polite">Prêt à jouer.</div></div><div class="mb-r-panel"><h2>Historique personnel</h2><div data-r-history class="mb-r-history"><p class="mb-r-muted">Chargement…</p></div></div></div>`;
    document.querySelector('main')?.append(root);
    root.querySelector('[data-r-back]').addEventListener('click', () => showView('games'));
    root.querySelector('[data-r-type]').addEventListener('change', e => { selectedType=e.target.value; fillSelections(root); });
    root.querySelector('[data-r-selection]').addEventListener('change', e => { selected=e.target.value; });
    root.querySelector('[data-r-spin]').addEventListener('click', () => spin(root));
    buildBoard(root); fillSelections(root);
    return root;
  }
  function buildBoard(root) {
    const board=root.querySelector('[data-r-board]');
    for(let n=0;n<=36;n++){
      const color=n===0?'green':([1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36].includes(n)?'red':'black');
      const b=el('button',{type:'button',class:`mb-r-cell ${color}`,text:String(n)});
      b.addEventListener('click',()=>{selectedNumber=n;selected=String(n);selectedType='number';root.querySelector('[data-r-type]').value='number';fillSelections(root);});
      board.append(b);
    }
  }
  function fillSelections(root) {
    const select=root.querySelector('[data-r-selection]');
    const options={number:Array.from({length:37},(_,i)=>[String(i),String(i)]),color:[['red','Rouge'],['black','Noir']],parity:[['even','Pair'],['odd','Impair']],half:[['low','1–18'],['high','19–36']],dozen:[['1','1re douzaine'],['2','2e douzaine'],['3','3e douzaine']],column:[['1','Colonne 1'],['2','Colonne 2'],['3','Colonne 3']]};
    select.replaceChildren(...options[selectedType].map(([v,t])=>el('option',{value:v,text:t})));
    if(options[selectedType].some(([v])=>v===selected))select.value=selected;else selected=select.value;
  }
  async function loadHistory(root) {
    const host=root.querySelector('[data-r-history]');
    try {
      const rows=await api('/v1/roulette/history?limit=30');
      host.replaceChildren();
      if(!rows.length){host.append(el('p',{class:'mb-r-muted',text:'Tsy mbola misy historique.'}));return;}
      rows.forEach(row=>host.append(el('article',{},[
        el('b',{text:`#${row.result_number} · ${row.result_color}`}),
        el('span',{text:`Mise ${Number(row.stake).toLocaleString('fr-FR')} MGA`}),
        el('strong',{text:`${Number(row.gross_payout||0).toLocaleString('fr-FR')} MGA`})
      ])));
    } catch(e){host.replaceChildren(el('p',{class:'mb-r-error',text:e.message||'Historique indisponible.'}));}
  }
  async function spin(root) {
    if(busy)return;
    const button=root.querySelector('[data-r-spin]'), result=root.querySelector('[data-r-result]');
    const stake=Number(root.querySelector('[data-r-stake]').value);
    if(!Number.isSafeInteger(stake)||stake<400||stake>500000){result.textContent='Mise tsy maintsy 400–500 000 MGA.';return;}
    busy=true;button.disabled=true;button.textContent='En cours…';result.textContent='Miandry valin’ny serveur…';
    try{
      const reference=`roulette:${crypto.randomUUID()}`;
      const data=await api('/v1/roulette/spin',{method:'POST',body:JSON.stringify({stake,betType:selectedType,selection:selected,reference})});
      const number=data.result_number??data.number??'—';
      const payout=Number(data.gross_payout??data.payout??0);
      result.textContent=`Vokatra: ${number} · ${data.result_color||data.color||''} · Gain: ${payout.toLocaleString('fr-FR')} MGA`;
      await loadHistory(root);
      if(typeof window.refreshBalance==='function')await window.refreshBalance();
    }catch(e){result.textContent=e.message||'Tsy tontosa ny pari.';}
    finally{busy=false;button.disabled=false;button.textContent='Lancer la roulette';}
  }
  function open(){const root=ensureView();showView(VIEW);void loadHistory(root);}
  // Capture phase prevents the old catalogue-only notice handler from firing.
  document.addEventListener('click',event=>{
    const card=event.target.closest('[data-catalog-game="roulette"]');
    if(!card)return;
    event.preventDefault();event.stopImmediatePropagation();open();
  },true);
  window.MADBET_OPEN_ROULETTE=open;
})();
