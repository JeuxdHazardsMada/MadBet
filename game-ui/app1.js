// id: nom, icône, couleur, animation, slogan
const GAMES = {
  aviad:['AviaD','✈️','#ff4d6d','takeoff','Décollez avant la chute'], jetav:['JetAv','🚀','#ffb020','launch','Pleins gaz vers le sommet'],
  skyme:['SkyMe','🪂','#38d6ff','drop','Le ciel vous attend'], oriz:['OriZ','🛸','#54f0a8','zig','Une trajectoire d’un autre monde'],
  protex:['ProteX','🛡️','#6d8bff','shield','Gardez le contrôle'], splix:['SpliX','🌀','#c96bff','spiral','Entrez dans la spirale'],
  rocketa:['Rocketa','☄️','#ff7a3d','comet','Filez comme une comète'], balona:['Balona','🎈','#ff72c6','float','Montez avant que ça éclate'],
  helika:['Helika','🚁','#c6e84a','rotor','Prenez de la hauteur'], kintana:['Kintana','⭐','#ffe14d','stars','Visez les étoiles'] };
// Silhouettes originales MadBet, dessinées dans un carré de -30 à 30 : [corps, détails].
const ART = {
  aviad:['M-28 2Q-10 -10 18 -6Q30 -2 28 3Q10 10 -22 8L-30 -10L-20 -10Z','M-6 2L-18 22L-6 22L10 3ZM24 -14h4v30h-4Z'],
  jetav:['M-24 -9H6Q28 -6 30 0Q28 6 6 9H-24Z','M-18 -9L-28 -22L-6 -9ZM-18 9L-28 22L-6 9ZM4 -4h10v8H4Z'],
  skyme:['M-28 -6Q0 -38 28 -6Q14 -14 0 -6Q-14 -14 -28 -6Z','M-27 -6L-3 14L-1 13L-24 -7ZM27 -6L3 14L1 13L24 -7ZM-5 12h10v14H-5Z'],
  oriz:['M-30 4Q0 -12 30 4Q0 20 -30 4Z','M-13 -3Q0 -24 13 -3Z'],
  protex:['M0 -28L24 -16Q22 16 0 28Q-22 16 -24 -16Z','M-4 -14h8v10h10v8H4v10h-8V4h-10v-8h10Z'],
  splix:['M0 -28L8 -8L28 0L8 8L0 28L-8 8L-28 0L-8 -8Z','M-7 0a7 7 0 1 0 14 0a7 7 0 1 0-14 0Z'],
  rocketa:['M4 -14a15 15 0 1 1 -1 28L-30 18L-12 4L-28 -4L-8 -5L-20 -18Z','M5 -4a6 6 0 1 0 1 0Z'],
  balona:['M0 -28C30 -26 26 6 6 14H-6C-26 6 -30 -26 0 -28Z','M-6 19h12v9H-6ZM-6 14l2 6h1l-1-6ZM6 14l-2 6h-1l1-6Z'],
  helika:['M-10 -6Q18 -14 24 6Q10 16 -8 10L-28 2V-4Z','M-26 -18h50v3h-50ZM-2 -16h4v10h-4ZM-14 18h34v3h-34Z'],
  kintana:['M0 -29L8 -9L29 -8L13 6L19 27L0 15L-19 27L-13 6L-29 -8L-8 -9Z','M-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z'] };
function sprite(c, id, x, y, size = 1, angle = 0) {
  c.save(); c.translate(x, y); c.rotate(angle); c.scale(size, size);
  c.fillStyle = GAMES[id][2]; c.fill(new Path2D(ART[id][0])); c.fillStyle = '#fff'; c.fill(new Path2D(ART[id][1])); c.restore();
}
// Fond propre à chaque jeu : [vitesse x, vitesse y, longueur du trait, épaisseur].
const SKY = { aviad:[-90,0,34,3], jetav:[-240,60,50,2], skyme:[0,-45,2,6], oriz:[-20,8,2,3], protex:[0,30,10,2],
  splix:[60,60,8,3], rocketa:[-160,120,26,2], balona:[10,50,1,9], helika:[-120,0,14,2], kintana:[-12,4,1,3] };
