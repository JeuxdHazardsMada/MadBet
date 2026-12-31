// Lobby, puis trois pages par jeu : Jeu, Historique, Chat.
(() => {
const add = (tag, id, html, before) => { const e = document.createElement(tag); e.id = id; e.innerHTML = html; before.before(e); return e; };
const lobby = add('main', 'lobby', '', $('games'));
document.querySelector('header').after(lobby);
const bar = add('div', 'views', '<button data-v="lobby">‹ Accueil</button><button data-v="game">Jeu</button><button data-v="history">Historique</button><button data-v="chat">Chat</button>', $('games'));
const hp = add('div', 'history', '<div id="stats"></div><div id="chart"></div><div id="trend"></div><div id="filters"></div><div id="tiles"></div><p id="detail">Touchez un tour pour voir sa graine et son empreinte.</p>', $('tool'));

const section = title => { const h = document.createElement('h3'); h.textContent = title; const g = document.createElement('div'); g.className = 'cards'; lobby.append(h, g); return g; };
function card(grid, name, sub, color, draw, open) {
  const b = document.createElement('button'); b.className = 'card'; b.style.setProperty('--c', color);
  const c = document.createElement('canvas'); c.width = c.height = 96; draw(c.getContext('2d'));
  const n = document.createElement('b'), s = document.createElement('small'); n.textContent = name; s.textContent = sub;
  b.append(c, n, s); b.onclick = open; grid.append(b);
}
const crash = section('Crash Games');
for (const [id, g] of Object.entries(GAMES)) card(crash, g[0], g[4], g[2], c => logo(c, id), () => chooseMode(g[0], () => { view('game'); select(id); }));
card(section('Instant Win'), 'Grattage', 'Trois symboles identiques', '#f2b63d', c => logo(c, 'Grattage'), () => chooseMode('Grattage', () => $('scratch').showModal()));
const table = section('Casino');
for (const [id, name, sub, color, mark] of [['roulette', 'Roulette', 'Européenne, un seul zéro', '#c0283f', '◉'], ['dice', 'Dés', 'Choisissez votre seuil', '#2f9e6b', '⚄']])
  card(table, name, sub, color, c => logo(c, name), () => chooseMode(name, () => openCasino(id, name)));
const search = document.createElement('input'); search.id = 'search'; search.type = 'search'; search.placeholder = 'Rechercher un jeu…'; search.setAttribute('aria-label', search.placeholder);
const none = document.createElement('p'); none.textContent = 'Aucun jeu trouvé.'; none.hidden = true;
lobby.prepend(search, none);
search.oninput = () => {
  const q = search.value.trim().toLowerCase(); let total = 0;
  lobby.querySelectorAll('.cards').forEach(g => {
    let n = 0; [...g.children].forEach(c => { c.hidden = !c.querySelector('b').textContent.toLowerCase().includes(q); if (!c.hidden) n++; });
    g.hidden = g.previousElementSibling.hidden = !n; total += n;
  });
  none.hidden = total > 0;
};

async function balance() {
  try { const s = await api('aviad/state'); $('balance').textContent = fmt(s.balance) + ' MGA'; }
  catch { $('balance').textContent = '—'; }
}
function view(v, force) {
  if (v === 'lobby') {
    if (busy) return;
    if (!force && state?.my_bets.some(b => b.status === 'pending')) return quit.showModal();
    clearTimeout(timer); clearTimeout(extraTimer); clearTimeout(introTimer); $('intro').hidden = true; state = null; say('');
    boxes.forEach(b => { b.querySelector('[type=checkbox]').checked = false; });
    $('title').textContent = 'MadBet MG'; document.body.style.setProperty('--c', '#f2b63d'); balance();
  }
  document.body.dataset.view = v;
  [...bar.children].forEach(b => b.classList.toggle('on', b.dataset.v === v));
  if (v === 'history') history();
  scrollTo(0, 0);
}
const quit = document.createElement('dialog'); quit.id = 'quit'; document.body.append(quit);
quit.innerHTML = '<h3>Quitter le jeu ?</h3><p>Votre mise reste en jeu. Seul le retrait automatique peut l’encaisser ; sinon elle est perdue à la chute.</p><button class="gold">Rester</button> <button>Quitter</button>';
const [stay, leave] = quit.querySelectorAll('button'); stay.onclick = () => quit.close(); leave.onclick = () => { quit.close(); view('lobby', true); };
let shown = '', filter = 0;
const el = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const tier = v => v >= 10 ? 'hi' : v >= 2 ? 'mid' : 'low';
const idle = 'Touchez un tour pour voir sa graine et son empreinte.';
function check(x, id) {
  const out = el('p', 'check', 'Vérification…');
  (async () => {
    if (!crypto.subtle || x.seed_hash?.length !== 128) { out.textContent = 'Ce tour ne peut pas être vérifié ici.'; return; }
    const same = hex(await crypto.subtle.digest('SHA-512', bytes(x.seed))) === x.seed_hash, p = await pointFrom(x.seed, id, x.round_no, x.rtp, x.cap), ok = p === Number(x.point);
    out.textContent = `Empreinte ${same ? 'conforme ✔' : 'non conforme ✘'} · résultat recalculé ${p.toFixed(2)}x ${ok ? '✔' : '✘'}`;
    out.classList.add(same && ok ? 'ok' : 'ko');
  })();
  return out;
}
function history() {
  const h = state?.history || [], key = game + mode + filter + (h[0]?.round_no ?? '');
  if (key === shown) return;
  shown = key;
  const pts = h.map(x => Number(x.point));
  $('stats').replaceChildren(...[
    ['Dernier', h.length ? pts[0].toFixed(2) + 'x' : '—'],
    ['Plus haut', h.length ? Math.max(...pts).toFixed(2) + 'x' : '—']
  ].map(([k, v]) => { const d = el('div', ''); d.append(el('b', '', v), el('span', '', k)); return d; }));
  $('chart').replaceChildren(...[...pts].reverse().map(p => { const i = el('i', tier(p)); i.style.height = Math.min(100, 8 + Math.log(p) * 40) + '%'; return i; }));
  $('filters').replaceChildren(...[[0, 'Tous'], [2, '2x et plus'], [10, '10x et plus']].map(([min, label]) => {
    const f = el('button', filter === min ? 'on' : '', label); f.onclick = () => { filter = min; history(); }; return f;
  }));
  const rows = h.filter(x => Number(x.point) >= filter).map(x => {
    const v = Number(x.point), r = el('button', 'round ' + tier(v));
    r.append(el('span', '', heure(x.starts_at)), el('b', '', v.toFixed(2) + 'x'), el('span', '', 'Tour n° ' + x.round_no));
    r.onclick = () => {
      $('detail').replaceChildren(...proofCard(x));
      $('detail').scrollIntoView({ block: 'nearest' });
    };
    return r;
  });
  $('tiles').replaceChildren(...(rows.length ? rows : [el('p', '', 'Aucun tour pour ce filtre.')]));
  $('detail').textContent = idle;
}
function proofCard(x) {
  const v = Number(x.point);
  return [el('b', '', `Tour n° ${x.round_no} · ${v.toFixed(2)}x`),
        el('span', 'pdate', x.starts_at ? new Date(x.starts_at).toLocaleString('fr-FR') : 'Heure non fournie'),
        el('span', '', 'Graine serveur'), el('code', '', x.seed ?? '—'), el('span', '', 'Empreinte SHA-512 publiée avant le départ'), el('code', '', x.seed_hash ?? '—'),
        el('span', '', `Calcul : HMAC-SHA-512(graine, « ${game}:${x.round_no} »)`), check(x, game)];
}
const sheet = document.createElement('dialog'); sheet.id = 'round'; document.body.append(sheet);
window.showRound = x => {
  const box = el('div', 'proofbox'), close = el('button', '', 'Fermer'); box.id = 'detail2';
  box.append(...proofCard(x)); close.onclick = () => sheet.close(); sheet.replaceChildren(box, close); sheet.showModal();
};
setInterval(() => { if (document.body.dataset.view === 'history') history(); }, 1000);
[...bar.children].forEach(b => b.onclick = () => view(b.dataset.v));
window.showLobby = () => view('lobby');
window.inLobby = () => document.body.dataset.view === 'lobby';
})();
