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
  document.body.append(button('✈ MadBet MG', 'position:fixed;right:14px;bottom:90px;z-index:9999;padding:12px 16px;border:0;border-radius:24px;background:#7c4dff;color:#fff;font-weight:700', open));
})();
