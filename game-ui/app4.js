(() => {
const RED = [1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
const ORDER = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
const color = n => n === 0 ? '#149a4b' : RED.includes(n) ? '#c0283f' : '#111';
const dlg = (id, html) => { const d = document.createElement('dialog'); d.id = id; d.innerHTML = html; document.body.append(d); return d; };
const casino = dlg('casino', '<h3 id="ctitle"></h3><p class="bal"></p><canvas id="wheel" width="300" height="300"></canvas><div id="dice"><i></i><b>50</b></div><div id="last"></div><p id="cres" role="status"></p><div id="board"></div><div class="chips"></div><input type="number" id="cstake" value="1000" min="100" max="500000" aria-label="Mise (MGA)"><div class="quick"><button id="cplay" class="gold">Jouer</button><button id="cclose">Fermer</button></div>');
const chooser = dlg('chooser', '<h3 id="gname"></h3><p>Comment voulez-vous jouer ?</p><button data-m="demo"><b>Démo</b><small>Argent fictif</small></button><button data-m="real"><b>Réel</b><small>Votre portefeuille MGA</small></button><button data-m="">Annuler</button>');
let next, kind, choice, angle = 0, busyc = false;
window.chooseMode = (name, open) => { next = open; $('gname').textContent = name; chooser.showModal(); };
chooser.onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  chooser.close(); if (!b.dataset.m) return;
  $('mode').querySelector(`[data-m=${b.dataset.m}]`).click();
  $('badge').textContent = mode === 'demo' ? 'Démo' : 'Réel'; next();
};
const w = $('wheel').getContext('2d'), step = Math.PI * 2 / 37;
function wheel(a, ball) {
  w.clearRect(0, 0, 300, 300); w.save(); w.translate(150, 150); w.rotate(a);
  ORDER.forEach((n, i) => {
    w.beginPath(); w.moveTo(0, 0); w.arc(0, 0, 140, i * step, (i + 1) * step); w.fillStyle = color(n); w.fill(); w.strokeStyle = '#d9a33c'; w.stroke();
    w.save(); w.rotate((i + .5) * step); w.fillStyle = '#fff'; w.font = 'bold 11px system-ui'; w.textAlign = 'right'; w.fillText(n, 134, 4); w.restore();
  });
  w.beginPath(); w.arc(0, 0, 82, 0, 7); w.fillStyle = '#2a1a10'; w.fill(); w.restore();
  w.beginPath(); w.arc(150 + 100 * Math.cos(ball), 150 + 100 * Math.sin(ball), 7, 0, 7); w.fillStyle = '#fff'; w.fill();
}
function animate(n, done) {
  const t0 = performance.now(), from = angle, target = -Math.PI / 2 - (ORDER.indexOf(n) + .5) * step;
  const to = from + Math.PI * 8 + ((target - from) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  let tick = 0;
  (function frame(t) {
    const p = Math.max(0, Math.min(1, (t - t0) / (PREF.anim ? 4000 : 300))), e = 1 - (1 - p) ** 3;
    angle = from + (to - from) * e; wheel(angle, -Math.PI / 2 + (1 - e) * Math.PI * 14);
    if (e < .97 && t - tick > 60 + 300 * p) { tick = t; note(900, 'square', .03, .02); }
    p < 1 ? requestAnimationFrame(frame) : done();
  })(t0);
}
const pick = (v, text, cls) => { const b = document.createElement('button'); b.textContent = text; b.dataset.v = v; b.className = cls; $('board').append(b); };
$('board').onclick = e => {
  const v = e.target.dataset.v; if (v === undefined || busyc) return;
  choice = v; [...$('board').children].forEach(b => b.classList.toggle('sel', b.dataset.v === v));
  if (kind === 'dice') { $('dice').firstChild.style.width = v + '%'; }
};
for (const v of [100, 1000, 10000, 100000, 500000]) { const b = document.createElement('button'); b.textContent = fmt(v); b.onclick = () => { $('cstake').value = v; }; casino.querySelector('.chips').append(b); }
const balanceNow = () => { casino.querySelector('.bal').textContent = `${mode === 'demo' ? 'Démo' : 'Réel'} · Solde : ${$('balance').textContent}`; };
window.openCasino = (game, name) => {
  kind = game; $('ctitle').textContent = name; $('cres').textContent = ''; $('last').replaceChildren(); $('board').replaceChildren(); $('board').className = game;
  $('wheel').hidden = game === 'dice'; $('dice').hidden = game !== 'dice';
  if (game === 'dice') { pick('48', 'Sous 48 · 2x', ''); pick('32', 'Sous 32 · 3x', ''); pick('12', 'Sous 12 · 8x', ''); }
  else {
    for (let n = 0; n < 37; n++) pick(String(n), n, n === 0 ? 'green' : RED.includes(n) ? 'red' : 'black');
    for (const [v, t] of [['red', 'Rouge'], ['black', 'Noir'], ['even', 'Pair'], ['odd', 'Impair']]) pick(v, t, 'wide ' + v);
    wheel(angle, -Math.PI / 2);
  }
  $('board').querySelector(`[data-v="${game === 'dice' ? '48' : 'red'}"]`).click(); balanceNow(); casino.showModal();
};
$('cclose').onclick = () => casino.close();
$('cplay').onclick = async () => {
  const btn = $('cplay'); btn.disabled = busyc = true; $('cres').textContent = 'Les jeux sont faits…';
  try {
    const r = await api('play', { game: kind, choice, stake: Number($('cstake').value) });
    const finish = () => {
      const chip = document.createElement('span'); chip.textContent = r.result; chip.style.background = kind === 'dice' ? '#1d2340' : color(r.result); $('last').prepend(chip);
      $('cres').textContent = `${r.result} · ${r.payout ? `Gagné : ${fmt(r.payout)} MGA` : 'Perdu'}`;
      $('balance').textContent = fmt(r.balance) + ' MGA'; balanceNow(); note(r.payout ? 880 : 160, 'triangle', .4, .08); btn.disabled = busyc = false;
    };
    if (kind === 'roulette') animate(r.result, finish);
    else { $('dice').lastChild.textContent = '…'; $('dice').lastChild.style.left = r.result + '%'; setTimeout(() => { $('dice').lastChild.textContent = r.result; finish(); }, 1200); }
  } catch (e) { $('cres').textContent = e.message; btn.disabled = busyc = false; }
};
})();
