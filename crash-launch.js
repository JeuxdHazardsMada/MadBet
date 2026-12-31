// Bouton MadBet MG : ouvre le jeu en plein écran.
(() => {
  const server = (window.MadBet_API_URL || location.origin + '/api').replace(/\/api\/?$/, '');
  const origin = new URL(server).origin;
  let box, frame;
  addEventListener('message', async e => {
    if (!frame || e.source !== frame.contentWindow || e.origin !== origin || e.data?.type !== 'crash-ready') return;
    const { data } = await sb.auth.getSession();
    if (data.session) frame.contentWindow.postMessage({ type: 'crash-token', token: data.session.access_token }, origin);
  });
  const button = (text, css, onClick) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = text; b.style.cssText = css; b.onclick = onClick; return b;
  };
  const close = () => { box.remove(); box = frame = null; };
  const open = () => {
    if (box) return;
    box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;background:#080a14';
    frame = document.createElement('iframe');
    frame.src = server + '/crash/';
    frame.style.cssText = 'flex:1;width:100%;border:0';
    box.append(button('✕ Fermer', 'align-self:flex-end;margin:6px;padding:8px 14px', close), frame);
    document.body.append(box);
  };
  // Remplace les anciens jeux (6 crash + 11 casino) par MadBet MG.
  // Le code et les données des anciens jeux sont conservés : retirer ce fichier les rétablit.
  const grids = ['crashGameGrid', 'crashExtraGrid', 'nativeGamesGrid', 'nativeTablesGrid', 'nativeInstantGrid', 'nativeSlotsGrid', 'nativeChanceGrid', 'nativeLiveGrid'];
  const style = document.createElement('style');
  style.textContent = '#crashGameGrid [data-crash-game],' + grids.slice(1).map(id => '#' + id + '>*:not(.mb-mg)').join(',') + '{display:none!important}';
  document.head.append(style);
  const card = id => {
    const host = document.getElementById(id);
    if (!host) return;
    const b = button('✈ MadBet MG · Crash, Grattage, Roulette, Dés', 'grid-column:1/-1;width:100%;padding:28px 16px;border:0;border-radius:18px;background:#7c4dff;color:#fff;font-size:18px;font-weight:800', open);
    b.className = 'mb-mg';
    host.prepend(b);
  };
  card('crashGameGrid'); card('nativeGamesGrid'); card('nativeTablesGrid');
  // Tout autre raccourci vers un ancien jeu ouvre aussi MadBet MG.
  const old = '[data-crash-game],[data-open-aviator],[data-menu-open-jetx],[data-menu-open-v30],' + grids.slice(1).map(id => '#' + id + ' button:not(.mb-mg)').join(',');
  addEventListener('click', e => {
    if (!e.target.closest?.(old)) return;
    e.preventDefault(); e.stopImmediatePropagation(); open();
  }, true);
})();