const mod = (v, n) => ((v % n) + n) % n;
function sky(id, t, moving) {
  const [vx, vy, len, w] = SKY[id], s = moving ? t / 1000 : t / 6000, d = Math.hypot(vx, vy) || 1;
  cx.strokeStyle = GAMES[id][2]; cx.lineWidth = w; cx.lineCap = 'round'; cx.globalAlpha = 0.3;
  for (let k = 0; k < 24; k++) {
    const x = mod(k * 137 + vx * s, 620) - 20, y = mod(k * 71 + vy * s, 280) - 10;
    cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x - vx / d * len, y - vy / d * len); cx.stroke();
  }
  cx.globalAlpha = 1;
}
// Décor MadBet : crépuscule malgache, collines et baobabs.
function decor(t) {
  const sunset = cx.createLinearGradient(0, 0, 0, 260);
  sunset.addColorStop(0, '#140f33'); sunset.addColorStop(0.65, '#6b2b50'); sunset.addColorStop(1, '#e08a2c');
  cx.fillStyle = sunset; cx.fillRect(0, 0, 580, 260);
  cx.fillStyle = '#3a1830'; cx.beginPath(); cx.moveTo(0, 260);
  for (let x = 0; x <= 580; x += 20) cx.lineTo(x, 218 + 18 * Math.sin((x + t / 90) / 70));
  cx.lineTo(580, 260); cx.fill();
  cx.fillStyle = cx.strokeStyle = '#150a18'; cx.lineWidth = 3; cx.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    const x = mod(k * 180 - t / 35, 720) - 70, h = k % 2 ? 62 : 46;
    cx.beginPath(); cx.moveTo(x - 9, 260); cx.quadraticCurveTo(x - 3, 250 - h / 2, x - 5, 260 - h);
    cx.lineTo(x + 5, 260 - h); cx.quadraticCurveTo(x + 3, 250 - h / 2, x + 9, 260); cx.fill();
    for (const [dx, dy] of [[-22, -12], [-9, -20], [8, -19], [21, -10]]) {
      cx.beginPath(); cx.moveTo(x, 262 - h); cx.lineTo(x + dx, 260 - h + dy); cx.stroke();
      cx.beginPath(); cx.arc(x + dx, 260 - h + dy, 6, 0, 7); cx.fill();
    }
  }
}
const CAPS = { aviad:1000, jetav:10000, skyme:100, oriz:500, protex:50, splix:200, rocketa:5000, balona:25, helika:250, kintana:2000 };
let account = 'invite';
const PREF = { anim: true, music: true, avatar: '🦁' };
const savePref = () => { try { localStorage.setItem('mb-pref:' + account, JSON.stringify(PREF)); } catch {} document.body.classList.toggle('noanim', !PREF.anim); };
function usePref(id) {
  account = id; Object.assign(PREF, { anim: true, music: true, avatar: '🦁' });
  try { Object.assign(PREF, JSON.parse(localStorage.getItem('mb-pref:' + id))); } catch {}
  document.body && document.body.classList.toggle('noanim', !PREF.anim);
}
let crashAt = 0;
const $ = id => document.getElementById(id);
const fmt = n => Number(n || 0).toLocaleString('fr-FR');
const boxes = [];
let mode = 'demo', token = null, game = 'aviad', state = null, offset = 0, timer, extraTimer, introTimer, busy = false, audio = null, sound = false, lastPhase = '';

// Le jeton vient de l'application parente (jamais dans l'URL).
addEventListener('message', e => {
  if (e.source !== parent || e.data?.type !== 'crash-token') return;
  token = e.data.token; if (mode === 'real') { say(''); if (inLobby()) showLobby(); else { poll(); extra(); } }
});
const askToken = () => parent.postMessage({ type: 'crash-ready' }, '*');

