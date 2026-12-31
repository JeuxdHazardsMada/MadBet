(() => {
const d = document.createElement('dialog'); d.id = 'scratch';
d.innerHTML = '<h3>Grattage MadBet</h3><p>3 symboles identiques : gain. 👑 50x · 💎 20x · 🔔 5x · 🍀 2x · 🪙 1x</p><div id="ticket"><div id="cells"></div><canvas id="foil" width="270" height="270"></canvas></div><p id="sres" role="status"></p><input type="number" id="sstake" value="1000" min="100" max="500000" aria-label="Mise (MGA)"><div class="quick"><button id="splay" class="gold">Acheter un ticket</button><button id="sall" hidden>Tout révéler</button><button id="sclose">Fermer</button></div>';
document.body.append(d);
const SYM = { 50: '👑', 20: '💎', 5: '🔔', 2: '🍀', 1: '🪙' }, all = Object.values(SYM), c = $('foil').getContext('2d');
const mix = a => a.map(v => [Math.random(), v]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
let result = null, down = false;
function foil() {
  c.globalCompositeOperation = 'source-over'; c.fillStyle = '#b8912f'; c.fillRect(0, 0, 270, 270);
  c.fillStyle = '#22110c'; c.font = 'bold 22px system-ui'; c.textAlign = 'center'; c.fillText('Grattez ici', 135, 140); $('foil').hidden = false;
}
function reveal() {
  if (!result) return;
  $('foil').hidden = true; $('sall').hidden = true; $('splay').disabled = false;
  $('sres').textContent = result.payout ? `Gagné : ${fmt(result.payout)} MGA` : 'Perdu';
  $('balance').textContent = fmt(result.balance) + ' MGA'; note(result.payout ? 880 : 160, 'triangle', .4, .08); result = null;
}
function rub(e) {
  if (!down || !result) return;
  const r = $('foil').getBoundingClientRect();
  c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc((e.clientX - r.left) * 270 / r.width, (e.clientY - r.top) * 270 / r.height, 22, 0, 7); c.fill();
}
$('foil').onpointerdown = e => { down = true; $('foil').setPointerCapture(e.pointerId); rub(e); };
$('foil').onpointermove = rub;
$('foil').onpointerup = () => {
  down = false;
  const px = c.getImageData(0, 0, 270, 270).data; let clear = 0;
  for (let i = 3; i < px.length; i += 4) if (!px[i]) clear++;
  if (clear > 270 * 270 * .5) reveal();
};
$('sall').onclick = reveal;
$('sclose').onclick = () => { reveal(); d.close(); };
d.addEventListener('cancel', reveal);
$('splay').onclick = async () => {
  $('splay').disabled = true; $('sres').textContent = '';
  try {
    const r = await api('scratch', { stake: Number($('sstake').value) });
    // Le résultat est fixé par le serveur ; le grattage ne fait que l'afficher.
    const win = SYM[r.multiplier];
    const cells = win ? mix([win, win, win, ...mix(all.filter(s => s !== win).flatMap(s => [s, s])).slice(0, 6)]) : mix(all.flatMap(s => [s, s])).slice(0, 9);
    $('cells').replaceChildren(...cells.map(s => { const x = document.createElement('b'); x.textContent = s; return x; }));
    result = r; foil(); $('sall').hidden = false;
  } catch (e) { $('sres').textContent = e.message; $('splay').disabled = false; }
};
foil();
})();
