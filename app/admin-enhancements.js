/* MadBet — Admin complet (additif uniquement). Chargé après app.js. */
(() => {
  'use strict';
  if (window.__KLSBET_ADMIN_COMPLETE__) return;
  window.__KLSBET_ADMIN_COMPLETE__ = true;

  const $ = (s, r = document) => r.querySelector(s);
  const money = n => `${Number(n || 0).toLocaleString('fr-FR')} MGA`;
  const safe = v => String(v ?? '—');
  const isAdmin = () => typeof canOpenAdmin === 'function' && canOpenAdmin();
  const rpc = async (name, args = {}) => {
    if (typeof sb === 'undefined' || !sb?.rpc) throw new Error('Connexion Supabase indisponible.');
    const { data, error } = await sb.rpc(name, args);
    if (error) throw error;
    return data;
  };
  const node = (tag, cls, value) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (value !== undefined) n.textContent = String(value);
    return n;
  };
  const csvDownload = (rows, filename) => {
    const body = rows.map(row => row.map(v => `"${String(v ?? '').replaceAll('"', '""')}"`).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' }));
    const a = node('a'); a.href = url; a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  let ready = false;
  let financePage = 1, financeTotal = 0, financeRows = [], financeFilters = {};
  let usersPage = 1, usersTotal = 0, lastPendingCount = null, gameControlPage = 1, gameControlRows = [];
  let alertTimer = null, refreshTimer = null;

  function addStyles() {
    if ($('#klsbetAdminCompleteStyles')) return;
    const style = node('style'); style.id = 'klsbetAdminCompleteStyles';
    style.textContent = `
      .admin-release-status{display:grid;gap:5px;padding:13px;margin:12px 0;border:1px solid #28543d;border-radius:13px;background:#0b1b12;color:#dff8e8;font-size:12px}
      .admin-release-form{display:grid;gap:12px;margin:14px 0}
      .admin-release-form label{display:grid;gap:6px;color:#b8d0c0;font-size:12px;font-weight:800}
      .admin-release-form input,.admin-release-form textarea{width:100%;box-sizing:border-box;border:1px solid #315b49;border-radius:10px;background:#08130d;color:#f2fff5;padding:12px;font:inherit}
      .admin-release-form button{justify-self:start}
      .admin-release-history{display:grid;gap:8px;margin-top:12px}
      .admin-release-item{padding:11px;border:1px solid #234632;border-radius:11px;background:#0b170f;color:#d8eadf;font-size:12px}
      .admin-release-item small{display:block;color:#91ad9b;margin-top:5px}
      .madbet-update-notice{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:22px;background:rgba(2,7,5,.82);backdrop-filter:blur(13px);-webkit-backdrop-filter:blur(13px);font:14px/1.55 system-ui,sans-serif}
      .madbet-update-panel{position:relative;width:min(100%,440px);box-sizing:border-box;display:flex;flex-direction:column;align-items:center;text-align:center;padding:30px 24px 24px;border:1px solid rgba(78,220,151,.45);border-radius:26px;background:radial-gradient(ellipse at 50% 0%,rgba(23,133,83,.28),transparent 55%),linear-gradient(155deg,#14251d,#08120e 70%);color:#f3fff8;box-shadow:0 28px 90px #000b,0 0 0 1px rgba(255,255,255,.035) inset}
      .madbet-update-icon{display:grid;place-items:center;width:64px;height:64px;margin-bottom:16px;border:1px solid #42c98b;border-radius:20px;background:linear-gradient(145deg,#1b8656,#10442f);color:#eafff3;font-size:30px;box-shadow:0 10px 32px #0a8d5340}
      .madbet-update-eyebrow{color:#7ce0ad;font-size:10px;font-weight:900;letter-spacing:1.8px}
      .madbet-update-title{display:block;margin:12px 0 10px;font-size:23px;line-height:1.2;font-weight:900}
      .madbet-update-version{display:inline-flex;padding:6px 12px;border:1px solid #347c58;border-radius:999px;background:#102b1d;color:#9af0bd;font-size:11px;font-weight:900;letter-spacing:1px}
      .madbet-update-notes{margin:17px 0 22px;color:#b8cfc2;font-size:13px;max-width:340px}
      .madbet-update-actions{display:grid;grid-template-columns:1fr;gap:10px;width:100%}
      .madbet-update-actions button{width:100%;min-height:48px;margin:0;padding:12px 16px;border-radius:13px;font:800 13px system-ui;cursor:pointer}
      .madbet-update-accept{border:1px solid #56e6a0;background:linear-gradient(135deg,#20a96c,#087348);color:white;box-shadow:0 8px 22px #0a8d5340}
      .madbet-update-later{border:1px solid #385447;background:#14231c;color:#c4d5cb}
      @media(min-width:520px){.madbet-update-panel{padding:34px 32px 28px}.madbet-update-actions{grid-template-columns:1fr 1fr}}
      .admin-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;margin:15px 0 18px;position:sticky;top:4px;z-index:5;background:#0d1711;padding:7px;border:1px solid #294638;border-radius:14px}
      .admin-tabs button{min-width:0;border:1px solid #315b49;background:#14221b;color:#c5d9ce;border-radius:10px;padding:11px 3px;font-size:11px;font-weight:800}
      .admin-tabs button.is-active{background:#08764e;color:#fff;border-color:#22b77b}
      .admin-module[hidden],.admin-extra-panel[hidden]{display:none!important}
      .admin-pager{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:12px 0}
      .admin-pager small,.admin-page-number{font-size:11px;color:#b9cabe}
      .admin-pager button{border:1px solid #315b49;border-radius:9px;background:#17251d;color:#eaf5ee;padding:8px 11px;font-size:11px}
      .admin-pager button:disabled{opacity:.35}
      .admin-extra-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}
      .admin-extra-stats .admin-stat-card{padding:12px;min-width:0}
      .admin-extra-stats .admin-stat-card strong{font-size:16px;overflow-wrap:anywhere}
      .admin-search.admin-finance-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
      .admin-finance-filters input,.admin-finance-filters select{width:100%;min-width:0;background:#090e0c;color:#fff;border:1px solid #354b40;border-radius:9px;padding:10px;font-size:12px}
      .admin-extra-note{color:#b7c7bd;font-size:12px;line-height:1.6}
      .admin-game-grid{display:grid;grid-template-columns:1fr;gap:10px}
      .admin-game-stat{padding:14px;border:1px solid #315b49;border-radius:12px;background:#111a15}
      .admin-game-stat h3{margin:0 0 9px;color:#78e1ae}
      .admin-game-stat-line,.admin-user-detail-line{display:flex;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid #2a3c32;font-size:12px}
      .admin-game-stat-line span,.admin-user-detail-line span{color:#a9bdb1}
      .admin-game-control{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px;border:1px solid #315b49;border-radius:12px;background:#111a15;margin:8px 0}.admin-game-control b{display:block;color:#eef8f1}.admin-game-control small{display:block;color:#a9bdb1;margin-top:3px}.admin-game-toggle{border:1px solid #3c745b;border-radius:999px;padding:9px 13px;background:#173b2a;color:#b9f3d1;font-weight:800}.admin-game-toggle.is-off{background:#422020;border-color:#8d4545;color:#ffd0d0}.admin-alert-card{padding:13px;border:1px solid #8a6c31;border-radius:11px;background:#292316;color:#ffe2a0;font-size:13px;margin:8px 0}
      .admin-user-dialog{border:1px solid #315b49;border-radius:16px;background:#101a14;color:#fff;width:min(94vw,560px);max-height:88vh;overflow:auto}
      .admin-user-dialog::backdrop{background:#000b}.admin-user-dialog-card{display:grid;gap:9px}
      .admin-user-dialog-card h2{margin:0}.admin-user-dialog-card p{margin:0;color:#a9bdb1;overflow-wrap:anywhere}
      .admin-user-detail-line b{max-width:60%;overflow-wrap:anywhere;text-align:right}
      .admin-detail-list{border-top:1px solid #2a3c32;margin-top:6px;padding-top:8px}
      .admin-detail-list h3{font-size:13px;color:#78e1ae}
      .admin-chart{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));align-items:end;gap:7px;height:125px;padding:12px 8px 4px;border:1px solid #294638;border-radius:12px;background:#101a14}
      .admin-chart-col{height:100%;display:flex;flex-direction:column;justify-content:end;align-items:center;gap:5px;min-width:0}
      .admin-chart-bar{width:70%;min-height:3px;border-radius:5px 5px 2px 2px;background:linear-gradient(180deg,#36d89a,#08764e)}
      .admin-chart-col small{font-size:9px;color:#a9bdb1;white-space:nowrap}
      .admin-chart-title{font-size:12px;color:#b7c7bd;margin:12px 0 6px}
      @media(min-width:650px){.admin-extra-stats{grid-template-columns:repeat(3,minmax(0,1fr))}.admin-game-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.admin-finance-filters{grid-template-columns:repeat(3,minmax(0,1fr))}}
      @media(max-width:380px){.admin-tabs{gap:3px;padding:5px}.admin-tabs button{font-size:9px;padding:10px 1px}.admin-finance-filters{grid-template-columns:1fr}}

      .admin-user-dialog{width:min(760px,calc(100vw - 22px));max-width:none;max-height:min(92dvh,900px);padding:0;border:1px solid #286247;border-radius:23px;background:#09150f;color:#f4fff7;box-shadow:0 24px 90px #000c}
      .admin-user-dialog::backdrop{background:#020806d9;backdrop-filter:blur(5px)}
      .admin-user-dialog-card{padding:clamp(14px,3vw,22px);max-height:92dvh;overflow:auto;overscroll-behavior:contain}
      .admin-user-detail-header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:4px 0 17px;border-bottom:1px solid #244533}
      .admin-user-detail-identity{display:flex;align-items:center;gap:13px;min-width:0}
      .admin-user-avatar{display:grid;place-items:center;flex:0 0 54px;width:54px;height:54px;border:1px solid #2cbd70;border-radius:17px;background:linear-gradient(145deg,#164a2c,#0a2014);color:#8dffae;font-size:30px}
      .admin-user-detail-identity h2{margin:0;font-size:clamp(18px,4vw,24px);overflow-wrap:anywhere}
      .admin-user-detail-identity p{margin:5px 0 8px;color:#a9c1b1;font-size:13px;overflow-wrap:anywhere}
      .admin-user-status{display:inline-block;padding:5px 9px;border:1px solid #27794a;border-radius:99px;background:#0b2a19;color:#8affad;font-size:10px;font-weight:900}
      .admin-user-status.is-suspended{border-color:#a64b40;background:#321713;color:#ffb0a5}
      .admin-user-close{width:36px;height:36px;flex:0 0 36px;border:1px solid #315640;border-radius:12px;background:#11271a;color:#d8f6e2;font-size:23px}
      .admin-user-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:15px 0}
      .admin-user-stat{min-width:0;padding:12px;border:1px solid #214c35;border-radius:14px;background:linear-gradient(145deg,#10271a,#0b1710)}
      .admin-user-stat small{display:block;margin-bottom:6px;color:#a9c1b1;font-size:10px}
      .admin-user-stat strong{display:block;color:#8bffad;font-size:clamp(13px,3.4vw,17px);overflow-wrap:anywhere}
      .admin-user-section{margin-top:14px;padding:14px;border:1px solid #244b36;border-radius:16px;background:#0d1b13}
      .admin-user-section h3{margin:0 0 12px;color:#80e9ad;font-size:14px}
      .admin-user-detail-grid{display:grid;grid-template-columns:1fr}
      .admin-user-detail-line{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.2fr);align-items:start;gap:12px;padding:11px 0;border-bottom:1px solid #20382a;font-size:12px;line-height:1.5}
      .admin-user-detail-line:last-child{border-bottom:0}
      .admin-user-detail-line span{color:#a8bdb0}
      .admin-user-detail-line b{text-align:right;color:#f3fff6;overflow-wrap:anywhere;word-break:break-word}
      .admin-user-section-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .admin-user-section-heading h3{margin:0}
      .admin-user-section-count{padding:4px 8px;border:1px solid #2a5a40;border-radius:99px;color:#a4d9b6;font-size:10px;white-space:nowrap}
      .admin-user-records{display:grid;gap:7px;margin-top:12px}
      .admin-user-record{display:flex;align-items:center;gap:10px;min-width:0;padding:10px;border:1px solid #203c2b;border-radius:12px;background:#0a160f}
      .admin-record-icon{display:grid;place-items:center;flex:0 0 32px;width:32px;height:32px;border-radius:10px;background:#123923;color:#8effae;font-size:17px;font-weight:900}
      .admin-record-icon.is-withdrawal{background:#352116;color:#ffc18a}
      .admin-record-icon.is-bet{background:#182b3a;color:#9bdcff}
      .admin-record-main,.admin-record-side{display:flex;flex-direction:column;gap:4px;min-width:0}
      .admin-record-main{flex:1}
      .admin-record-main b,.admin-record-side b{font-size:12px;overflow-wrap:anywhere}
      .admin-record-main small,.admin-record-side small{color:#9db4a5;font-size:10px;line-height:1.4}
      .admin-record-side{text-align:right;max-width:48%}
      .admin-record-status{color:#9df5b6}
      .admin-user-empty{margin:12px 0 2px;color:#aabdb0;font-size:12px}
      .admin-user-actions{display:grid;gap:9px;margin-top:16px}
      .admin-user-actions .admin-action{width:100%;min-height:46px;border-radius:12px;font-size:12px;font-weight:850}
      .admin-user-actions .admin-user-close-action{border:1px solid #286247;background:#10291b;color:#a5f2bd}
      @media(min-width:560px){.admin-user-stats{grid-template-columns:repeat(4,minmax(0,1fr))}.admin-user-detail-grid{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:18px}.admin-user-detail-line:nth-last-child(-n+2){border-bottom:0}}
      @media(max-width:390px){.admin-user-dialog{width:calc(100vw - 12px)}.admin-user-dialog-card{padding:12px}.admin-user-detail-line{grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);font-size:11px}.admin-user-section{padding:11px}}
    `;
    document.head.append(style);
  }

  function panel(title, id, eyebrow) {
    const section = node('section', 'admin-module admin-extra-panel'); section.id = id;
    const head = node('div', 'admin-module-head');
    const copy = node('div'); copy.append(node('p', 'eyebrow', eyebrow), node('h2', '', title));
    head.append(copy); section.append(head); return section;
  }

  function pager(host, page, total, size, change) {
    const pages = Math.max(1, Math.ceil(total / size));
    const nav = node('div', 'admin-pager');
    nav.append(node('small', '', `${total ? (page - 1) * size + 1 : 0}–${Math.min(page * size, total)} sur ${total}`));
    const prev = node('button', '', '← Précédent'); prev.type = 'button'; prev.disabled = page <= 1;
    prev.addEventListener('click', () => change(page - 1));
    const next = node('button', '', 'Suivant →'); next.type = 'button'; next.disabled = page >= pages;
    next.addEventListener('click', () => change(page + 1));
    nav.append(prev, node('span', 'admin-page-number', `${page} / ${pages}`), next); host.append(nav);
  }

  function clientPagination(box, pageSize = 5) {
    if (!box || box.dataset.klsbetPager === '1') return;
    let page = 1, busy = false;
    const apply = () => {
      const entries = [...box.children].filter(x => !x.classList.contains('admin-pager'));
      const pages = Math.max(1, Math.ceil(entries.length / pageSize)); page = Math.min(page, pages);
      entries.forEach((entry, i) => { entry.hidden = i < (page - 1) * pageSize || i >= page * pageSize; });
      box.querySelector('.admin-pager')?.remove();
      pager(box, page, entries.length, pageSize, p => { page = p; apply(); });
    };
    const observer = new MutationObserver(records => {
      if (busy || !records.some(r => [...r.addedNodes, ...r.removedNodes].some(n => n.nodeType === 1 && !n.classList?.contains('admin-pager')))) return;
      busy = true; requestAnimationFrame(() => { apply(); busy = false; });
    });
    observer.observe(box, { childList: true }); box.dataset.klsbetPager = '1'; apply();
  }

  const getInstalledVersion = () => String(
    document.querySelector('meta[name="klsbet-version"]')?.content || window.MADBET_VERSION || '3.2.44'
  ).trim();
  let dismissedReleaseVersion = '';
  async function loadReleaseAdmin() {
    const status = $('#adminReleaseCurrent'), history = $('#adminReleaseHistory');
    if (!status || !history || !isAdmin()) return;
    status.textContent = 'Chargement de la version publiée…'; history.textContent = '';
    try { const data = await rpc('madbet_get_latest_release'); const latest = Array.isArray(data) ? data[0] : data;
      status.textContent = latest?.version ? `Version publiée : ${latest.version} · ${latest.published_at ? new Date(latest.published_at).toLocaleString('fr-FR') : 'date inconnue'}` : 'Aucune version distante publiée pour le moment.';
      if (latest?.version) { const item=node('article','admin-release-item'); item.append(node('strong','',`MadBet ${latest.version}`),node('p','',latest.notes || 'Aucune note de version.'),node('small','',latest.published_at ? new Date(latest.published_at).toLocaleString('fr-FR') : '')); history.append(item); }
    } catch (error) { status.textContent = `Version indisponible : ${error.message}`; }
  }
  function compareVersions(a, b) {
    const aa=String(a||'0').split('.').map(Number), bb=String(b||'0').split('.').map(Number);
    for(let i=0;i<3;i++){const x=aa[i]||0,y=bb[i]||0;if(x!==y)return x-y;}
    return 0;
  }
  function showRemoteRelease(release) {
    const version=String(release?.version||'').trim();
    if(!/^\\d+\\.\\d+\\.\\d+$/.test(version)) return;
    if(compareVersions(version,getInstalledVersion())<=0) return;
    let dismissed='';
    try{dismissed=localStorage.getItem('madbet-release-dismissed-version')||'';}catch(_){}
    if(dismissed===version) return;
    if(dismissedReleaseVersion===version || $('#madbetRemoteUpdateNotice')) return;

    const notice=node('aside','madbet-update-notice'); notice.id='madbetRemoteUpdateNotice';
    notice.setAttribute('role','dialog'); notice.setAttribute('aria-modal','true');
    notice.setAttribute('aria-labelledby','madbetUpdateTitle');
    const panel=node('div','madbet-update-panel');
    const icon=node('div','madbet-update-icon','✦');
    const eyebrow=node('span','madbet-update-eyebrow','MADBET · MISE À JOUR OFFICIELLE');
    const title=node('strong','madbet-update-title','Une nouvelle expérience vous attend');
    title.id='madbetUpdateTitle';
    const versionTag=node('span','madbet-update-version',`VERSION ${version}`);
    const note=node('p','madbet-update-notes',release.notes || 'Une nouvelle version de MadBet est disponible avec des améliorations.');
    const actions=node('div','madbet-update-actions');
    const accept=node('button','madbet-update-accept','Utiliser la nouvelle version');
    accept.type='button';
    accept.addEventListener('click',()=>{
      notice.remove();
      window.location.reload();
    });
    const later=node('button','madbet-update-later','Refuser pour le moment');
    later.type='button';
    later.addEventListener('click',()=>{
      dismissedReleaseVersion=version;
      try{localStorage.setItem('madbet-release-dismissed-version',version);}catch(_){}
      notice.remove();
    });
    actions.append(accept,later);
    panel.append(icon,eyebrow,title,versionTag,note,actions);
    notice.append(panel); document.body.append(notice);
    accept.focus({preventScroll:true});
  }
  async function checkRemoteRelease() { if (typeof sb==='undefined'||!sb?.rpc) return; try { const data=await rpc('madbet_get_latest_release'); showRemoteRelease(Array.isArray(data)?data[0]:data); } catch (_) {} }
  function startReleaseRealtime() {
    if (window.__MADBET_RELEASE_REALTIME_STARTED__||typeof sb==='undefined'||!sb?.channel) return;
    window.__MADBET_RELEASE_REALTIME_STARTED__=true; checkRemoteRelease();
    sb.channel('madbet-app-release-live').on('postgres_changes',{event:'INSERT',schema:'public',table:'madbet_app_releases'},payload=>showRemoteRelease(payload.new)).subscribe();
    sb.auth?.onAuthStateChange?.((event)=>{if(event==='SIGNED_IN'){dismissedReleaseVersion='';checkRemoteRelease();}});
    window.setInterval(checkRemoteRelease,60000);
  }

  function setup() {
    const root = $('[data-view="admin"]');
    if (!root || root.dataset.klsbetAdminReady === '1') return;
    root.dataset.klsbetAdminReady = '1';
    const heading = $('.admin-heading', root); if (!heading) return;

    const tabs = node('nav', 'admin-tabs'); tabs.setAttribute('aria-label', 'Navigation administrateur');
    [['dashboard','Dashboard'],['users','Utilisateurs'],['finance','Finance'],['games','Statistiques'],['controls','Contrôle jeux'],['security','Sécurité'],['release','Versions']].forEach(([key,label], i) => {
      const b = node('button', i === 0 ? 'is-active' : '', label); b.type = 'button'; b.dataset.adminTab = key;
      b.addEventListener('click', () => selectTab(key)); tabs.append(b);
    });
    heading.after(tabs);

    const finance = panel('Historique des transactions', 'adminFinancePanel', 'FINANCE · RAPPORTS');
    const form = node('form', 'admin-search admin-finance-filters'); form.id = 'adminFinanceFilters';
    const search = node('input'); search.type = 'search'; search.placeholder = 'Référence, nom, e-mail ou numéro'; search.id = 'adminFinanceSearch';
    const status = node('select'); status.id = 'adminFinanceStatus';
    [['','Tous les statuts'],['pending','En attente'],['approved','Validées'],['rejected','Refusées']].forEach(([v,t]) => { const o = node('option','',t); o.value = v; status.append(o); });
    const kind = node('select'); kind.id = 'adminFinanceKind';
    [['','Dépôts et retraits'],['deposit','Dépôts'],['withdrawal','Retraits']].forEach(([v,t]) => { const o = node('option','',t); o.value = v; kind.append(o); });
    const method = node('select'); method.id = 'adminFinanceMethod';
    [['','Tous opérateurs'],['mvola','MVola'],['orange','Orange Money']].forEach(([v,t]) => { const o = node('option','',t); o.value = v; method.append(o); });
    const from = node('input'); from.type = 'date'; from.id = 'adminFinanceFrom'; from.setAttribute('aria-label','Date de début');
    const to = node('input'); to.type = 'date'; to.id = 'adminFinanceTo'; to.setAttribute('aria-label','Date de fin');
    const submit = node('button','admin-action','Filtrer'); submit.type = 'submit';
    form.append(search,status,kind,method,from,to,submit); finance.append(form);
    const summary = node('div','admin-extra-stats'); summary.id = 'adminFinanceSummary'; finance.append(summary);
    const exportFinanceBtn = node('button','admin-action','Exporter les transactions CSV'); exportFinanceBtn.type = 'button'; exportFinanceBtn.addEventListener('click', exportFinance); finance.append(exportFinanceBtn);
    const rows = node('div','admin-cash-requests'); rows.id = 'adminFinanceRows'; finance.append(rows);
    form.addEventListener('submit', e => {
      e.preventDefault(); financeFilters = { search: search.value.trim() || null, status: status.value || null, kind: kind.value || null, method: method.value || null, from: from.value || null, to: to.value || null };
      financePage = 1; loadFinance();
    });

    const games = panel('Statistiques des jeux', 'adminGamesPanel', 'JEUX · DONNÉES ENREGISTRÉES');
    games.append(node('p','admin-extra-note','Consultation uniquement : les statistiques proviennent des paris réellement enregistrés. Aucun moteur de jeu, résultat, solde ou paramètre de mise n’est modifié.'));
    const gameStats = node('div','admin-game-grid'); gameStats.id = 'adminGameStats'; games.append(gameStats);

    const controls = panel('Activation et maintenance des jeux', 'adminGameControlsPanel', 'JEUX · CONTRÔLE SERVEUR');
    controls.append(node('p','admin-extra-note','Désactiver un jeu bloque les nouvelles mises prises en charge côté serveur. Les moteurs de tours partagés continuent de fonctionner; la réactivation permet de rejoindre le tour en cours. Les jeux indiqués « catalogue seulement » nécessitent encore leur propre moteur avant de devenir jouables.'));
    const controlRows = node('div',''); controlRows.id = 'adminGameControlsRows'; controls.append(controlRows);
    const controlPager = node('div',''); controlPager.id = 'adminGameControlsPager'; controls.append(controlPager);

    const security = panel('Centre de sécurité', 'adminSecurityPanel', 'SÉCURITÉ · SURVEILLANCE');
    const alerts = node('div','admin-alerts'); alerts.id = 'adminAlerts'; security.append(node('h3','','Notifications et alertes'), alerts);
    security.append(node('p','admin-extra-note','Le journal d’administration existant est conservé ci-dessous. Les alertes signalent les nouvelles demandes de dépôt et de retrait en attente.'));
    const exportAudit = node('button','admin-action','Exporter le journal visible (CSV)'); exportAudit.type = 'button'; exportAudit.addEventListener('click', () => exportVisible('#adminAudit','klsbet-journal-admin.csv')); security.append(exportAudit);

    const release = panel('Mise à jour de l’application', 'adminReleasePanel', 'VERSION · PUBLICATION EN DIRECT');
    release.append(node('p','admin-extra-note','Publiez la version actuellement déployée sur Cloudflare et informez les utilisateurs connectés. Cette fonction publie les informations de version et ne téléverse pas elle-même les fichiers du site.'));
    const releaseStatus = node('div','admin-release-status'); releaseStatus.id = 'adminReleaseCurrent'; release.append(releaseStatus);
    const releaseForm = node('form','admin-release-form'); releaseForm.id = 'adminReleaseForm';
    const releaseVersionLabel = node('label','','Nouvelle version');
    const releaseVersion = node('input'); releaseVersion.id = 'adminReleaseVersion'; releaseVersion.type = 'text'; releaseVersion.placeholder = '3.1.9'; releaseVersion.required = true; releaseVersion.maxLength = 24; releaseVersion.pattern = '[0-9]+\\.[0-9]+\\.[0-9]+';
    releaseVersionLabel.append(releaseVersion);
    const releaseNotesLabel = node('label','','Détails de la mise à jour');
    const releaseNotes = node('textarea'); releaseNotes.id = 'adminReleaseNotes'; releaseNotes.rows = 4; releaseNotes.maxLength = 1200; releaseNotes.placeholder = 'Améliorations, corrections et nouveautés…';
    releaseNotesLabel.append(releaseNotes);
    const releasePublish = node('button','admin-action','Publier la version'); releasePublish.type = 'submit';
    releaseForm.append(releaseVersionLabel,releaseNotesLabel,releasePublish); release.append(releaseForm);
    const releaseHistory = node('div','admin-release-history'); releaseHistory.id = 'adminReleaseHistory'; release.append(releaseHistory);
    releaseForm.addEventListener('submit', async e => {
      e.preventDefault(); if (!isAdmin()) return;
      const version = releaseVersion.value.trim();
      if (!/^\d+\.\d+\.\d+$/.test(version)) { showNotice('Format de version invalide. Exemple : 3.1.9','error'); return; }
      if (!await window.madbetDialog({title:'Publier une mise à jour',message:`Publier MadBet ${version} et avertir les utilisateurs connectés ? Assurez-vous que cette version est déjà déployée sur Cloudflare.`,confirmLabel:'Publier',cancelLabel:'Annuler'})) return;
      releasePublish.disabled = true; releasePublish.textContent = 'Publication…';
      try { const data = await rpc('madbet_admin_publish_release',{p_version:version,p_notes:releaseNotes.value.trim()});
        if (!data?.success) throw new Error(data?.message || 'Publication non confirmée.');
        releaseVersion.value = ''; releaseNotes.value = ''; await loadReleaseAdmin(); showNotice(`Version ${version} publiée. Les utilisateurs seront informés en direct.`,'success');
      } catch (error) { showNotice(`Publication impossible : ${error.message}`,'error'); }
      finally { releasePublish.disabled = false; releasePublish.textContent = 'Publier la version'; }
    });

    const back = $('#adminBack', root); [finance,games,controls,security,release].forEach(s => root.insertBefore(s, back || null));
    const userModule = $('#adminUsersModule',root);
    if (userModule) {
      const exportUsers = node('button','admin-action','Exporter les utilisateurs CSV'); exportUsers.type = 'button'; exportUsers.addEventListener('click', exportUsersCsv);
      userModule.querySelector('.admin-module-head')?.append(exportUsers);
      const pagerHost = node('div'); pagerHost.id = 'adminUsersServerPager'; userModule.append(pagerHost);
      const formSearch = $('#adminSearchForm',root);
      if (formSearch) formSearch.addEventListener('submit', e => { e.preventDefault(); e.stopImmediatePropagation(); usersPage = 1; loadUsersPage(); }, true);
      const usersBox = $('#adminUsers',root);
      if (usersBox) usersBox.addEventListener('click', async e => { const b = e.target.closest('[data-admin-detail]'); if (b) await showUserDetail(b.dataset.adminDetail); });
    }
    [$('#adminStats',root),userModule,$('#adminCashModule',root),$('#adminAuditModule',root)].forEach(x => { if (x) x.dataset.adminExisting = '1'; });

    selectTab('dashboard');
    clientPagination($('#adminCashRequests',root),5); clientPagination($('#adminAudit',root),5);
    loadFinanceSummary(); loadFinance(); loadGames(); loadGameControls(); checkAlerts();
    if (!refreshTimer) refreshTimer = setInterval(() => {
      if (!isAdmin() || root.hidden || !root.isConnected || document.hidden) return;
      loadFinanceSummary(); loadFinance(); checkAlerts();
    }, 45000);
    if (!alertTimer) alertTimer = setInterval(() => { if (isAdmin() && !document.hidden) checkAlerts(); }, 30000);
  }

  function selectTab(key) {
    const root = $('[data-view="admin"]'); if (!root) return;
    root.querySelectorAll('[data-admin-tab]').forEach(b => b.classList.toggle('is-active', b.dataset.adminTab === key));
    const groups = {
      dashboard: ['#adminFeedback','#adminStats','#adminPlatformNote'],
      users: ['#adminUsersModule'],
      finance: ['#adminCashModule','#adminFinancePanel'],
      games: ['#adminGamesPanel','#adminGamesModule'],
      controls: ['#adminGameControlsPanel'],
      security: ['#adminSecurityPanel','#adminAuditModule'],
      release: ['#adminReleasePanel']
    };
    ['#adminFeedback','#adminStats','#adminPlatformNote','#adminUsersModule','#adminCashModule','#adminAuditModule','#adminFinancePanel','#adminGamesPanel','#adminGamesModule','#adminGameControlsPanel','#adminSecurityPanel','#adminReleasePanel'].forEach(sel => {
      const item = $(sel,root); if (item) item.hidden = !(groups[key] || []).includes(sel);
    });
    const note = $('.admin-platform-note',root); if (note) note.hidden = key !== 'dashboard';
    if (key === 'users') loadUsersPage();
    if (key === 'finance') { loadFinance(); loadFinanceSummary(); }
    if (key === 'games') loadGames();
    if (key === 'controls') loadGameControls();
    if (key === 'security') checkAlerts();
    if (key === 'release') loadReleaseAdmin();
  }

  function decorateUserCards(users) {
    const box = $('#adminUsers'); if (!box) return;
    [...box.querySelectorAll('.admin-user-card')].forEach((card, i) => {
      const user = users[i]; if (!user) return;
      card.dataset.userId = user.user_id;
      if (!card.querySelector('[data-admin-detail]')) {
        const b = node('button','admin-action','Voir la fiche détaillée'); b.type = 'button'; b.dataset.adminDetail = user.user_id; card.append(b);
      }
    });
  }

  async function loadUsersPage() {
    if (!isAdmin()) return;
    const box = $('#adminUsers'); if (!box) return;
    box.replaceChildren(node('p','empty','Chargement des comptes…'));
    try {
      const d = await rpc('klsbet_admin_users_page', { p_page: usersPage, p_page_size: 5, p_search: ($('#adminSearch')?.value || '').trim() || null });
      usersTotal = Number(d.totalCount || 0);
      if (typeof window.renderAdminUsers === 'function') window.renderAdminUsers(d.users || []);
      decorateUserCards(d.users || []);
      const host = $('#adminUsersServerPager'); if (host) { host.replaceChildren(); pager(host,usersPage,usersTotal,5,p => { usersPage = p; loadUsersPage(); }); }
    } catch (e) {
      box.replaceChildren(node('p','empty',`Pagination utilisateurs indisponible : ${e.message}. Vérifiez la migration SQL Admin.`));
    }
  }

  function dateArg(value, end = false) {
    if (!value) return null;
    const d = new Date(`${value}T00:00:00`); if (end) d.setDate(d.getDate() + 1);
    return d.toISOString();
  }
  function financeArgs(page, size) {
    return { p_page: page, p_page_size: size, p_search: financeFilters.search || null, p_status: financeFilters.status || null,
      p_kind: financeFilters.kind || null, p_method: financeFilters.method || null, p_from: dateArg(financeFilters.from), p_to: dateArg(financeFilters.to,true) };
  }
  async function loadFinanceSummary() {
    if (!isAdmin()) return;
    const box = $('#adminFinanceSummary'); if (!box) return;
    try {
      const d = await rpc('klsbet_admin_finance_summary'); box.replaceChildren();
      [['Dépôts validés',money(d.depositTotal)],['Retraits validés',money(d.withdrawalTotal)],['En attente',d.pendingCount],['Validées',d.approvedCount],['Refusées',d.rejectedCount],['Transactions aujourd’hui',d.todayCount],['Volume validé aujourd’hui',money(d.todayAmount)],['Volume validé cette semaine',money(d.weekApprovedAmount)],['Volume validé ce mois',money(d.monthApprovedAmount)]].forEach(([label,value]) => {
        const card = node('article','admin-stat-card'); card.append(node('small','',label),node('strong','',value)); box.append(card);
      });
      const chartTitle = node('p','admin-chart-title','Activité des 7 derniers jours · transactions'); box.append(chartTitle);
      const chart = node('div','admin-chart'); chart.setAttribute('role','img'); chart.setAttribute('aria-label','Nombre de transactions par jour sur les sept derniers jours');
      const trend = Array.isArray(d.dailyTrend) ? d.dailyTrend : []; const max = Math.max(1,...trend.map(x => Number(x.count || 0)));
      trend.forEach(x => { const col = node('div','admin-chart-col'); const bar = node('div','admin-chart-bar'); bar.style.height = `${Math.max(3,Number(x.count || 0)/max*88)}px`; bar.title = `${x.count} transaction(s)`; col.append(bar,node('small','',x.label)); chart.append(col); });
      if (!trend.length) chart.append(node('small','','Aucune donnée')); box.append(chart);
    } catch (e) { box.replaceChildren(node('p','empty',`Rapport financier indisponible : ${e.message}`)); }
  }

  async function loadFinance() {
    if (!isAdmin()) return;
    const box = $('#adminFinanceRows'); if (!box) return;
    box.replaceChildren(node('p','empty','Chargement des transactions…'));
    try {
      const d = await rpc('klsbet_admin_finance_report',financeArgs(financePage,5)); financeTotal = Number(d.total || 0); financeRows = d.items || []; box.replaceChildren();
      if (!financeRows.length) box.append(node('p','empty','Aucune transaction trouvée.'));
      financeRows.forEach(tx => {
        const row = node('article','admin-cash-card');
        row.append(node('strong','',`${tx.kind === 'deposit' ? 'DÉPÔT' : 'RETRAIT'} · ${tx.method === 'mvola' ? 'MVola' : 'Orange Money'} · ${money(tx.amount)}`));
        row.append(node('small','',`${tx.full_name || 'Utilisateur'} · ${tx.email || '—'}`));
        row.append(node('small','',`Réf. ${tx.reference} · ${new Date(tx.created_at).toLocaleString('fr-FR')}`));
        row.append(node('small','',`Statut : ${tx.status === 'approved' ? 'Validée' : tx.status === 'rejected' ? 'Refusée' : 'En attente'} · ${tx.phone || '—'}`));
        if (tx.admin_note) row.append(node('small','',`Note Admin : ${tx.admin_note}`)); box.append(row);
      });
      pager(box,financePage,financeTotal,5,p => { financePage = p; loadFinance(); });
    } catch (e) { box.replaceChildren(node('p','empty',`Historique indisponible : ${e.message}. Exécutez la migration SQL Admin.`)); }
  }

  async function exportFinance() {
    if (!isAdmin()) return;
    try {
      const all = []; let page = 1, total = 0;
      do { const d = await rpc('klsbet_admin_finance_report',financeArgs(page,50)); total = Number(d.total || 0); all.push(...(d.items || [])); page++; } while (all.length < total && page <= 200);
      csvDownload([['Référence','Type','Opérateur','Montant MGA','Statut','Nom','Email','Téléphone','Créée le','Décidée le','Note Admin'],...all.map(t => [t.reference,t.kind,t.method,t.amount,t.status,t.full_name,t.email,t.phone,t.created_at,t.decided_at,t.admin_note])],'klsbet-transactions.csv');
    } catch (e) { showNotice(`Export impossible : ${e.message}`,'error'); }
  }

  async function exportUsersCsv() {
    if (!isAdmin()) return;
    try {
      const all = []; let page = 1, total = 0;
      do { const d = await rpc('klsbet_admin_users_page',{p_page:page,p_page_size:50,p_search:($('#adminSearch')?.value || '').trim() || null}); total = Number(d.totalCount || 0); all.push(...(d.users || [])); page++; } while (all.length < total && page <= 200);
      csvDownload([['ID','Nom','Email','Rôle','Statut','Solde démo MGA','Inscription'],...all.map(u => [u.user_id,u.full_name,u.email,u.role,u.is_suspended?'Suspendu':'Actif',u.balance,u.created_at])],'klsbet-utilisateurs.csv');
    } catch (e) { showNotice(`Export impossible : ${e.message}`,'error'); }
  }

  async function loadGameControls() {
    if (!isAdmin()) return;
    const box = $('#adminGameControlsRows'); if (!box) return;
    box.replaceChildren(node('p','empty','Chargement des contrôles…'));
    try {
      gameControlRows = await rpc('madbet_admin_game_controls') || [];
      renderGameControls();
    } catch (e) { box.replaceChildren(node('p','empty',`Contrôle des jeux indisponible : ${e.message}. Exécutez la migration 2.5.0.`)); }
  }

  function renderGameControls() {
    const box = $('#adminGameControlsRows'), host = $('#adminGameControlsPager'); if (!box || !host) return;
    box.replaceChildren(); host.replaceChildren();
    const pages = Math.max(1,Math.ceil(gameControlRows.length/5)); gameControlPage=Math.min(gameControlPage,pages);
    gameControlRows.slice((gameControlPage-1)*5,gameControlPage*5).forEach(row => {
      const card=node('article','admin-game-control');
      const copy=node('div'); copy.append(node('b','',row.game_label),node('small','',`${row.engine_ready?'Moteur intégré':'Catalogue seulement · moteur à intégrer'} · ${row.server_guarded?'Contrôle serveur actif':'Contrôle serveur à compléter'} · ${row.is_active?'Disponible':'Maintenance / désactivé'}`));
      const toggle=node('button',`admin-game-toggle${row.is_active?'':' is-off'}`,row.is_active?'ACTIF':'DÉSACTIVÉ');
      toggle.type='button'; toggle.addEventListener('click',async()=>{
        toggle.disabled=true;
        try { await rpc('madbet_admin_set_game_active',{p_game:row.game_key,p_active:!row.is_active}); row.is_active=!row.is_active; renderGameControls(); }
        catch(e){toggle.disabled=false; if(typeof window.showNotice==='function')window.showNotice(e.message||'Modification impossible.','error');}
      });
      card.append(copy,toggle); box.append(card);
    });
    pager(host,gameControlPage,gameControlRows.length,5,p=>{gameControlPage=p;renderGameControls();});
  }

  async function loadGames() {
    if (!isAdmin()) return;
    const box = $('#adminGameStats'); if (!box) return;
    box.replaceChildren(node('p','empty','Chargement des statistiques…'));
    try {
      const d = await rpc('klsbet_admin_game_report'); box.replaceChildren();
      [['Aviator GM',d.aviator],['JetX',d.jetx],['Paris démo historiques',d.demo]].forEach(([title,x]) => {
        const card = node('article','admin-game-stat'); card.append(node('h3','',title));
        [['Paris enregistrés',x?.bets],['Mises cumulées',money(x?.stake)],['Gains versés',money(x?.payout)],['Paris gagnants',x?.wins],['Paris perdants',x?.losses]].forEach(([label,value]) => {
          const line = node('div','admin-game-stat-line'); line.append(node('span','',label),node('b','',safe(value ?? 0))); card.append(line);
        }); box.append(card);
      });
    } catch (e) { box.replaceChildren(node('p','empty',`Statistiques indisponibles : ${e.message}.`)); }
  }

  async function checkAlerts() {
    if (!isAdmin()) return;
    const box = $('#adminAlerts'); if (!box) return;
    try {
      const data = await rpc('klsbet_admin_cash_requests'); const count = Array.isArray(data) ? data.length : 0;
      box.replaceChildren(node('article',count ? 'admin-alert-card' : 'admin-extra-note',count ? `${count} demande(s) de dépôt/retrait en attente de vérification.` : 'Aucune demande de caisse en attente.'));
      if (lastPendingCount !== null && count > lastPendingCount && typeof window.showNotice === 'function') window.showNotice(`${count-lastPendingCount} nouvelle(s) demande(s) de caisse à vérifier.`,'info');
      lastPendingCount = count;
    } catch (e) { box.replaceChildren(node('p','empty',`Alertes indisponibles : ${e.message}`)); }
  }

  async function showUserDetail(id) {
    if (!isAdmin() || !id) return;
    try {
      const d = await rpc('klsbet_admin_user_detail',{p_user_id:id});
      if (!d || String(d.user_id) !== String(id)) throw new Error('Les informations du compte demandé ne correspondent pas.');
      const dialog = node('dialog','admin-user-dialog');
      const card = node('div','admin-user-dialog-card');
      const header = node('header','admin-user-detail-header');
      const identity = node('div','admin-user-detail-identity');
      identity.append(node('span','admin-user-avatar','♙'));
      const who = node('div',''); who.append(node('h2','',d.full_name || d.email || 'Utilisateur'),node('p','',d.email || 'Adresse e-mail indisponible'));
      const status = node('span',`admin-user-status ${d.is_suspended ? 'is-suspended' : 'is-active'}`,d.is_suspended ? '● Compte suspendu' : '● Compte actif');
      who.append(status); identity.append(who); header.append(identity);
      const closeTop = node('button','admin-user-close','×'); closeTop.type='button'; closeTop.setAttribute('aria-label','Fermer la fiche'); closeTop.addEventListener('click',()=>dialog.close()); header.append(closeTop);
      card.append(header);

      const stats = node('section','admin-user-stats');
      [['Solde portefeuille',money(d.cash_balance)],['Solde démo',money(d.demo_balance)],['Transactions',Number(d.cash_transactions||0).toLocaleString('fr-FR')],['Rôle',safe(d.role)]].forEach(([label,value])=>{
        const item=node('article','admin-user-stat'); item.append(node('small','',label),node('strong','',value)); stats.append(item);
      });
      card.append(stats);

      const info = node('section','admin-user-section');
      info.append(node('h3','','Informations du compte'));
      const details = node('div','admin-user-detail-grid');
      const detailRows=[
        ['Identifiant du compte',d.user_id],
        ['Rôle',d.role],
        ['Statut',d.is_suspended?'Suspendu':'Actif'],
        ['Inscription',d.created_at?new Date(d.created_at).toLocaleString('fr-FR'):'—'],
        ['Dernière connexion',d.last_sign_in_at?new Date(d.last_sign_in_at).toLocaleString('fr-FR'):'Inconnue'],
        ['Nombre de transactions',d.cash_transactions],
        ['Dépôts validés',money(d.cash_deposits)],
        ['Retraits validés',money(d.cash_withdrawals)]
      ];
      detailRows.forEach(([label,value])=>{const line=node('div','admin-user-detail-line');line.append(node('span','',label),node('b','',safe(value)));details.append(line);});
      info.append(details); card.append(info);

      const txs = node('section','admin-user-section admin-detail-list');
      txs.append(node('div','admin-user-section-heading'));
      txs.querySelector('.admin-user-section-heading').append(node('h3','','5 dernières transactions'),node('span','admin-user-section-count',`${(d.recent_transactions||[]).length} / 5`));
      const txRows=d.recent_transactions||[];
      if(txRows.length){const list=node('div','admin-user-records');txRows.forEach(tx=>{
        const row=node('article','admin-user-record');
        const kind=node('span',`admin-record-icon ${tx.kind==='deposit'?'is-deposit':'is-withdrawal'}`,tx.kind==='deposit'?'↓':'↑');
        const main=node('div','admin-record-main');main.append(node('b','',tx.kind==='deposit'?'Dépôt':'Retrait'),node('small','',tx.created_at?new Date(tx.created_at).toLocaleString('fr-FR'):'Date inconnue'));
        const side=node('div','admin-record-side');side.append(node('b','',money(tx.amount)),node('small',`admin-record-status status-${String(tx.status||'').toLowerCase()}`,safe(tx.status)));
        row.append(kind,main,side);list.append(row);
      });txs.append(list);}else txs.append(node('p','admin-user-empty','Aucune transaction enregistrée pour ce compte.'));
      card.append(txs);

      const bets=node('section','admin-user-section admin-detail-list');
      const betsHead=node('div','admin-user-section-heading');betsHead.append(node('h3','','5 derniers paris JetX / Aviator GM'),node('span','admin-user-section-count',`${(d.recent_bets||[]).length} / 5`));bets.append(betsHead);
      const betRows=d.recent_bets||[];
      if(betRows.length){const list=node('div','admin-user-records');betRows.forEach(bet=>{
        const row=node('article','admin-user-record');const main=node('div','admin-record-main');main.append(node('b','',safe(bet.game)),node('small','',bet.created_at?new Date(bet.created_at).toLocaleString('fr-FR'):'Date inconnue'));
        const side=node('div','admin-record-side');side.append(node('b','',`Mise ${money(bet.stake)}`),node('small','',`Gain ${money(bet.payout)} · ${safe(bet.status)}`));row.append(node('span','admin-record-icon is-bet','◆'),main,side);list.append(row);
      });bets.append(list);}else bets.append(node('p','admin-user-empty','Aucun pari récent disponible pour ce compte.'));
      card.append(bets);

      const actions=node('footer','admin-user-actions');
      const deleteButton = node('button','admin-action action-suspend','Supprimer définitivement le compte'); deleteButton.type = 'button';
      deleteButton.addEventListener('click', async () => {
        const identity = d.email || d.full_name || d.user_id;
        if (!await window.madbetDialog({title:'Suppression définitive du compte',message:`ATTENTION : supprimer définitivement le compte ${identity} ? L’utilisateur sera déconnecté et son adresse e-mail sera bloquée pour toute nouvelle inscription. Cette action est irréversible.`,confirmLabel:'Supprimer définitivement',cancelLabel:'Annuler',tone:'danger'})) return;
        deleteButton.disabled = true; deleteButton.textContent = 'Suppression en cours…';
        try {
          const { data, error } = await sb.rpc('madbet_admin_delete_account', { p_user_id: id });
          if (error) throw error;
          if (!data?.success || !data?.email_blocked) throw new Error(data?.message || 'La suppression n’a pas été confirmée.');
          dialog.close(); showNotice('Compte supprimé définitivement. Adresse e-mail bloquée.', 'success'); usersPage = 1; await loadUsersPage();
        } catch (error) {
          deleteButton.disabled = false; deleteButton.textContent = 'Supprimer définitivement le compte';
          showNotice(`Suppression impossible : ${error.message}`,'error');
        }
      });
      const close = node('button','admin-action admin-user-close-action','Fermer'); close.type = 'button'; close.addEventListener('click',()=>dialog.close());
      actions.append(deleteButton,close); card.append(actions);
      dialog.append(card); document.body.append(dialog); dialog.addEventListener('close',()=>dialog.remove()); dialog.showModal();
    } catch (e) { showNotice(`Fiche utilisateur indisponible : ${e.message}`,'error'); }
  }

  function exportVisible(selector, filename) {
    const box = $(selector); if (!box) return;
    const rows = [['Événement','Détails'],...[...box.children].filter(n => !n.hidden && !n.classList.contains('admin-pager')).map(n => [n.querySelector('strong')?.textContent || n.textContent,n.innerText])];
    csvDownload(rows,filename);
  }

  function boot() {
    if (ready) return;
    const root = $('[data-view="admin"]'); if (!root) return;
    addStyles(); setup(); startReleaseRealtime(); ready = true;
    // Réapplique la pagination serveur après chaque actualisation de l'aperçu d'origine.
    if (typeof window.loadAdminOverview === 'function' && !window.__KLSBET_ADMIN_OVERVIEW_WRAPPED__) {
      const original = window.loadAdminOverview;
      window.loadAdminOverview = async (...args) => {
        const result = await original(...args);
        if (isAdmin()) { setup(); loadUsersPage(); loadFinanceSummary(); loadFinance(); loadGames(); checkAlerts(); }
        return result;
      };
      window.__KLSBET_ADMIN_OVERVIEW_WRAPPED__ = true;
    }
    if (typeof window.renderAdminUsers === 'function' && !window.__KLSBET_ADMIN_RENDER_WRAPPED__) {
      const originalRender = window.renderAdminUsers;
      window.renderAdminUsers = users => { originalRender(users); decorateUserCards(users || []); };
      window.__KLSBET_ADMIN_RENDER_WRAPPED__ = true;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',boot,{once:true}); else boot();
  setTimeout(boot,0); setTimeout(boot,200);
})();