async function api(path, body) {
  if (mode === 'demo') return demoApi(path, body);
  if (!token) throw new Error('Mode réel : ouvrez le jeu depuis votre compte MadBet.');
  const r = await fetch('/api/crash/' + path, { method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401) askToken();
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(/duplicate key/.test(data.error) ? 'Mise déjà placée.' : data.error || 'Erreur du serveur.');
  return data;
}
const say = text => { $('msg').textContent = text; };

async function poll() {
  clearTimeout(timer);
  if (mode === 'real' && !token) return;
  const wanted = game, m = mode;
  try {
    const s = await api(wanted + '/state');
    if (wanted !== game || m !== mode) return;
    state = s; offset = Date.parse(s.server_now) - Date.now();
    if ($('msg').textContent === 'Connexion…') say('');
    render();
  } catch (e) { say(e.message); }
  clearTimeout(timer); timer = setTimeout(poll, 1000);
}
const live = () => Math.max(1, Math.floor(Math.exp(state.rate * (Date.now() + offset - Date.parse(state.starts_at)) / 1000) * 100) / 100);
const line = (box, text, tag = 'div', cls = '') => { const d = document.createElement(tag); d.textContent = text; d.className = cls; box.append(d); };

let tab = 'all';
function chatLine(c) {
  const d = document.createElement('div'), k = c.card;
  if (c.mine) d.classList.add('me');
  if (!k) { d.textContent = c.mine ? c.body : `${mask(c.player)} : ${c.body}`; return d; }
  d.classList.add('share', k.status); line(d, c.mine ? 'Vous' : `ID ${mask(c.player)}`, 'span');
  line(d, k.status === 'won' ? `+${fmt(k.payout)} MGA` : 'Perdu', 'b');
  line(d, `Mise ${fmt(k.stake)} · retrait ${k.status === 'won' ? Number(k.multiplier).toFixed(2) + 'x' : '—'} · fin ${Number(k.point).toFixed(2)}x`, 'span');
  return d;
}
async function extra() {
  clearTimeout(extraTimer);
  const g = game, t = tab, md = mode;
  if (md === 'real' && !token) return;
  try {
    const x = await api(g + '/extra'), l = t === 'all' ? null : await api(g + '/lists');
    if (g !== game || t !== tab || md !== mode) return;
    const tt = x.totals || {};
    if (!tt.simulated) (x.bets || []).filter(b => b.status === 'won').forEach(b => {
      const key = g + state?.round_no + b.player + b.stake;
      if (!told.has(key)) { told.add(key); toast(b.player, b.stake * b.multiplier, b.multiplier); }
    });
    if (!tt.simulated) countUp(tt.players, tt.remaining ?? tt.players);
    $('tpl').textContent = tt.simulated ? 'en jeu (simulation)' : 'joueurs en jeu'; if (!tt.simulated) { sums.key = g + state?.round_no; sums.staked = Number(tt.staked || 0); sums.won = Number(tt.won || 0); }
    const status = { pending: 'en jeu', lost: 'perdu' };
    const rows = l ? l[t] : x.bets;
    $('feed').replaceChildren(); $('chat').replaceChildren();
    const gain = b => b.status === 'lost' || !b.multiplier ? 0 : Number(b.payout ?? Math.floor(b.stake * b.multiplier));
    const row = (cells, cls) => { const d = document.createElement('div'); d.className = 'row ' + cls; cells.forEach(c => line(d, c, 'span')); $('feed').append(d); };
    row([t === 'mine' ? 'Tour' : 'ID', 'Mise', 'X', 'Gain'], 'head');
    rows.forEach(b => row([b.player ? mask(b.player) : `n° ${b.round_no}`, fmt(b.stake), b.multiplier ? Number(b.multiplier).toFixed(2) + 'x' : status[b.status] || '—', gain(b) ? fmt(gain(b)) : '—'], gain(b) ? 'win' : ''));
    if (!rows.length) line($('feed'), md === 'real' && t === 'all' ? 'Aucune mise sur ce tour. Soyez le premier.' : 'Aucune mise pour le moment.');
    $('total').textContent = `${t === 'all' ? `Top 20 des mises sur ${x.totals?.players ?? rows.length}${x.totals?.simulated ? ' (simulation)' : ''}` : `${rows.length} mise(s)`} · gains affichés : ${fmt(rows.reduce((n, b) => n + gain(b), 0))} MGA`;
    x.chat.forEach(c => $('chat').append(chatLine(c)));
  } catch (e) { say(e.message); }
  clearTimeout(extraTimer); extraTimer = setTimeout(extra, 1000);
}
[...$('tabs').children].forEach(b => b.onclick = () => {
  tab = b.dataset.t; [...$('tabs').children].forEach(x => x.classList.toggle('on', x === b)); $('feed').replaceChildren(); extra();
});
$('help').onclick = () => $('rules').showModal();

function render() {
  if (!state) return;
  $('balance').textContent = fmt(state.balance ?? 0) + ' MGA';
  $('hist').replaceChildren();
  state.history.forEach(h => { const v = Number(h.point); line($('hist'), v.toFixed(2) + 'x', 'span', v >= 10 ? 'hi' : v >= 2 ? 'mid' : '');
    const tm = document.createElement('small'); tm.textContent = heure(h.starts_at); $('hist').lastChild.append(tm);
    $('hist').lastChild.onclick = () => showRound(h); });
  $('hash').textContent = state.seed_hash;
  boxes.forEach((box, i) => {
    const b = state.my_bets.find(x => x.slot === i + 1), btn = box.querySelector('.go');
    const cash = b?.status === 'pending' && state.phase === 'running';
    btn.classList.toggle('cash', cash);
    const cancel = b?.status === 'pending' && state.phase === 'betting';
    btn.classList.toggle('cancel', cancel);
    btn.disabled = busy || (b ? !(cash || cancel) : state.phase !== 'betting');
    btn.textContent = !b ? `Miser ${fmt(box.querySelector('input').value)} MGA` : cash ? `Encaisser ${fmt(Math.floor(b.stake * live()))} MGA`
      : b.status === 'won' ? `Gagné : ${fmt(b.payout)} MGA` : b.status === 'lost' ? 'Perdu' : cancel ? 'Annuler' : 'Mise placée';
  });
  verify();
}
let checked = '';
const heure = t => t ? new Date(t).toLocaleTimeString('fr-FR') : '—';
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const bytes = t => new TextEncoder().encode(t);
// Même calcul que le serveur : HMAC-SHA-512(graine, « jeu:tour »), 6 premiers octets.
async function pointFrom(seed, id, no, rtp = 97, cap = 1000) {
  const key = await crypto.subtle.importKey('raw', Uint8Array.from(seed.match(/../g), x => parseInt(x, 16)), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  const n = BigInt('0x' + hex(await crypto.subtle.sign('HMAC', key, bytes(`${id}:${no}`))).slice(0, 12)), max = 1n << 48n;
  const p = BigInt(rtp) * max / (max - n);
  return Number(p < 100n ? 100n : p > BigInt(cap) * 100n ? BigInt(cap) * 100n : p) / 100;
}
async function verify() {
  const h = state.history[0], id = game;
  if (!h || !crypto.subtle || h.seed_hash.length !== 128 || checked === id + h.round_no) return;
  checked = id + h.round_no;
  const same = hex(await crypto.subtle.digest('SHA-512', bytes(h.seed))) === h.seed_hash;
  const point = await pointFrom(h.seed, id, h.round_no, h.rtp, h.cap);
  if (id !== game) return;
  const tile = (label, value, ok) => { const d = document.createElement('div'); d.className = 'pcard ' + (ok === undefined ? '' : ok ? 'ok' : 'ko'); line(d, label, 'span'); line(d, value, 'b'); return d; };
  $('proof').replaceChildren(tile('Dernier tour', `n° ${h.round_no}`), tile('Résultat', `${Number(h.point).toFixed(2)}x`),
    tile('Empreinte', same ? '✔ Conforme' : '✘ Non conforme', same), tile('Recalcul', `${point === Number(h.point) ? '✔' : '✘'} ${point.toFixed(2)}x`, point === Number(h.point)));
}

const cx = $('cv').getContext('2d');
function beep(f) {
  if (!sound) return;
  const o = audio.createOscillator(), g = audio.createGain();
  o.frequency.value = f; g.gain.value = 0.05; o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.18);
}
// Courbe et décor classiques des jeux crash, aux couleurs de chaque jeu.
const curve = (p, t) => { const w = Math.min(1, p * 1.6); return [24 + 480 * w, 236 - 170 * w * w + (p > .6 ? 10 * Math.sin(t / 450) : 0)]; };
function scene(t, moving) {
  cx.fillStyle = '#0b0b12'; cx.fillRect(0, 0, 580, 260);
  cx.save(); cx.translate(0, 260); cx.rotate(moving ? t / 9000 : 0); cx.fillStyle = '#ffffff0a';
  for (let k = 0; k < 36; k += 2) { cx.beginPath(); cx.moveTo(0, 0); cx.arc(0, 0, 760, k * Math.PI / 18, (k + 1) * Math.PI / 18); cx.fill(); }
  cx.restore();
  const glow = cx.createRadialGradient(290, 130, 0, 290, 130, 260);
  glow.addColorStop(0, GAMES[game][2] + '38'); glow.addColorStop(1, GAMES[game][2] + '00'); cx.fillStyle = glow; cx.fillRect(0, 0, 580, 260);
  cx.fillStyle = '#ffffff30'; cx.fillRect(24, 16, 1, 220); cx.fillRect(24, 236, 540, 1);
  const s = moving ? t / 25 : 0;
  for (let k = 0; k < 10; k++) {
    cx.fillStyle = '#ffffffaa'; cx.fillRect(mod(k * 60 - s, 540) + 24, 246, 3, 3);
    cx.fillStyle = GAMES[game][2]; cx.fillRect(11, mod(k * 24 + s, 220) + 16, 3, 3);
  }
}
let shownLeft = null;
function countUp(total, target) {
  if (total === undefined) { shownLeft = null; $('tp').textContent = '0'; return; }
  const from = shownLeft === null || target > shownLeft ? target : shownLeft, t0 = performance.now(), id = ++countUp.id;
  (function step() {
    if (id !== countUp.id) return;
    const p = Math.min(1, (performance.now() - t0) / 900); shownLeft = Math.round(from + (target - from) * p);
    $('tp').textContent = `${shownLeft} / ${total}`; if (p < 1) requestAnimationFrame(step);
  })();
}
countUp.id = 0;
// La trace suit la logique de chaque jeu : courbe, réacteur, corde, spirale, bouclier.
function trail(p, x, y, color, t) {
  cx.strokeStyle = cx.fillStyle = color; cx.lineWidth = 4; cx.beginPath();
  if (game === 'aviad') {
    cx.moveTo(24, 236); cx.quadraticCurveTo(24 + (x - 24) * .55, 236, x, y); cx.stroke();
    cx.lineTo(x, 236); cx.closePath(); cx.globalAlpha = .25; cx.fill();
  } else if (game === 'jetav' || game === 'rocketa') {
    for (let k = 1; k < 18; k++) { const q = FX.path(game, Math.max(0, p - k * .018), t); cx.globalAlpha = 1 - k / 18; cx.fillStyle = k % 2 ? '#ffb020' : color;
      cx.beginPath(); cx.arc(q[0] - 14, q[1] + Math.sin(t / 60 + k) * 3, 9 - k * .4, 0, 7); cx.fill(); }
  } else if (game === 'balona') { cx.lineWidth = 2; cx.moveTo(x, y + 28); cx.quadraticCurveTo(x - 20, (y + 260) / 2, x, 260); cx.stroke(); }
  else if (game === 'protex') { for (let k = 0; k < 3; k++) { cx.globalAlpha = .7 - k * .2; cx.beginPath(); cx.arc(x, y, 34 + k * 12 + 4 * Math.sin(t / 200), 0, 7); cx.stroke(); } }
  else if (game === 'helika') { cx.globalAlpha = .18; cx.moveTo(x, y); cx.lineTo(x - 45, 260); cx.lineTo(x + 45, 260); cx.fill(); }
  else { cx.setLineDash(game === 'skyme' ? [6, 8] : []); for (let k = 0; k <= 60; k++) cx.lineTo(...FX.path(game, p * k / 60, t)); cx.stroke(); cx.setLineDash([]); }
  cx.globalAlpha = 1;
}
// Les totaux montent pas à pas jusqu’à leur valeur réelle.
const sums = { key: '', staked: 0, won: 0 }, seenSums = { key: '', staked: 0, won: 0 };
function climb() {
  if (seenSums.key !== sums.key) Object.assign(seenSums, { key: sums.key, staked: 0, won: 0 });
  for (const [k, el] of [['staked', 'ts'], ['won', 'tw']]) {
    const gap = sums[k] - seenSums[k];
    seenSums[k] = gap > 0 ? seenSums[k] + Math.ceil(gap * .008) : sums[k];
    $(el).textContent = fmt(seenSums[k]);
  }
}
// ID public masqué : 2 premiers et 2 derniers chiffres (l’API l’envoie déjà ainsi).
const mask = id => /^\d{7}$/.test(id) ? `${id.slice(0, 2)}***${id.slice(-2)}` : id;
const told = new Set(); let lastToast = 0;
function toast(id, gain, mult, simulated) {
  if (document.body.dataset.view !== 'game') return;
  const box = $('toasts'), d = document.createElement('div');
  line(d, `ID ${mask(id)} · ${Number(mult).toFixed(2)}x${simulated ? ' · simulation' : ''}`, 'span'); line(d, `+${fmt(Math.floor(gain))} MGA vers son compte`, 'b');
  box.prepend(d); while (box.children.length > 3) box.lastChild.remove(); setTimeout(() => d.remove(), 3000);
}
function frame(ts = 0) {
  cx.clearRect(0, 0, 580, 260);
  const calm = !PREF.anim || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const moving = !calm && state?.phase === 'running';
  if (game === 'aviad') scene(ts, moving); else FX.draw(cx, game, ts, moving);
  if (state) {
    const phase = state.phase, dead = phase === 'crashed', color = dead ? '#ff4d7d' : GAMES[game][2];
    const left = Math.ceil((Date.parse(state.starts_at) - Date.now() - offset) / 1000);
    const m = dead ? Number(state.crash_point) : live();
    const secs = Math.max(0, (Date.parse(state.starts_at) - Date.now() - offset) / 1000);
    $('mult').style.setProperty('--p', Math.min(100, secs * 20) + '%');
    $('mult').textContent = phase === 'betting' ? secs.toFixed(1) : (dead ? 'Envolé à ' : '') + m.toFixed(2) + 'x';
    $('mult').className = phase === 'betting' ? 'ring' : '';
    $('stage').className = dead ? 'crash' : '';
    if (phase !== 'betting') {
      const p = Math.min(1, Math.log(m) / Math.log(3)), [x, y] = game === 'aviad' ? curve(p, dead || calm ? 0 : ts) : FX.path(game, p, dead || calm ? 0 : ts);
      if (!dead) trail(p, x, y, color, ts);
      if (!dead) { crashAt = 0; sprite(cx, game, x + 14, y - 6, 1.35, ['aviad','jetav','rocketa','helika'].includes(game) ? -0.2 * p : Math.sin(ts / 300) * 0.12); }
      else {
        crashAt ||= ts;
        const a = (ts - crashAt) / 900;
        if (a < 1 && !calm) {
          cx.globalAlpha = 1 - a; cx.strokeStyle = color; cx.lineWidth = 6;
          cx.beginPath(); cx.arc(x, y, 10 + 90 * a, 0, 7); cx.stroke();
          for (let k = 0; k < 14; k++) { const r = 20 + 130 * a; cx.fillStyle = k % 2 ? color : '#fff'; cx.fillRect(x + Math.cos(k * 0.45) * r, y + Math.sin(k * 0.45) * r + 60 * a * a, 6, 6); }
          sprite(cx, game, x + 200 * a, y - 160 * a, 1.1 - a * 0.6, a * 5); cx.globalAlpha = 1;
        }
      }
    }
    if (phase !== lastPhase) { lastPhase = phase; beep(dead ? 150 : 660); render(); }
    const c = mode === 'demo' && crowdNow(game, phase === 'betting' ? 0 : m, phase === 'betting' ? Math.max(0, Math.min(1, 1 - secs / 5)) : 1);
    if (c) { $('tp').textContent = phase === 'betting' ? `${c.players}` : `${c.remaining} / ${c.players}`; sums.staked = c.staked; sums.won = c.won; sums.key = c.round;
      $('tpl').textContent = phase === 'betting' ? 'joueurs inscrits (simulation)' : 'en jeu (simulation)';
      const fresh = c.paid.filter(p => !told.has(c.round + p.player));
      if (fresh.length && ts - lastToast > 700) {
        const p = fresh.reduce((a, b) => b.target > a.target ? b : a); fresh.forEach(q => told.add(c.round + q.player));
        lastToast = ts; toast(p.player, p.stake * p.target, p.target, true);
      }
    }
    climb();
    FX.live(game, phase === 'betting' ? 1 : m);
    boxes.forEach((box, i) => {
      const btn = box.querySelector('.cash'), b = state.my_bets.find(x => x.slot === i + 1);
      if (btn && b) btn.textContent = `Encaisser ${fmt(Math.floor(b.stake * m))} MGA`;
    });
  }
  requestAnimationFrame(frame);
}

async function act(i) {
  const b = state?.my_bets.find(x => x.slot === i + 1);
  const [stake, auto] = [...boxes[i].querySelectorAll('input[type=number]')].map(x => Number(x.value));
  busy = true; render();
  let ok = true;
  try {
    if (b) {
      await api(state.phase === 'betting' ? 'cancel' : 'cashout', { betId: b.id });
      if (state.phase === 'betting') boxes[i].querySelector('[type=checkbox]').checked = false;
    }
    else await api(game + '/bet', { stake, slot: i + 1, auto: auto || null });
    say('');
  } catch (e) { say(e.message); ok = false; }
  busy = false; await poll();
  return ok;
}
function intro(id) {
  const [name, icon, , anim, tag] = GAMES[id], el = $('intro');
  clearTimeout(introTimer);
  el.hidden = true; el.className = anim; void el.offsetWidth;
  $('name').textContent = name; const art = document.createElement('canvas'); art.width = art.height = 140; sprite(art.getContext('2d'), id, 70, 70, 2); $('icon').replaceChildren(art); $('tag').textContent = tag;
  el.hidden = false; introTimer = setTimeout(() => { el.hidden = true; }, 2800);
}
$('intro').onclick = () => { $('intro').hidden = true; };
function select(id) {
  game = id; state = null; lastPhase = ''; $('say').reset(); $('mult').textContent = '…'; $('title').textContent = GAMES[id][0];
  document.body.style.setProperty('--c', GAMES[id][2]);
  [...$('games').children].forEach(b => b.classList.toggle('on', b.dataset.id === id));
  boxes.forEach(box => { box.querySelector('.go').disabled = true; box.querySelector('[type=checkbox]').checked = false; });
  ['hist', 'feed', 'chat'].forEach(k => $(k).replaceChildren());
  $('hash').textContent = '—'; $('proof').replaceChildren(); checked = '';
  boxes.forEach(box => { box.querySelectorAll('input[type=number]')[1].value = ''; });
  FX.select(id); intro(id); poll(); extra();
}
for (const [id, [name, icon]] of Object.entries(GAMES)) {
  const b = document.createElement('button'); b.dataset.id = id; b.textContent = `${icon} ${name}`; b.onclick = () => select(id); $('games').append(b);
}
[0, 1].forEach(i => {
  const box = document.createElement('div'); box.className = 'bet';
  box.innerHTML = '<div class="amount"><div class="step"><button type="button" data-d="-100" aria-label="Diminuer">−</button><input type="number" value="1000" min="100" max="500000" aria-label="Mise (MGA)"><button type="button" data-d="100" aria-label="Augmenter">+</button></div><div class="quick"></div></div><button class="go" disabled>Miser</button><div class="auto"><label><input type="checkbox"> Mise auto</label><label>Retrait auto <input type="number" step="0.01" min="1.01" placeholder="2,00"></label></div>';
  const stake = box.querySelector('input'), put = v => { stake.value = Math.min(500000, Math.max(100, Math.round(v) || 100)); };
  // Comme sur les jeux crash : un premier appui choisit le montant, les suivants l’ajoutent.
  let last = 0;
  for (const v of [100, 1000, 10000, 100000]) {
    const q = document.createElement('button'); q.textContent = fmt(v); q.onclick = () => { put(last === v ? Number(stake.value) + v : v); last = v; }; box.querySelector('.quick').append(q);
  }
  box.querySelectorAll('[data-d]').forEach(q => { q.onclick = () => { last = 0; put(Number(stake.value) + Number(q.dataset.d)); }; });
  stake.onchange = () => { last = 0; put(Number(stake.value)); render(); };
  box.addEventListener('input', render); box.addEventListener('click', e => { if (e.target.closest('.quick, .step')) render(); });
  box.querySelector('.go').onclick = () => act(i);
  $('bets').append(box); boxes.push(box);
  // Une seule tentative par tour ; la mise auto s'arrête en cas d'erreur.
  const c = box.querySelector('[type=checkbox]'); let done = '';
  setInterval(async () => {
    const key = game + state?.round_no;
    if (!c.checked || busy || state?.phase !== 'betting' || done === key || state.my_bets.some(b => b.slot === i + 1)) return;
    done = key; if (!await act(i)) c.checked = false;
  }, 300);
});
$('sound').onclick = () => { sound = !sound; audio ||= new AudioContext(); $('sound').textContent = sound ? '🔊' : '🔇'; };
$('say').onsubmit = async e => {
  e.preventDefault(); const i = $('say').querySelector('input'), text = i.value.trim(); if (!text) return;
  try { await api(game + '/chat', { text }); i.value = ''; extra(); } catch (err) { say(err.message); }
};
// Démo / Réel. Changement refusé tant qu'une mise est en cours.
function setMode(next) {
  if (next === mode) return;
  if (busy || state?.my_bets.some(b => b.status === 'pending')) return say('Terminez ou annulez votre mise avant de changer de mode.');
  mode = next; document.body.dataset.mode = mode;
  [...$('mode').children].forEach(b => b.classList.toggle('on', b.dataset.m === mode));
  $('balance').textContent = '—';
  if (inLobby()) { state = null; showLobby(); } else select(game);
  say(mode === 'real' && !token ? 'Mode réel : ouvrez le jeu depuis votre compte MadBet.' : '');
  if (mode === 'real') askToken();
}
[...$('mode').children].forEach(b => b.onclick = () => setMode(b.dataset.m));
addEventListener('DOMContentLoaded', () => { showLobby(); frame(); askToken(); });
