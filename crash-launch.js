// MadBet MG affiché directement dans la page Découvrir (remplace les anciens jeux).
(() => {
  const server = (window.MadBet_API_URL || location.origin + '/api').replace(/\/api\/?$/, '');
  const origin = new URL(server).origin;
  const host = document.getElementById('mbMg');
  const page = host?.closest('[data-view]');
  if (!page) return;
  let frame = null;

  addEventListener('message', async e => {
    if (!frame || e.source !== frame.contentWindow || e.origin !== origin || e.data?.type !== 'crash-ready') return;
    const { data } = await sb.auth.getSession();
    if (data.session) frame.contentWindow.postMessage({ type: 'crash-token', token: data.session.access_token }, origin);
  });

  // Plein écran à l’ouverture ; fermeture complète (tours, sons, minuteries) dès qu’on quitte la page.
  host.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;flex-direction:column;background:#080a14;padding:env(safe-area-inset-top,0px) 0 env(safe-area-inset-bottom,0px)';
  const unmount = () => { frame = null; host.replaceChildren(); };
  const mount = () => {
    if (page.hidden) return unmount();
    if (frame) return;
    const quit = document.createElement('button');
    quit.type = 'button'; quit.textContent = '✕ Quitter';
    quit.style.cssText = 'align-self:flex-end;margin:6px;padding:8px 14px;border:0;border-radius:10px;background:#1d2340;color:#fff;font-weight:700';
    quit.onclick = () => window.showView('menu');
    frame = document.createElement('iframe');
    frame.title = 'MadBet MG';
    frame.src = server + '/crash/';
    frame.allow = 'fullscreen; clipboard-write; autoplay';
    frame.style.cssText = 'flex:1;width:100%;border:0';
    host.replaceChildren(quit, frame);
  };
  new MutationObserver(mount).observe(page, { attributes: true, attributeFilter: ['hidden'] });
  mount();
  // Déconnexion : on retire le jeu pour ne pas garder la session précédente.
  if (typeof sb !== 'undefined') sb?.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') unmount() });

  // Tous les liens vers les anciens jeux mènent à Découvrir.
  const original = window.showView;
  const old = ['game', 'jetx', 'v29-game'];
  window.showView = view => original(old.includes(view) ? 'games' : view);
  const current = document.querySelector('[data-view]:not([hidden])')?.dataset.view;
  if (old.includes(current)) window.showView('games');
})();
