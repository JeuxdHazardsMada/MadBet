const $ = (selector) => document.querySelector(selector);
const API = window.MadBet_API_URL || window.KLSBET_API_URL || `${location.origin}/api`;
// Global network monitor: distinguishes device offline from API/network instability.
(function installKlsbetNetworkStatus(){
 if(document.getElementById('klsbet-network-status')) return;
 const style=document.createElement('style');style.id='klsbet-network-style';style.textContent=`#klsbet-network-status{position:fixed;z-index:100000;top:calc(env(safe-area-inset-top,0px) + 8px);left:50%;transform:translate(-50%,-14px);width:max-content;max-width:calc(100vw - 24px);padding:9px 15px;border-radius:999px;background:#8b2635;color:#fff;font:800 12px/1.25 system-ui,sans-serif;letter-spacing:.02em;box-shadow:0 8px 28px #0008;opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;text-align:center}#klsbet-network-status.visible{opacity:1;transform:translate(-50%,0)}#klsbet-network-status[data-state="unstable"]{background:#9a6515}#klsbet-network-status[data-state="stable"]{background:#176b48}`;document.head.appendChild(style);
 const badge=document.createElement('div');badge.id='klsbet-network-status';badge.setAttribute('role','status');badge.setAttribute('aria-live','polite');document.body.appendChild(badge);
 let last='stable',hideTimer=null,checking=false;
 function show(state,message,autoHide=false){badge.dataset.state=state;badge.textContent=message;badge.classList.add('visible');if(hideTimer)clearTimeout(hideTimer);if(autoHide)hideTimer=setTimeout(()=>badge.classList.remove('visible'),3200);}
 async function check(){if(checking)return;checking=true;try{if(!navigator.onLine){last='offline';show('offline','Connexion perdue');return;}const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),5000);const response=await fetch(`${API}/health?check=${Date.now()}`,{method:'GET',cache:'no-store',signal:controller.signal,headers:{'Accept':'application/json'}});clearTimeout(timer);if(!response.ok)throw new Error(`HTTP ${response.status}`);const data=await response.json();if(data.status!=='ok')throw new Error('API indisponible');if(last!=='stable'){last='stable';show('stable','Connexion rétablie',true);}else if(badge.classList.contains('visible')&&badge.dataset.state!=='stable'){show('stable','Connexion stable',true);}}catch(error){if(!navigator.onLine){last='offline';show('offline','Connexion perdue');}else{last='unstable';show('unstable','Connexion instable');}}finally{checking=false;}}
 window.addEventListener('offline',()=>{last='offline';show('offline','Connexion perdue');});
 window.addEventListener('online',()=>{last='unstable';show('unstable','Connexion en cours de rétablissement…');check();});
 if(!navigator.onLine){last='offline';show('offline','Connexion perdue');}else{check();}
 setInterval(check,15000);
})();
const sb = window.supabase?.createClient ? window.supabase.createClient((window.KLSBET_SUPABASE_URL || window.MadBet_SUPABASE_URL), (window.KLSBET_SUPABASE_KEY || window.MadBet_SUPABASE_KEY), {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'klsbet-auth-session'}}) : null;
let token = localStorage.getItem('klsbet_token') || null;
let refreshToken = localStorage.getItem('klsbet_refresh_token') || null;
let cachedUser = null;
try { cachedUser = JSON.parse(localStorage.getItem('klsbet_user') || 'null'); } catch {}
let currentUser = null;
let adminAccessVerified = false;
let livePoll = null;
let presenceClient = null;
let presenceChannel = null;
let accountRealtimeChannel = null;
let authMode = 'login';
let accountDb = null;
let demoBalance = 0;
let cashBalance = 0;
function canOpenAdmin() {
  return Boolean(adminAccessVerified && currentUser && !currentUser.isSuspended &&
    currentUser.role === 'admin' &&
    String(currentUser.email || '').trim().toLowerCase() === 'madbet.mg@gmail.com');
}

const fmtTime = value => value ? new Date(value).toLocaleTimeString('fr-FR', {hour12:false}) : '--:--:--';
function showNotice(message, kind='info') {
  const box = $('#notice');
  if (!box) return;
  box.replaceChildren();
  const icon = document.createElement('span');
  icon.className = 'notice-icon';
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = kind === 'success' ? '✓' : kind === 'error' ? '!' : kind === 'warning' ? '⚠' : '✦';
  const text = document.createElement('span');
  text.className = 'notice-message';
  text.textContent = String(message ?? '');
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'notice-close';
  close.setAttribute('aria-label', 'Fermer la notification');
  close.textContent = '×';
  const dismiss = () => {
    window.clearTimeout(showNotice.timer);
    box.classList.add('notice-leaving');
    window.setTimeout(() => { box.hidden = true; box.classList.remove('notice-leaving'); }, 180);
  };
  close.addEventListener('click', dismiss);
  box.append(icon, text, close);
  box.dataset.kind = kind;
  box.setAttribute('role', kind === 'error' ? 'alert' : 'status');
  box.setAttribute('aria-live', kind === 'error' ? 'assertive' : 'polite');
  box.hidden = false;
  box.classList.remove('notice-leaving');
  window.clearTimeout(showNotice.timer);
  showNotice.timer = window.setTimeout(dismiss, 3800);
  if (!box.dataset.swipeReady) {
    let startX = 0, startY = 0;
    box.addEventListener('pointerdown', event => { startX = event.clientX; startY = event.clientY; }, {passive:true});
    box.addEventListener('pointerup', event => {
      const dx = event.clientX - startX, dy = event.clientY - startY;
      if (Math.abs(dx) > 45 || dy < -45) dismiss();
    }, {passive:true});
    box.dataset.swipeReady = 'true';
  }
}
async function rawRequest(path, options={}) {
  const response = await fetch(`${API}${path}`, {
    ...options,
    headers: {'Content-Type':'application/json', ...(token ? {Authorization:`Bearer ${token}`} : {}), ...(options.headers || {})}
  });
  const data = await response.json().catch(() => ({}));
  return {response,data};
}
async function renewSession() {
  if (!sb) return null;
  try {
    const {data,error}=await sb.auth.refreshSession();
    if (error || !data.session) return false;
    token=data.session.access_token; refreshToken=data.session.refresh_token;
    localStorage.setItem('klsbet_token',token); localStorage.setItem('klsbet_refresh_token',refreshToken);
    return true;
  } catch { return null; }
}
async function api(path, options={}) {
  let result;
  try { result = await rawRequest(path, options); }
  catch (cause) { const endpoint = `${API}${path}`; const detail = cause?.name === 'AbortError' ? 'Délai de réponse dépassé' : (cause?.message || 'Échec réseau ou DNS'); throw new Error(`Impossible de joindre l’API MadBet. Cause : ${detail}. URL : ${endpoint}. Votre session et vos données locales sont conservées.`); }
  if (result.response.status === 401 && path !== '/auth/refresh' && refreshToken) {
    const renewed = await renewSession();
    if (renewed === true) {
      try { result = await rawRequest(path, options); }
      catch { throw new Error('Serveur temporairement inaccessible. Votre session reste enregistrée.'); }
    }
  }
  if (!result.response.ok) { const detail = result.data.error || result.data.message || result.response.statusText || 'Réponse serveur invalide'; throw new Error(`L’API MadBet a répondu HTTP ${result.response.status}. Cause : ${detail}. URL : ${API}${path}`); }
  return result.data;
}
async function showView(view) {
  if (view !== 'profile') document.body.classList.remove('profile-subpage-open','cash-subpage-open');
  if (view === 'admin' && !canOpenAdmin()) {
    view = 'profile';
  }
  const previousView = document.querySelector('[data-view]:not([hidden])')?.dataset.view || null;
  const activeGameViews = new Set(['game','jetx','v29-game','minos']);
  if (previousView && previousView !== view && activeGameViews.has(previousView) && typeof sb !== 'undefined' && sb?.rpc) {
    // Wait for the server to settle the active bet before hiding the game.
    const gameKey = previousView === 'game' ? 'aviator'
      : previousView === 'jetx' ? 'jetx'
      : previousView === 'minos' ? 'minos'
      : document.querySelector('[data-view="v29-game"]')?.dataset.game;
    if (gameKey && ['aviator','jetx','skyme','oriz','protex','splix','minos'].includes(gameKey)) {
      try {
        const { error } = await sb.rpc('madbet_abandon_active_bets', { p_game: gameKey });
        if (error) throw error;
      } catch (error) {
        console.warn('Abandon de mise non confirmé :', error?.message || error);
        showNotice('Impossible de confirmer la perte de la mise auprès du serveur. Vérifiez la connexion puis réessayez de quitter.', 'error');
        return false;
      }
    }
  }
  if (previousView && previousView !== view && typeof KLSBET_AUDIO !== 'undefined') KLSBET_AUDIO.stop();
  if (view !== 'splash' && view !== 'auth' && view !== 'category') localStorage.setItem('klsbet_last_view', view);
  const routeForView = view === 'menu' ? '/jeux' : view === 'games' ? '/decouvrir' : view === 'category' ? (window.MADBET_ROUTE_OVERRIDE || '/sports') : view === 'info' ? (window.MADBET_ROUTE_OVERRIDE || '/faq') : view === 'profile' ? '/compte' : view === 'game' ? '/jeux/aviad-mg' : view === 'jetx' ? '/jeux/jetav-mg' : null;
  if (routeForView && window.location.pathname !== routeForView) history.pushState({ madbetView:view, route:routeForView }, '', routeForView);
  window.MADBET_ROUTE_OVERRIDE = null;
  document.querySelectorAll('[data-view]').forEach(section => { const active = section.dataset.view === view; section.hidden = !active; section.setAttribute('aria-hidden', String(!active)); });
  if (view === 'menu') loadActiveMadBetAd();
  if (view === 'profile') { document.querySelectorAll('[data-view=\"profile\"] .profile-card').forEach(card => { if (card.id !== 'profilePanel' && card.id !== 'profileAdminCard') card.hidden = false; }); const adminCard = $('#profileAdminCard'); if (adminCard) { adminCard.hidden = !canOpenAdmin(); adminCard.setAttribute('aria-hidden', String(!canOpenAdmin())); } returnToProfileHome(); }
  // Close overlays belonging to the previous game whenever navigation changes.
  if (view !== 'game') { ['aviatorProofModal','aviatorHistoryModal'].forEach(id => { const modal = document.getElementById(id); if (modal) modal.hidden = true; }); document.body.classList.remove('aviator-proof-open','aviator-history-open'); }
  if (view !== 'jetx') { const modal = document.getElementById('jetxHistoryModal'); if (modal) modal.hidden = true; document.body.classList.remove('jetx-modal-open'); }
  document.body.classList.toggle('casino-view', view === 'games');
  if ($('#appHeader')) $('#appHeader').hidden = view === 'auth' || view === 'admin';
  document.body.classList.toggle('admin-view', view === 'admin');
  if ($('#globalBack')) $('#globalBack').hidden = !['games','category','crash-more'].includes(view);
  const footer = document.querySelector('.app-footer');
  if (footer) footer.hidden = false;
  if ($('#bottomNav')) $('#bottomNav').hidden = view === 'auth';
  document.querySelectorAll('[data-bottom]').forEach(button => button.classList.toggle('active', button.dataset.bottom === view || (view === 'category' && button.dataset.bottom === 'menu') || ((view === 'game' && button.textContent.includes('AviaD MG')) || (view === 'jetx' && button.textContent.includes('JetAv MG')))));
  if (view === 'game') startLive();
  if (view === 'jetx') startJetX();
  window.scrollTo({top:0, behavior:'smooth'});
}
async function openGuardedGame(view, gameKey) {
  try {
    if (typeof sb !== 'undefined' && sb?.rpc) {
      const { data, error } = await sb.rpc('madbet_game_is_enabled', { p_game: gameKey });
      if (error) throw error;
      if (data?.active === false) { showGameMaintenance(gameKey==='aviator'?'AviaD MG':gameKey==='jetx'?'JetAv MG':gameKey, data.message || 'Jeu en cours de mise à jour. Merci de revenir bientôt.'); return; }
    }
    showView(view);
  } catch (error) {
    showNotice(error?.message || 'Impossible de vérifier la disponibilité du jeu.', 'error');
  }
}

function numericAccountId(value) {
  const source=String(value||'klsbet-user'); let hash=2166136261;
  for(let i=0;i<source.length;i++){hash^=source.charCodeAt(i);hash=Math.imul(hash,16777619);}
  return String(Math.abs(hash>>>0)).padStart(10,'0').slice(0,10);
}
function setUserUI() {
  if (currentUser) localStorage.setItem('klsbet_user', JSON.stringify(currentUser));
  const name = currentUser?.fullName || 'Joueur';
  // Certains anciens éléments de profil ne figurent pas dans la version HTML
  // actuelle. Leur absence ne doit jamais interrompre une connexion valide.
  const profileName = $('#profileName');
  const profileEmail = $('#profileEmail');
  const profileAvatar = $('#profileAvatar');
  if (profileName) profileName.textContent = name;
  if (profileEmail) profileEmail.textContent = currentUser?.email || '—';
  const profileNumericId = $('#profileNumericId');
  if (profileNumericId) profileNumericId.replaceChildren(document.createTextNode(numericAccountId(currentUser?.id)));
  if (profileAvatar) profileAvatar.textContent = name.trim().charAt(0).toUpperCase() || '♙';
  const summaryName=$('#profileSummaryName'), summaryId=$('#profileSummaryId'), summaryAvatar=$('#profileSummaryAvatar');
  if(summaryName)summaryName.textContent=name;
  if(summaryId)summaryId.textContent=numericAccountId(currentUser?.id);
  if(summaryAvatar)summaryAvatar.textContent=name.trim().charAt(0).toUpperCase()||'♙';
  const adminCard = $('#profileAdminCard');
  if (adminCard) { adminCard.hidden = !canOpenAdmin(); adminCard.setAttribute('aria-hidden', String(!canOpenAdmin())); }
  document.querySelectorAll('[data-profile-admin], [data-view-link="admin"], [data-nav="admin"]').forEach(el => {
    el.hidden = !canOpenAdmin();
    el.setAttribute('aria-hidden', String(!canOpenAdmin()));
  });
}
async function startPresence() {
  if (!currentUser?.id || !window.supabase?.createClient) return;
  try {
    if (presenceChannel) await presenceClient.removeChannel(presenceChannel);
    presenceClient = window.supabase.createClient((window.KLSBET_SUPABASE_URL || window.MadBet_SUPABASE_URL), (window.KLSBET_SUPABASE_KEY || window.MadBet_SUPABASE_KEY), {auth:{persistSession:false,autoRefreshToken:false}});
    if (token) presenceClient.realtime.setAuth(token);
    presenceChannel = presenceClient.channel('klsbet-online-presence', {config:{presence:{key:currentUser.id}}});
    presenceChannel.on('presence', {event:'sync'}, () => { const count=Object.keys(presenceChannel.presenceState()).length; if($('#onlineCount')) $('#onlineCount').textContent=String(count); if($('#jetxOnline')) $('#jetxOnline').textContent=count.toLocaleString('fr-FR'); });
    await presenceChannel.subscribe(async status => { if (status === 'SUBSCRIBED') await presenceChannel.track({user_id:currentUser.id, online_at:new Date().toISOString()}); });
  } catch (error) { console.warn('Presence indisponible', error); }
}
async function stopPresence() {
  if (accountRealtimeChannel && sb) { try { await sb.removeChannel(accountRealtimeChannel); } catch {} }
  accountRealtimeChannel = null;
  if (presenceChannel && presenceClient) { try { await presenceClient.removeChannel(presenceChannel); } catch {} }
  presenceChannel = null; presenceClient = null;
}

// Synchronisation temps réel des données de compte dont les tables sont
// explicitement utilisées par cette version de l'application.
async function startAccountRealtime() {
  if (!currentUser?.id || !sb) return;
  try {
    if (accountRealtimeChannel) await sb.removeChannel(accountRealtimeChannel);
    accountRealtimeChannel = sb.channel(`klsbet-account-${currentUser.id}`)
      .on('postgres_changes', {event:'*', schema:'public', table:'profiles', filter:`user_id=eq.${currentUser.id}`}, async payload => {
        const row = payload.new || {};
        if (row.is_suspended === true) {
          showNotice('Ce compte est temporairement suspendu. Contactez le service client.', 'error');
          await logout();
          return;
        }
        if (typeof row.full_name === 'string' && currentUser) {
          currentUser.fullName = row.full_name;
          setUserUI();
        }
      })
      .on('postgres_changes', {event:'*', schema:'public', table:'cash_wallets', filter:`user_id=eq.${currentUser.id}`}, async () => {
        try { await loadCashWalletOnly(); } catch (error) { console.warn('Actualisation solde temps réel impossible:', error); }
        try { await loadDemoWallet(); } catch {}
      })
      .on('postgres_changes', {event:'*', schema:'public', table:'demo_wallets', filter:`user_id=eq.${currentUser.id}`}, async () => {
        try { await loadDemoWallet(); } catch {}
      })
      .on('postgres_changes', {event:'*', schema:'public', table:'cash_transactions', filter:`user_id=eq.${currentUser.id}`}, async () => {
        if ($('#cashTransactionHistory') && !$('#cashTransactionHistory').closest('[hidden]')) {
          try { await loadCashTransactionHistory(); } catch (error) { console.warn('Actualisation transactions impossible:', error); }
        }
      });
    await accountRealtimeChannel.subscribe(status => {
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') console.warn('Canal Realtime compte:', status);
    });
  } catch (error) {
    console.warn('Realtime compte indisponible:', error);
  }
}
async function refreshAccount() {
  if (!sb) throw new Error('Le client Supabase ne se charge pas. Vérifiez la connexion Internet et le script Supabase.');
  try {
    const {data:{session},error:sessionError}=await sb.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session) { token=null; refreshToken=null; currentUser=null; adminAccessVerified=false; $('#profileAdminCard')?.setAttribute('hidden',''); return false; }
    token=session.access_token; refreshToken=session.refresh_token;
    localStorage.setItem('klsbet_token',token); localStorage.setItem('klsbet_refresh_token',refreshToken);
    const {data:{user},error:userError}=await sb.auth.getUser();
    if (userError || !user) throw userError || new Error('Session utilisateur invalide.');
    let profile=null, access=null;
    try {
      const {data,error}=await sb.rpc('klsbet_my_admin_access');
      if (!error) access=Array.isArray(data)?data[0]:data;
    } catch {}
    try {
      const {data,error}=await sb.from('profiles').select('full_name,role,is_suspended,phone').eq('user_id',user.id).maybeSingle();
      if (!error) profile=data;
    } catch {}
    const isSuspended=Boolean(access?.is_suspended ?? profile?.is_suspended);
    if (isSuspended) { await sb.auth.signOut(); token=null; refreshToken=null; localStorage.removeItem('klsbet_token'); localStorage.removeItem('klsbet_refresh_token'); localStorage.removeItem('klsbet_user'); throw new Error('Ce compte est temporairement suspendu. Contactez le service client.'); }
    const normalizedEmail=String(user.email||'').trim().toLowerCase();
    // Le profil personnel Supabase est la source de vérité du rôle MadBet.
    // Le RPC historique peut renvoyer un rôle provenant d'un ancien schéma
    // MadBet : il ne doit jamais écraser le rôle réellement stocké dans profiles.
    const roleFromDatabase=String(profile?.role || '').trim().toLowerCase();
    const isDesignatedAdmin = normalizedEmail === 'madbet.mg@gmail.com';
    const hasAdminRole = Boolean(profile) && roleFromDatabase === 'admin';
    const role = (hasAdminRole && isDesignatedAdmin) ? 'admin' : 'user';
    adminAccessVerified = !isSuspended && hasAdminRole && isDesignatedAdmin;
    currentUser={id:user.id,email:user.email,fullName:profile?.full_name || user.user_metadata?.full_name || user.email?.split('@')[0] || 'Joueur',phone:profile?.phone || user.user_metadata?.phone || '',phoneLocked:Boolean(String(profile?.phone||'').trim()),role,isSuspended};
    setUserUI();
    await loadDemoWallet();
    startPresence();
    startAccountRealtime();
    return true;
  } catch (error) {
    // A network/database outage must not erase a valid Supabase session.
    console.warn('Session/profil indisponible:',error.message);
    adminAccessVerified = false;
    const {data:{session}}=await sb.auth.getSession().catch(()=>({data:{session:null}}));
    if (session) {
      token=session.access_token; refreshToken=session.refresh_token;
      if (!currentUser) { try { const {data:{user}}=await sb.auth.getUser(); currentUser=user?{id:user.id,email:user.email,fullName:user.user_metadata?.full_name||user.email?.split('@')[0]||'Joueur',phone:user.user_metadata?.phone||'',role:'user',isSuspended:false}:null; } catch {} }
      if (currentUser) { setUserUI(); return null; }
    }
    return false;
  }
}
async function getAccountDb() {
  if (!sb || !currentUser?.id) return null;
  return sb;
}
async function loadDemoWallet() {
  try {
    const db = await getAccountDb();
    if (!db) return;
    const [demoResult, cashResult] = await Promise.all([
      db.from('demo_wallets').select('balance').eq('user_id', currentUser.id).maybeSingle(),
      db.from('cash_wallets').select('balance').eq('user_id', currentUser.id).maybeSingle()
    ]);
    if (demoResult.error) throw demoResult.error;
    if (cashResult.error) throw cashResult.error;
    demoBalance = Number(demoResult.data?.balance || 0);
    cashBalance = Number(cashResult.data?.balance || 0);
    if ($('#profileBalance')) { $('#profileBalance').textContent = `${cashBalance.toLocaleString('fr-FR')} MGA`; if (document.body.classList.contains('profile-balance-hidden')) $('#profileBalance').textContent = '•••••• MGA'; }
  } catch (error) {
    console.warn('Portefeuille MadBet indisponible :', error.message);
    $('#profileBalance').textContent = 'Indisponible';
  }
}
let mesParisRows = [];
let mesParisPage = 1;
let mesParisCategory = 'all';
let mesParisOutcome = 'all';
let mesParisDays = '30';
const MES_PARIS_PAGE_SIZE = 5;
function renderMesParisPage() {
  const panel = $('#profilePanel'); if (!panel) return;
  const money=v=>`${Number(v||0).toLocaleString('fr-FR')} MGA`;
  const label=status=>({
    cashed_out:'Gagné',won:'Gagné',win:'Gagné',paid:'Gagné',success:'Gagné',
    lost:'Perdu',lose:'Perdu',lost_settled:'Perdu',failed:'Perdu',
    active:'En cours',pending:'En attente',open:'En cours',accepted:'En cours',
    started:'En cours',playing:'En cours',in_progress:'En cours',processing:'En cours',
    settled:'Terminé',finished:'Terminé',completed:'Terminé',closed:'Terminé',
    cancelled:'Annulé',canceled:'Annulé',void:'Annulé',refunded:'Remboursé'
  })[String(status||'').trim().toLowerCase()]||'Statut à vérifier';
  const classify=row=>{
    const g=String(row.game||'').toLowerCase();
    if(g.includes('virtuel')||g.includes('simul'))return 'simulated';
    if(g.includes('aviator')||g.includes('aviad')||g.includes('jetx')||g.includes('jetav')||g.includes('casino'))return 'casino';
    if(g.includes('sport')||g.includes('football')||g.includes('basket')||g.includes('tennis'))return 'sport';
    return 'other';
  };
  const now=Date.now();
  const filtered=mesParisRows.filter(row=>{
    if(mesParisCategory!=='all'&&classify(row)!==mesParisCategory)return false;
    const status=String(row.status||'').toLowerCase(),state=label(status);
    if(mesParisOutcome==='won'&&!['Gagné'].includes(state))return false;
    if(mesParisOutcome==='lost'&&!['Perdu'].includes(state))return false;
    if(mesParisDays!=='all'){
      const stamp=new Date(row.created_at||0).getTime();
      if(!Number.isFinite(stamp)||stamp<now-Number(mesParisDays)*86400000)return false;
    }
    return true;
  });
  const totalPages=Math.max(1,Math.ceil(filtered.length/MES_PARIS_PAGE_SIZE));
  mesParisPage=Math.min(Math.max(1,mesParisPage),totalPages);
  const pageRows=filtered.slice((mesParisPage-1)*MES_PARIS_PAGE_SIZE,mesParisPage*MES_PARIS_PAGE_SIZE);
  const rowsHtml=pageRows.map(row=>{
    const status=String(row.status||'').toLowerCase(),state=label(status);
    const won=['cashed_out','won','win','paid','success'].includes(status)||(status==='settled'&&Number(row.payout)>0);
    const lost=['lost','lose','lost_settled','failed'].includes(status)||(status==='settled'&&Number(row.payout)<=0);
    const amount=won?`+${money(row.payout)}`:lost?`-${money(row.stake)}`:['En cours','En attente'].includes(state)?'En attente':'—';
    const date=row.created_at?new Date(row.created_at).toLocaleString('fr-FR'):'Date indisponible';
    let detail=row.detail||'';
    if(row.game==='Aviator GM'||row.game==='JetX')detail=`Tour #${row.round_no??row.round??'—'} · Mise ${money(row.stake)}`+(row.cashout_multiplier?` · Cashout ${Number(row.cashout_multiplier).toFixed(2)}x`:'');
    if(row.game==='Foot Virtuel')detail=`${row.home_team||'Équipe'} – ${row.away_team||'Équipe'}${Number.isFinite(Number(row.home_score))&&Number.isFinite(Number(row.away_score))?` · ${row.home_score}-${row.away_score}`:''} · ${row.selection||row.market||'Pari'} · Mise ${money(row.stake)}`;
    const gameName=row.game==='Aviator GM'?'AviaD MG':row.game==='JetX'?'JetAv MG':row.game;
    const icon=classify(row)==='casino'?'♠':classify(row)==='simulated'?'◉':'⚽';
    return `<button type="button" class="profile-bet-row profile-bet-open" data-virtual-ticket="${escapeHtml(row.id||row.ticket_id||'')}" data-bet-game="${escapeHtml(gameName)}"><span class="profile-bet-title"><strong>${icon} ${escapeHtml(gameName)}</strong><small>${escapeHtml(detail)} · ${escapeHtml(date)}</small></span><span class="profile-bet-status ${escapeHtml(status)}">${state}</span><b>${amount}</b><small class="profile-bet-open-hint">Voir le match et le détail du résultat ›</small></button>`;
  }).join('');
  const categories=[['all','Tout'],['sport','Sport'],['casino','Casino'],['simulated','Simulés']];
  const outcomes=[['all','Tout'],['won','Gagné'],['lost','Perdu']];
  panel.innerHTML=`<button type="button" class="profile-panel-back" data-profile-back>‹ Compte</button>
    <div class="profile-subpage-heading"><span class="profile-subpage-icon">♜</span><div><h2>Mes paris</h2><p>Historique de vos paris et parties enregistrés</p></div></div>
    <section class="profile-game-history">
      <div class="mes-paris-tabs" role="group" aria-label="Type de paris">${categories.map(([v,t])=>`<button type="button" data-mp-category="${v}" class="${mesParisCategory===v?'is-active':''}" aria-pressed="${mesParisCategory===v}">${t}</button>`).join('')}</div>
      <div class="mes-paris-toolbar"><div class="mes-paris-outcomes" role="group" aria-label="Résultat">${outcomes.map(([v,t])=>`<button type="button" data-mp-outcome="${v}" class="${mesParisOutcome===v?'is-active':''}" aria-pressed="${mesParisOutcome===v}">${t}</button>`).join('')}</div>
      <label class="mes-paris-period"><span>Période</span><select id="mesParisDays"><option value="7" ${mesParisDays==='7'?'selected':''}>7 derniers jours</option><option value="30" ${mesParisDays==='30'?'selected':''}>30 derniers jours</option><option value="90" ${mesParisDays==='90'?'selected':''}>90 derniers jours</option><option value="all" ${mesParisDays==='all'?'selected':''}>Toutes les dates</option></select></label></div>
      <p class="mes-paris-count">${filtered.length} pari${filtered.length===1?'':'s'} affiché${filtered.length===1?'':'s'}</p>
      <div class="mes-paris-list">${rowsHtml||'<div class="empty-state">Aucun pari ne correspond à ces filtres pour le moment.</div>'}</div><section id="mesParisTicketDetail" class="mes-paris-ticket-detail" hidden></section>
      ${filtered.length>MES_PARIS_PAGE_SIZE?`<nav class="profile-history-pagination" aria-label="Pagination des paris"><button type="button" data-mes-paris-page="-1" ${mesParisPage===1?'disabled':''}>‹ Précédent</button><span>Page ${mesParisPage} / ${totalPages}</span><button type="button" data-mes-paris-page="1" ${mesParisPage===totalPages?'disabled':''}>Afficher plus ›</button></nav>`:''}
    </section>`;
  panel.querySelector('[data-profile-back]')?.addEventListener('click', returnToProfileHome);
  panel.querySelectorAll('[data-mp-category]').forEach(b=>b.addEventListener('click',()=>{mesParisCategory=b.dataset.mpCategory;mesParisPage=1;renderMesParisPage();}));
  panel.querySelectorAll('[data-mp-outcome]').forEach(b=>b.addEventListener('click',()=>{mesParisOutcome=b.dataset.mpOutcome;mesParisPage=1;renderMesParisPage();}));
  panel.querySelector('#mesParisDays')?.addEventListener('change',e=>{mesParisDays=e.target.value;mesParisPage=1;renderMesParisPage();});
}
async function loadDemoBets() {
  const panel=$('#profilePanel'); panel.innerHTML='<button type="button" class="profile-panel-back" data-profile-back>‹ Compte</button><h2>Historiques</h2><p class="muted">Chargement de votre historique…</p>'; panel.querySelector('[data-profile-back]')?.addEventListener('click',returnToProfileHome);
  try {
    const db=await getAccountDb(); if(!db)throw new Error('Connexion requise.');
    const calls=await Promise.all([
      api('/aviator/bets?limit=100').then(data=>({data,error:null})),
      api('/jetx/my-bets?limit=100').then(data=>({data,error:null})),
      api('/virtual/my-bets').then(data=>({data,error:null}))
    ]);
    for(const result of calls)if(result.error)throw result.error;
    const unpack=data=>Array.isArray(data)?data:(Array.isArray(data?.items)?data.items:[]);
    const normalizeBet=(x,game)=>({
      ...x,
      game,
      status:x.status??x.bet_status??x.ticket_status??x.result_status??'pending',
      stake:Number(x.stake??x.amount??x.bet_amount??0),
      payout:Number(x.payout??x.win_amount??x.return_amount??0),
      selection:x.selection??x.selection_label??x.market_label??x.market??''
    });
    const combined=[
      ...unpack(calls[0].data).map(x=>normalizeBet(x,'Aviator GM')),
      ...unpack(calls[1].data).map(x=>normalizeBet(x,'JetX')),
      ...unpack(calls[2].data).map(x=>normalizeBet(x,'Foot Virtuel'))
    ];
    const seen=new Set();
    const walletOnlyStatuses=new Set(['withdrawal_pending','withdraw_pending','withdrawal_in_progress','retrait_en_cours','retrait_pending','cash_withdrawal_pending','deposit_pending']);
    mesParisRows=combined.filter(row=>{
      if(walletOnlyStatuses.has(String(row.status||'').trim().toLowerCase()))return false;
      const identity=row.id||row.bet_id||row.ticket_id||`${row.round_id||row.match_id||row.round_no||row.match_no||'unknown'}:${row.created_at||''}:${row.stake||0}:${row.selection||row.market||''}`;
      const key=`${row.game}:${identity}`;if(seen.has(key))return false;seen.add(key);return true;
    }).sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));
    mesParisPage=1;mesParisCategory='all';mesParisOutcome='all';mesParisDays='30';renderMesParisPage();
  }catch(error){panel.innerHTML=`<button type="button" class="profile-panel-back" data-profile-back>‹ Compte</button><h2>Historiques</h2><div class="empty-state">Historique indisponible : ${escapeHtml(error.message)}</div>`;panel.querySelector('[data-profile-back]')?.addEventListener('click',returnToProfileHome);}
}
document.addEventListener('click',event=>{const button=event.target.closest('[data-mes-paris-page]');if(button&&!button.disabled){mesParisPage+=Number(button.dataset.mesParisPage||0);renderMesParisPage();}});
document.addEventListener('click',event=>{const button=event.target.closest('[data-virtual-ticket]');if(!button)return;const row=mesParisRows.find(x=>String(x.id||x.ticket_id||'')===String(button.dataset.virtualTicket));if(!row)return;openMesParisTicketDetail(row);});
function openMesParisTicketDetail(row){const panel=document.getElementById('mesParisTicketDetail');if(!panel)return;const picks=Array.isArray(row.selections)?row.selections:[];const results=Array.isArray(row.results)?row.results:[];const byId=new Map(results.map(x=>[String(x.matchId),x]));const status=String(row.status||'pending').toLowerCase();const state=({won:'GAGNÉ',paid:'GAGNÉ',cashed_out:'GAGNÉ',lost:'PERDU',failed:'PERDU',pending:'EN ATTENTE'})[status]||status.toUpperCase();const matchById=new Map((row.matchDetails||[]).map(x=>[String(x.matchId),x]));const lines=picks.length?picks.map((pick)=>{const result=byId.get(String(pick.matchId));const live=matchById.get(String(pick.matchId));const won=result?.won;const score=result?`${result.homeScore} – ${result.awayScore}`:live?.score?`${live.score.home} – ${live.score.away}`:'VS';const phase=result?'Match terminé':live?.status==='live'?`En direct · ${live.minute||0}’`:live?.status==='finished'?'Terminé · résultat en attente':'À venir';const reason=result?(won?'Sélection correcte':'Sélection incorrecte'):'Suivi en cours : le résultat sera confirmé à la fin du match.';const events=(live?.events||[]).slice(-4).map(ev=>`<small class="mes-paris-event">${Number(ev.minute)||0}’ · ${escapeHtml(ev.type==='goal'?'But':ev.type==='yellow_card'?'Carton jaune':ev.type==='red_card'?'Carton rouge':'Événement')} · ${escapeHtml(ev.player||'Match')}</small>`).join('');return `<article class="mes-paris-leg"><div><small>${escapeHtml(pick.competition||'Compétition')} · ${escapeHtml(pick.marketName||'Marché')} · ${escapeHtml(phase)}</small><strong>${escapeHtml(pick.home||'Équipe domicile')} <b>${escapeHtml(score)}</b> ${escapeHtml(pick.away||'Équipe extérieure')}</strong><p>${escapeHtml(pick.selectionLabel||'Sélection')} · Cote ${Number(pick.odds||0).toFixed(2)}</p><em class="${result?(won?'is-won':'is-lost'):'is-pending'}">${escapeHtml(reason)}</em>${events}</div><span>${result?(won?'✓':'×'):'…'}</span></article>`;}).join(''):'<p>Aucun détail de sélection n’est disponible pour ce ticket.</p>';panel.innerHTML=`<div class="mes-paris-detail-head"><div><small>DÉTAIL DU TICKET · ${escapeHtml(row.id||row.ticket_id||'')}</small><h3>Suivi de votre pari</h3><p>${escapeHtml(row.created_at?new Date(row.created_at).toLocaleString('fr-FR'):'Date indisponible')}</p></div><button type="button" data-close-mes-ticket aria-label="Fermer">×</button></div><div class="mes-paris-detail-summary"><span>Statut <b>${escapeHtml(state)}</b></span><span>Mise <b>${money(row.stake)}</b></span><span>Cote <b>${Number(row.combined_odds||0).toFixed(2)}</b></span><span>Gain <b>${money(row.payout||row.potential_payout||0)}</b></span></div><div class="mes-paris-legs">${lines}</div><p class="mes-paris-detail-note">Le résultat de chaque sélection est comparé au score final du moteur Foot Virtuel. Une sélection incorrecte entraîne la perte du ticket combiné.</p>`;panel.hidden=false;panel.scrollIntoView({behavior:'smooth',block:'start'});}
document.addEventListener('click',event=>{if(event.target.closest('[data-close-mes-ticket]')){const panel=document.getElementById('mesParisTicketDetail');if(panel)panel.hidden=true;}});

function openAuth(mode='login') {
  authMode = mode;
  $('#authTitle').textContent = mode === 'register' ? 'Créer un compte' : mode === 'verify' ? 'Vérification de l’e-mail' : 'Connexion';
  document.querySelectorAll('.auth-step').forEach((step,index)=>{step.classList.toggle('is-current',index===(mode==='verify'?2:mode==='register'?0:1));step.classList.toggle('is-complete',mode==='verify'&&index<2);});
  $('#authSubtitle').textContent = mode === 'register' ? 'Créez votre espace.' : mode === 'verify' ? 'Saisissez le code envoyé à votre adresse e-mail.' : 'Accédez à votre espace.';
  $('#fullNameField').hidden = mode !== 'register';
  $('#signupPhoneField').hidden = mode !== 'register';
  $('#signupPhone').required = mode === 'register';
  $('#ageField').hidden = mode !== 'register';
  if (mode === 'register') $('#ageConfirmed').checked = false;
  $('#passwordField').hidden = mode === 'verify';
  $('#authPassword').required = mode !== 'verify';
  $('#otpField').hidden = mode !== 'verify';
  $('#otpCode').required = mode === 'verify';
  $('#authEmail').readOnly = mode === 'verify';
  $('#authSubmit').textContent = mode === 'register' ? 'Créer mon compte' : mode === 'verify' ? 'Vérifier le code' : 'Se connecter';
  $('#authSwitch').hidden = mode === 'verify';
  $('#authSwitch').textContent = mode === 'register' ? 'Déjà inscrit ? Connexion' : 'Créer un compte';
  $('#authHelp').textContent = mode === 'verify' ? 'Consultez votre boîte de réception et vos courriers indésirables.' : 'Utilisez une adresse e-mail valide et un mot de passe sécurisé.';
  $('#authFeedback').hidden = true;
  if (!$('#authDialog').open) $('#authDialog').showModal();
}
async function logout() {
  await stopPresence();
  try { if (sb) await sb.auth.signOut(); } catch {}
  token=null; refreshToken=null; currentUser=null; adminAccessVerified=false;
  localStorage.removeItem('klsbet_token'); localStorage.removeItem('klsbet_refresh_token'); localStorage.removeItem('klsbet_user'); localStorage.removeItem('klsbet_last_view');
  showView('auth');
}

$('#openLogin').addEventListener('click', () => openAuth('login'));
$('#openRegister').addEventListener('click', () => openAuth('register'));
$('#authClose').addEventListener('click', () => $('#authDialog').close());
$('#authSwitch').addEventListener('click', () => openAuth(authMode === 'register' ? 'login' : 'register'));
function showLoginWelcome(){
  const dialog=$('#loginWelcomeDialog');
  if(!dialog)return Promise.resolve();
  return new Promise(resolve=>{
    const finish=()=>{if(dialog.open)dialog.close();resolve();};
    const button=$('#loginWelcomeContinue');
    button?.addEventListener('click',finish,{once:true});
    dialog.addEventListener('cancel',event=>{event.preventDefault();},{once:true});
    if(!dialog.open)dialog.showModal();
  });
}

$('#authForm').addEventListener('submit', async event => {
  event.preventDefault();
  const submit=$('#authSubmit'), feedback=$('#authFeedback'), modeAtSubmit=authMode;
  submit.disabled=true; submit.textContent='Veuillez patienter…'; feedback.hidden=true;
  const email=$('#authEmail').value.trim().toLowerCase();
  try {
    if (!sb) throw new Error('Service d’authentification indisponible. Rechargez la page et réessayez.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new Error('Veuillez saisir une adresse e-mail valide.');
    let result;
    if (modeAtSubmit==='register') {
      const fullName=$('#authFullName').value.trim(), password=$('#authPassword').value, phone=$('#signupPhone').value.replace(/\s+/g,'');
      if (!fullName) throw new Error('Veuillez saisir votre nom complet.');
      if (!/^(032|034|036|037|038)\d{7}$/.test(phone)) throw new Error('Entrez un numéro malgache valide (032, 034, 036, 037 ou 038).');
      if (password.length<10) throw new Error('Le mot de passe doit contenir au moins 10 caractères.');
      if (!$('#ageConfirmed').checked) throw new Error('Veuillez confirmer que vous avez 18 ans ou plus.');
      result=await sb.auth.signUp({email,password,options:{data:{full_name:fullName,phone},emailRedirectTo:`${location.origin}/`}});
      if (result.error) throw result.error;
      // Inscription séparée de la connexion : revenir systématiquement au formulaire
      // Connexion après création, sans ouvrir automatiquement une session.
      $('#authEmail').value=email;
      $('#authPassword').value='';
      $('#signupPhone').value='';
      openAuth('login');
      showNotice(result.data.session
        ? 'Compte créé. Connectez-vous avec votre adresse e-mail et votre mot de passe.'
        : 'Compte créé. Vérifiez votre e-mail si une confirmation est demandée, puis connectez-vous.', 'success');
      return;
    } else if (modeAtSubmit==='verify') {
      const otp=$('#otpCode').value.trim();
      if (!otp) throw new Error('Saisissez le code reçu par e-mail.');
      result=await sb.auth.verifyOtp({email,token:otp,type:'signup'});
      if (result.error) throw result.error;
    } else {
      result=await sb.auth.signInWithPassword({email,password:$('#authPassword').value});
      if (result.error) throw result.error;
    }
    if (!result?.data?.session) throw new Error('Compte créé. Confirmez votre adresse e-mail puis connectez-vous.');
    token=result.data.session.access_token; refreshToken=result.data.session.refresh_token;
    localStorage.setItem('klsbet_token',token); localStorage.setItem('klsbet_refresh_token',refreshToken);
    const signedUser=result.data.user || result.data.session.user;
    if (signedUser) {
      currentUser={id:signedUser.id,email:signedUser.email,
        fullName:signedUser.user_metadata?.full_name || signedUser.email?.split('@')[0] || 'Joueur',
        phone:signedUser.user_metadata?.phone || '',role:'user',isSuspended:false};
      setUserUI();
      const signupPhone=String(signedUser.user_metadata?.phone||'').trim();
      if(signupPhone && !currentUser.phone){try{const saved=await sb.rpc('madbet_update_my_phone',{p_phone:signupPhone});if(!saved.error)currentUser.phone=saved.data?.phone||signupPhone;}catch(phoneError){console.warn('Enregistrement du numéro:',phoneError.message||phoneError);}}
    }
    $('#authDialog').close();
    await showLoginWelcome();
    await showView('menu');
    showNotice('Connexion réussie. Bienvenue sur MadBet.','success');
    // Les données secondaires se chargent ensuite sans bloquer la navigation.
    refreshAccount().then(ok=>{
      if (ok===false) console.warn('Session MadBet non restaurée après la connexion.');
    }).catch(error=>console.warn('Actualisation du compte en arrière-plan:',error));
  } catch(error) {
    const message=error?.message||'Une erreur est survenue.';
    feedback.textContent=/already registered|already been registered/i.test(message)?'Cette adresse e-mail possède déjà un compte. Connectez-vous.':message;
    feedback.hidden=false;
  } finally {
    submit.disabled=false;
    submit.textContent=authMode==='register'?'Créer mon compte':authMode==='verify'?'Vérifier le code':'Se connecter';
  }
});

// Catalogue des crash games MadBet : les quatre moteurs partagés sont accessibles.
const crashCatalogue = [
  {name:'JetX',provider:'MadBet',key:'jetx',art:'jetx',mark:'✈'},
  {name:'Aviator',provider:'MadBet',key:'aviator',art:'aviator',mark:'➤'},
  {name:'SpliX MG',key:'splix',provider:'MadBet',art:'splitx',mark:'✂'},
  {name:'SkyMe MG',key:'skyme',provider:'MadBet',art:'skydot',mark:'☁'},
  {name:'OriZ MG',key:'oriz',provider:'MadBet',art:'orizon',mark:'◎'},
  {name:'ProteX',key:'protex',provider:'MadBet',art:'propel',mark:'🚀'}
];
const crashGrid = $('#crashGameGrid');
const crashMoreToggle = $('#crashMoreToggle');
function renderCrashGames() {
  if (!crashGrid) return;
  const start = 0;
  const visibleGames = crashCatalogue.slice(0, 6);
  crashGrid.innerHTML = visibleGames.map((game,localIndex)=>{
    const index = start + localIndex;
    const active = game.key === 'aviator' || game.name === 'JetX' || ['skyme','oriz','protex','splix'].includes(String(game.key||'').toLowerCase());
    const displayName = game.name === 'JetX' ? 'JetAv MG' : game.key === 'aviator' ? 'AviaD MG' : game.name;
    return `<button type="button" class="crash-game-card art-${game.art} ${active?'is-active':'is-pending'}" data-crash-game="${index}" aria-label="${active?'Ouvrir':'Jeu en attente'} ${displayName}"><span class="crash-art-symbol" aria-hidden="true">${game.mark}</span><span class="crash-art-title">${displayName}</span><span class="crash-game-state">${active?'ACTIF':'EN ATTENTE'}</span></button>`;
  }).join('');
  if (crashMoreToggle) crashMoreToggle.hidden = true;
}
renderCrashGames();
if(crashGrid&&!crashGrid.querySelector('[data-open-keno]'))crashGrid.insertAdjacentHTML('beforeend','<button type="button" class="crash-game-card art-keno is-active" data-open-keno><span class="crash-art-symbol">🎱</span><span class="crash-art-title"><img class="casino-game-logo" src="assets/kenod-mg-logo.svg" alt="KenoD MG"></span><span class="crash-game-state">KENOD MG · ACTIF</span></button>');
if(crashGrid&&!crashGrid.querySelector('[data-open-minos]'))crashGrid.insertAdjacentHTML('beforeend','<button type="button" class="crash-game-card art-minos is-active" data-open-minos><span class="crash-art-symbol">💎</span><span class="crash-art-title"><img class="casino-game-logo" src="assets/minos-mg-logo.svg" alt="MinoS MG"></span><span class="crash-game-state">ACTIF</span></button>');
// KENOD MG — toutes les mises et tous les tirages sont traités par Supabase RPC.
(()=>{
 const grid=$('#kenoGrid'); if(!grid)return;
 let selected=new Set(),page=0,historyRows=[];
 const fmt=n=>Number(n||0).toLocaleString('fr-FR')+' MGA';
 const balance=async()=>{try{const {data:{session}}=await sb.auth.getSession();if(!session)return;const {data,error}=await sb.from('cash_wallets').select('balance').eq('user_id',session.user.id).single();if(error)throw error;$('#kenoBalance').textContent=fmt(data.balance);}catch(e){$('#kenoBalance').textContent='Indisponible';}};
 const choose=(n,r)=>{if(r<0||r>n)return 0;let v=1;for(let i=1;i<=Math.min(r,n-r);i++)v=v*(n-i+1)/i;return v;};
 const renderPayoutTable=()=>{const el=$('#kenoPayoutTable');if(!el)return;if(!selected.size){el.innerHTML='<small>Sélectionnez des numéros pour afficher le barème.</small>';return;}const k=selected.size;const rows=Array.from({length:k+1},(_,j)=>{const probability=j===0?choose(30,k)/choose(40,k):choose(10,j)*choose(30,k-j)/choose(40,k);const mult=j===0?0:0.95/(k*probability);return `<tr><td>${j}</td><td>${mult.toFixed(2)}×</td></tr>`;});el.innerHTML=`<b>Barème indicatif · ${k} numéro(s) choisi(s)</b><table><thead><tr><th>Correspondances</th><th>Multiplicateur</th></tr></thead><tbody>${rows.join('')}</tbody></table><small>RTP théorique cible 95 % avant arrondi MGA.</small>`;};
 const paint=()=>{grid.innerHTML=Array.from({length:40},(_,i)=>i+1).map(n=>`<button type="button" data-keno-number="${n}" class="${selected.has(n)?'selected':''}" aria-pressed="${selected.has(n)}">${n}</button>`).join('');$('#kenoSelectedCount').textContent=`${selected.size} / 10 sélectionnés`;renderPayoutTable();};
 grid.addEventListener('click',e=>{const b=e.target.closest('[data-keno-number]');if(!b)return;const n=Number(b.dataset.kenoNumber);if(selected.has(n))selected.delete(n);else if(selected.size<10)selected.add(n);paint();});
 $('#kenoAuto')?.addEventListener('click',()=>{selected=new Set();const nums=Array.from({length:40},(_,i)=>i+1);for(let i=nums.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[nums[i],nums[j]]=[nums[j],nums[i]];}selected=new Set(nums.slice(0,5));paint();});
 $('#kenoClear')?.addEventListener('click',()=>{selected.clear();paint();});
 async function loadHistory(){try{const {data,error}=await sb.rpc('klsbet_keno_history',{p_limit:10,p_offset:page*10});if(error)throw error;historyRows=data||[];$('#kenoHistory').innerHTML=historyRows.length?historyRows.map((r,i)=>`<article class="history-row"><b>${new Date(r.created_at).toLocaleString('fr-FR')}</b><p>Choisis : ${(r.selected_numbers||[]).join(', ')}</p><p>Tirage : ${(r.drawn_numbers||[]).join(', ')}</p><small>${r.matches} correspondance(s) · Mise ${fmt(r.stake)} · Multiplicateur ×${Number(r.multiplier||0).toFixed(2)} · Gain ${fmt(r.payout)}</small><button type="button" data-keno-detail="${i}">Détails & preuve</button></article>`).join(''):'Aucun tirage pour le moment.';$('#kenoHistory').querySelectorAll('[data-keno-detail]').forEach(b=>b.addEventListener('click',()=>{const r=historyRows[Number(b.dataset.kenoDetail)];const d=$('#kenoHistoryDetail');d.hidden=false;d.innerHTML=`<b>Détail du tirage</b><p>ID : <code>${r.id}</code></p><p>Solde après : ${fmt(r.balance_after)}</p><p>Client seed : <code>${r.client_seed||''}</code></p><p>Server seed : <code>${r.server_seed||''}</code></p><p>SHA-256 : <code>${r.server_seed_hash||''}</code></p><p>Nonce : ${r.nonce} · Algorithme : ${r.algorithm||'—'}</p>`;}));$('#kenoPage').textContent=String(page+1);$('#kenoPrev').disabled=page===0;$('#kenoNext').disabled=historyRows.length<10;}catch(e){$('#kenoHistory').textContent='Historique indisponible. Vérifiez la migration Supabase.';}}
 $('#kenoPrev')?.addEventListener('click',()=>{if(page>0){page--;loadHistory();}});$('#kenoNext')?.addEventListener('click',()=>{if(historyRows.length===10){page++;loadHistory();}});
 $('#kenoBack')?.addEventListener('click',()=>showView('games'));
 $('#kenoStart')?.addEventListener('click',async()=>{const stake=Number($('#kenoStake').value);if(selected.size<1||selected.size>10){showNotice('Choisissez entre 1 et 10 numéros.','error');return;}if(!Number.isSafeInteger(stake)||stake<100){showNotice('Mise minimale : 100 MGA.','error');return;}const btn=$('#kenoStart');btn.disabled=true;try{const {data,error}=await sb.rpc('klsbet_keno_play',{p_selected_numbers:[...selected].sort((a,b)=>a-b),p_stake:stake,p_client_seed:crypto.randomUUID()});if(error)throw error;const d=Array.isArray(data)?data[0]:data;$('#kenoResult').innerHTML=`<b>${d.matches} correspondance(s)</b><p>Tirage : ${(d.drawn_numbers||[]).join(' · ')}</p><p>Gain brut : ${fmt(d.payout)} · Solde : ${fmt(d.balance)}</p><small>Server seed hash : ${d.server_seed_hash}</small><details><summary>Vérifier le tirage</summary><p>Server seed révélé : <code>${d.server_seed}</code></p><p>Client seed : <code>${d.client_seed}</code> · Nonce : ${d.nonce}</p></details>`;await balance();page=0;await loadHistory();selected.clear();paint();}catch(e){showNotice(e.message||'Impossible de lancer KENOD MG.','error');}finally{btn.disabled=false;}});
 async function loadKenoAnalytics(){try{const {data,error}=await sb.rpc('klsbet_keno_analytics',{p_days:30});if(error)throw error;const d=data||{};$('#kenoStatGames').textContent=Number(d.total_games||0).toLocaleString('fr-FR');$('#kenoStatStake').textContent=fmt(d.total_stake);$('#kenoStatPayout').textContent=fmt(d.total_payout);const net=Number(d.net_result||0);$('#kenoStatNet').textContent=(net>0?'+':'')+fmt(net);$('#kenoStatNet').classList.toggle('is-positive',net>0);$('#kenoStatNet').classList.toggle('is-negative',net<0);const freq=d.frequencies||[];const max=Math.max(1,...freq.map(x=>Number(x.appearances||0)));$('#kenoNumberStats').innerHTML=freq.map(x=>`<div class="frequency-item"><span>${x.number}</span><i><em style="width:${Math.min(100,Number(x.appearances||0)/max*100)}%"></em></i><b>${x.appearances}</b></div>`).join('');}catch(e){const el=$('#kenoNumberStats');if(el)el.textContent='Statistiques indisponibles. Exécutez la migration 2.4.11.';}}
 function exportKenoCsv(){const data=[['Date','Choisis','Tirés','Correspondances','Mise MGA','Multiplicateur','Gain MGA','Solde après','Hash'],...historyRows.map(r=>[r.created_at,(r.selected_numbers||[]).join(' '),(r.drawn_numbers||[]).join(' '),r.matches,r.stake,r.multiplier,r.payout,r.balance_after,r.server_seed_hash])];const csv=data.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download='kenod-mg-historique.csv';a.click();URL.revokeObjectURL(a.href);}
 $('#kenoExport')?.addEventListener('click',exportKenoCsv);
 paint();$('#kenoBalance')&&balance();
 window.KLSBET_KENO_OPEN=async()=>{try{const {data,error}=await sb.rpc('madbet_game_is_enabled',{p_game:'kenod'});if(error)throw error;if(data?.active===false){showGameMaintenance('KenoD MG', data.message||'Jeu en cours de mise à jour.');return;}showView('keno');balance();loadHistory();loadKenoAnalytics();}catch(e){showNotice(e.message||'État du jeu indisponible.','error');}};
})();

// MINOS MG — serveur autoritaire Supabase, aucune position de mine côté client.
(()=>{
 const $m=id=>document.getElementById(id); const board=$m('minosBoard'); if(!board)return;
 let gameId=null,opened=new Set(),page=0,rows=[],active=false,currentMultiplier=1,stakeNow=0;
 const fmt=n=>Number(n||0).toLocaleString('fr-FR')+' MGA';
 const call=async(name,args)=>{const {data,error}=await sb.rpc(name,args);if(error)throw error;return Array.isArray(data)?data[0]:data;};
 const getBalance=async()=>{try{const {data:{session}}=await sb.auth.getSession();if(!session)return;const {data,error}=await sb.from('cash_wallets').select('balance').eq('user_id',session.user.id).single();if(error)throw error;$m('minosBalance').textContent=fmt(data.balance);}catch(e){$m('minosBalance').textContent='Indisponible';}};
 const render=()=>{board.innerHTML=Array.from({length:25},(_,i)=>{const n=i+1,done=opened.has(n);return `<button type="button" data-minos-cell="${n}" class="minos-cell ${done?'is-open':''}" ${!active||done?'disabled':''} aria-label="Case ${n}">${done?'✓':'?'}</button>`}).join('');$m('minosOpened').textContent=String(opened.size);$m('minosMultiplier').textContent=currentMultiplier.toFixed(2)+'×';$m('minosPotential').textContent=fmt(Math.floor(stakeNow*currentMultiplier));};
 async function history(){try{rows=await call('klsbet_minos_history',{p_limit:10,p_offset:page*10})||[];$m('minosHistory').innerHTML=rows.length?rows.map((r,i)=>`<article class="history-row"><b>${new Date(r.created_at).toLocaleString('fr-FR')}</b><p>${r.mine_count} mines · ${r.opened_count} cases ouvertes · ${r.status==='won'?'Gagné':r.status==='lost'?'Perdu':'En cours'}</p><small>Mise ${fmt(r.stake)} · ×${Number(r.multiplier).toFixed(2)} · Gain ${fmt(r.payout)}</small><button type="button" data-minos-detail="${i}">Détails & preuve</button></article>`).join(''):'Aucune partie pour le moment.';$m('minosPage').textContent=String(page+1);$m('minosPrev').disabled=page===0;$m('minosNext').disabled=rows.length<10;$m('minosHistory').querySelectorAll('[data-minos-detail]').forEach(b=>b.addEventListener('click',()=>{const r=rows[Number(b.dataset.minosDetail)];const d=$m('minosHistoryDetail');d.hidden=false;d.innerHTML=`<b>Détail de la partie</b><p>ID : <code>${r.id}</code></p><p>Cases ouvertes : ${(r.opened_cells||[]).join(', ')||'—'}</p><p>Cases mines révélées : ${(r.mine_cells||[]).join(', ')||'—'}</p><p>Solde après : ${fmt(r.balance_after)}</p><p>Client seed : <code>${r.client_seed||''}</code></p><p>Server seed : <code>${r.server_seed||''}</code></p><p>Hash : <code>${r.server_seed_hash||''}</code> · Nonce : ${r.nonce}</p>`;}));}catch(e){$m('minosHistory').textContent='Historique indisponible. Appliquez la migration Supabase.';}}
 board.addEventListener('click',async e=>{const b=e.target.closest('[data-minos-cell]');if(!b||!active)return;const cell=Number(b.dataset.minosCell);b.disabled=true;try{const d=await call('klsbet_minos_pick',{p_game_id:gameId,p_cell:cell});if(d.hit_mine){active=false;opened=new Set(d.opened_cells||[]);$m('minosResult').textContent='💣 Mine ! Partie terminée, mise perdue.';$m('minosCashout').disabled=true;}else{opened=new Set(d.opened_cells||[]);currentMultiplier=Number(d.multiplier||1);if(d.completed){active=false;$m('minosResult').textContent=`🏆 Toutes les cases sûres ouvertes ! Gain ${fmt(d.payout)}.`;$m('minosCashout').disabled=true;}else{$m('minosResult').textContent=`💎 Diamant trouvé ! Multiplicateur ${currentMultiplier.toFixed(2)}×`;$m('minosCashout').disabled=false;}}render();if(!active){reveal(d);$m('minosMines').disabled=false;$m('minosStake').disabled=false;}await getBalance();if(!active){page=0;await history();await loadMinosAnalytics();}}catch(err){b.disabled=false;notice(err.message||'Erreur de jeu.');}});
 function reveal(d){const mines=new Set(d.mine_cells||[]);board.querySelectorAll('[data-minos-cell]').forEach(b=>{const n=Number(b.dataset.minosCell);if(mines.has(n)){b.textContent='💣';b.classList.add('is-mine');}else if((d.opened_cells||[]).includes(n)){b.textContent='💎';b.classList.add('is-gem');}b.disabled=true;});}
 function notice(msg){if(typeof showNotice==='function')showNotice(msg,'error');else $m('minosResult').textContent=msg;}
 $m('minosStart').addEventListener('click',async()=>{const amount=Number($m('minosStake').value),mines=Number($m('minosMines').value);if(!Number.isSafeInteger(amount)||amount<100){notice('Mise minimale : 100 MGA.');return;}const btn=$m('minosStart');btn.disabled=true;try{const d=await call('klsbet_minos_start',{p_stake:amount,p_mine_count:mines,p_client_seed:crypto.randomUUID()});gameId=d.game_id;opened=new Set();stakeNow=amount;currentMultiplier=1;active=true;$m('minosFair').innerHTML=`Hash avant partie : <code>${d.server_seed_hash}</code>`;$m('minosResult').textContent='Partie commencée. Ouvrez les cases !';$m('minosCashout').disabled=true;$m('minosMines').disabled=true;$m('minosStake').disabled=true;render();await getBalance();}catch(e){notice(e.message||'Impossible de démarrer MINOS MG.');}finally{btn.disabled=false;}});
 $m('minosCashout').addEventListener('click',async()=>{if(!active||!gameId)return;const b=$m('minosCashout');b.disabled=true;try{const d=await call('klsbet_minos_cashout',{p_game_id:gameId});active=false;$m('minosResult').textContent=`CASH OUT confirmé · Gain ${fmt(d.payout)} · Solde ${fmt(d.balance)}`;$m('minosFair').innerHTML+=`<br>Server seed révélé : <code>${d.server_seed}</code> · Client seed : <code>${d.client_seed}</code> · Nonce : ${d.nonce}`;$m('minosMines').disabled=false;$m('minosStake').disabled=false;await getBalance();page=0;await history();await loadMinosAnalytics();}catch(e){notice(e.message||'Cash out impossible.');b.disabled=false;}});
 $m('minosBack').addEventListener('click',async()=>{if(active&&!await madbetDialog({title:'Quitter la partie ?',message:'La mise active sera abandonnée et considérée comme perdue, sans remboursement. Voulez-vous continuer ?',confirmLabel:'Quitter la partie',tone:'danger'}))return;showView('games');});$m('minosPrev').addEventListener('click',()=>{if(page){page--;history();}});$m('minosNext').addEventListener('click',()=>{if(rows.length===10){page++;history();}});
 async function loadMinosAnalytics(){try{const d=await call('klsbet_minos_analytics',{p_days:30});$m('minosStatGames').textContent=Number(d.total_games||0).toLocaleString('fr-FR');$m('minosStatWinRate').textContent=Number(d.win_rate||0).toFixed(2)+' %';$m('minosStatStake').textContent=fmt(d.total_stake);$m('minosStatPayout').textContent=fmt(d.total_payout);const net=Number(d.net_result||0);$m('minosStatNet').textContent=(net>0?'+':'')+fmt(net);$m('minosStatMultiplier').textContent=Number(d.average_multiplier||0).toFixed(2)+'×';}catch(e){$m('minosStatGames').textContent='—';}}
 function exportMinosCsv(){const data=[['Date','Statut','Mines','Cases ouvertes','Mise MGA','Multiplicateur','Gain MGA','Hash'],...rows.map(r=>[r.created_at,r.status,r.mine_count,(r.opened_cells||[]).join(' '),r.stake,r.multiplier,r.payout,r.server_seed_hash])];const csv=data.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download='minos-mg-historique.csv';a.click();URL.revokeObjectURL(a.href);}
 $m('minosExport')?.addEventListener('click',exportMinosCsv);
 board.innerHTML=Array.from({length:25},(_,i)=>`<button type="button" class="minos-cell" data-minos-cell="${i+1}" disabled>?</button>`).join('');
 window.KLSBET_MINOS_OPEN=async()=>{try{const {data,error}=await sb.rpc('madbet_game_is_enabled',{p_game:'minos'});if(error)throw error;if(data?.active===false){showGameMaintenance('MinoS MG', data.message||'Jeu en cours de mise à jour.');return;}showView('minos');getBalance();history();loadMinosAnalytics();}catch(e){showNotice(e.message||'État du jeu indisponible.','error');}};
})();

function showGameMaintenance(name,message='Ce jeu est temporairement en cours de vérification et de mise à jour. Revenez bientôt.'){
  const content=$('#categoryDetailContent'); if(!content)return;
  const back=document.querySelector('.category-detail-page > [data-back-menu]'); if(back)back.hidden=true;
  content.innerHTML=`<section class="game-maintenance-screen"><div class="game-maintenance-top"><span class="game-maintenance-brand">MADBET <i>PREMIUM</i></span><button type="button" data-maintenance-back aria-label="Retour">×</button></div><div class="game-maintenance-art"><span class="game-maintenance-orbit orbit-one"></span><span class="game-maintenance-orbit orbit-two"></span><b>✦</b></div><small class="game-maintenance-kicker">EXPÉRIENCE MADBET</small><h1>${escapeHtml(name)}</h1><div class="game-maintenance-status"><i></i> MISE À JOUR EN COURS</div><p>${escapeHtml(message)}</p><div class="game-maintenance-progress"><i></i></div><small class="game-maintenance-foot">Nous préparons votre expérience de jeu.</small><button type="button" class="game-maintenance-back" data-maintenance-back>RETOURNER AUX JEUX</button></section>`;
  showView('category');
  content.querySelectorAll('[data-maintenance-back]').forEach(b=>b.addEventListener('click',()=>showView('menu')));
}

function showUnavailableCrash(name) {
  const normalized=String(name||'').toLowerCase().replace(/[^a-z]/g,'');
  const activeKey=normalized.includes('skyme')?'skyme':normalized.includes('oriz')?'oriz':normalized.includes('protex')?'protex':(normalized.includes('splix')||normalized.includes('splitx'))?'splix':null;
  if(activeKey && typeof window.MADBET_V30_OPEN==='function'){window.MADBET_V30_OPEN(activeKey);return;}
  showGameMaintenance(name,'Ce jeu reste fermé jusqu’à la fin des vérifications et de son activation officielle.');
}
document.addEventListener('click',async event=>{
  const menuV30=event.target.closest('[data-menu-open-v30]');
  if(menuV30){const key=String(menuV30.dataset.menuOpenV30||'').toLowerCase();if(['skyme','oriz','protex','splix'].includes(key)){try{const {data,error}=await sb.rpc('madbet_game_is_enabled',{p_game:key});if(error)throw error;if(data?.active===false){showGameMaintenance(({skyme:'SkyMe MG',oriz:'OriZ MG',protex:'ProteX',splix:'SpliX MG'})[key]||key,data.message||'Jeu temporairement indisponible.');return;}window.MADBET_V30_OPEN?.(key);}catch(error){showNotice(error?.message||'Impossible de vérifier le jeu.','error');}}return;}
  const keno=event.target.closest('[data-open-keno]');if(keno){window.KLSBET_KENO_OPEN?.();return;}const minos=event.target.closest('[data-open-minos]');if(minos){window.KLSBET_MINOS_OPEN?.();return;}
  const button=event.target.closest('[data-crash-game]'); if(!button)return;
  const game=crashCatalogue[Number(button.dataset.crashGame)]; if(!game)return;
  const gameKey=String(game.key||'').toLowerCase();
  if(gameKey==='aviator'){void openGuardedGame('game','aviator');return;} if(game.name==='JetX'){void openGuardedGame('jetx','jetx');return;}
  if(['skyme','oriz','protex','splix'].includes(gameKey)){window.MADBET_V30_OPEN?.(gameKey);return;}
  const visibleName=String(game.name||'').toLowerCase();
  const activeAlias=visibleName.includes('skyme')?'skyme':visibleName.includes('oriz')?'oriz':visibleName.includes('protex')?'protex':visibleName.includes('splix')?'splix':null;
  if(activeAlias){window.MADBET_V30_OPEN?.(activeAlias);return;}
  const slug=visibleName.replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  try{const {data,error}=await sb.rpc('madbet_game_is_enabled',{p_game:slug});if(error)throw error;if(data?.active===false){showGameMaintenance(game.name, data.message||'Jeu en cours de mise à jour.');return;}}catch(e){showNotice(e.message||'État du jeu indisponible.','error');return;}
  showUnavailableCrash(game.name);
});
$('#casinoWalletShortcut')?.addEventListener('click',()=>{showView('profile');loadDemoWallet();setProfileTab('deposit');});
document.querySelector('[data-menu-home]')?.addEventListener('click',()=>showView('menu'));
$('#menuSearch')?.addEventListener('input',event=>{
 const q=event.target.value.trim().toLocaleLowerCase('fr');
 document.querySelectorAll('.menu-page .menu-searchable,.menu-page .menu-category-card,.menu-page .menu-active-game').forEach(row=>{
   row.hidden=!!q&&!row.textContent.toLocaleLowerCase('fr').includes(q);
 });
 document.querySelectorAll('.menu-page .casino-directory-title').forEach(title=>{
   const next=title.nextElementSibling;
   if(!q){title.hidden=false;return;}
   title.hidden=!!next&&!next.querySelector('.menu-searchable:not([hidden])');
 });
});
// Menu principal : chaque univers ouvre son propre écran.
const menuCategoryContent = {
  sports: {icon:'⚽',title:'Sports',subtitle:'Univers des paris sportifs',cards:[['Football','Compétitions et rencontres'],['Tennis','Rencontres et tournois'],['Basketball','Championnats et matchs'],['Sports supplémentaires','Autres disciplines']]},
  virtual: {icon:'Ⓥ',title:'Virtuel',subtitle:'Compétitions et rencontres virtuelles',cards:[['Football virtuel','Rencontres et résultats'],['Courses virtuelles','Compétitions et résultats'],['Calendrier','Prochains événements']]},
  hippique: {icon:'♞',title:'Hippique',subtitle:'Univers des courses hippiques',cards:[['Courses du jour','Programme des courses'],['Réunions','Calendrier hippique'],['Résultats','Résultats disponibles']]},
  loterie: {icon:'◎',title:'Loterie',subtitle:'Rubrique des tirages',cards:[['Tirages','Informations sur les tirages'],['Résultats','Consulter les résultats'],['Règles','Règles de participation']]},
  betcode: {icon:'▤',title:'Betcode / Ticket',subtitle:'Gestion des codes et tickets',cards:[['Saisir un code','Accès au formulaire de code'],['Mes tickets','Suivi des tickets'],['Aide','Comprendre les tickets']]}
};
const madbetSportState={sport:'football',mode:'featured',date:new Date().toLocaleDateString('en-CA',{timeZone:'Indian/Antananarivo'}),league:'',page:1,perPage:10,fixtures:[],leagues:[],detailId:null};
function sportEscape(v){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function sportApi(path){return fetch(`${API}/sport${path}`,{headers:{Accept:'application/json'},cache:'no-store'}).then(async r=>{const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||`HTTP ${r.status}`);return d;});}
function sportDateLabel(v){try{return new Date(v).toLocaleString('fr-FR',{timeZone:'Indian/Antananarivo',weekday:'short',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit',hour12:false});}catch{return v||'Horaire indisponible';}}
function sportStatus(f){const s=f?.fixture?.status||{};return s.short==='NS'?sportDateLabel(f.fixture.date):s.elapsed!=null?`${s.elapsed}′ · ${s.long||'En cours'}`:(s.long||'Terminé');}
function sportMatchCard(f){const home=f.teams?.home||{},away=f.teams?.away||{},g=f.goals||{},live=f.fixture?.status?.short!=='NS'&&!['FT','AET','PEN','CANC','PST','ABD','AWD','WO'].includes(f.fixture?.status?.short);return `<button class="mb-sport-match" type="button" data-sport-fixture="${Number(f.fixture?.id)||0}"><div class="mb-sport-match-meta"><span>${sportEscape(f.league?.logo?'':(f.league?.name||'Football'))} ${sportEscape(f.league?.name||'Compétition')}</span><span class="${live?'mb-live-dot':''}">${sportEscape(sportStatus(f))}</span></div><div class="mb-sport-teams"><span class="mb-sport-team"><img src="${sportEscape(home.logo||'')}" alt="" loading="lazy"><b>${sportEscape(home.name||'Équipe domicile')}</b></span><strong class="mb-sport-score">${g.home??'–'} : ${g.away??'–'}</strong><span class="mb-sport-team away"><img src="${sportEscape(away.logo||'')}" alt="" loading="lazy"><b>${sportEscape(away.name||'Équipe extérieure')}</b></span></div><div class="mb-sport-match-foot"><span>${sportEscape(f.league?.country||'')}</span><span>Détails & statistiques　›</span></div></button>`;}
function renderSportShell(){const c=$('#categoryDetailContent');if(!c)return;c.innerHTML=`<section class="mb-sport-page"><header class="mb-sport-hero"><div><small>MADBET · SPORT LIVE</small><h1>Univers sportif</h1><p>Matchs officiels, calendriers et statistiques disponibles.</p></div><span class="mb-sport-mark">✦</span></header><nav class="mb-sport-tabs"><button data-sport-mode="featured">Tous</button><button data-sport-mode="live">● Live</button><button data-sport-mode="upcoming">À venir</button><button data-sport-mode="finished">Résultats</button></nav><div class="mb-sport-filters"><label>Compétition<select id="mbSportLeague"><option value="">Toutes les compétitions</option></select></label><label>Date<input id="mbSportDate" type="date" value="${sportEscape(madbetSportState.date)}"></label><button type="button" id="mbSportRefresh" aria-label="Actualiser">↻</button></div><div class="mb-sport-summary"><span id="mbSportCount">Chargement des matchs…</span><span>Heure Madagascar</span></div><div id="mbSportMatches" class="mb-sport-matches"><div class="mb-sport-loading">Chargement des données officielles…</div></div><nav id="mbSportPagination" class="mb-sport-pagination" aria-label="Pagination"></nav><p class="mb-sport-provider">Source : API-Football. Les statistiques affichées dépendent des données fournies pour chaque rencontre.</p></section>`;
 c.querySelectorAll('[data-sport-mode]').forEach(b=>b.addEventListener('click',()=>{madbetSportState.mode=b.dataset.sportMode;madbetSportState.page=1;c.querySelectorAll('[data-sport-mode]').forEach(x=>x.classList.toggle('active',x===b));loadMadBetSports();}));
 $('#mbSportDate')?.addEventListener('change',e=>{madbetSportState.date=e.target.value;madbetSportState.mode='featured';madbetSportState.page=1;loadMadBetSports();});$('#mbSportLeague')?.addEventListener('change',e=>{madbetSportState.league=e.target.value;madbetSportState.page=1;loadMadBetSports();});$('#mbSportRefresh')?.addEventListener('click',()=>loadMadBetSports(true));
 c.addEventListener('click',e=>{const card=e.target.closest('[data-sport-fixture]');if(card&&Number(card.dataset.sportFixture))openMadBetFixture(Number(card.dataset.sportFixture));const pg=e.target.closest('[data-sport-page]');if(pg){madbetSportState.page=Number(pg.dataset.sportPage);renderMadBetSportCards();}});
 c.querySelector('[data-sport-mode="featured"]')?.classList.add('active');loadMadBetLeagues();loadMadBetSports();}
async function loadMadBetLeagues(){try{const d=await sportApi('/leagues?current=true');madbetSportState.leagues=d.leagues||[];const sel=$('#mbSportLeague');if(!sel)return;sel.innerHTML='<option value="">Toutes les compétitions</option>'+madbetSportState.leagues.map(x=>`<option value="${x.league.id}">${sportEscape(x.league.name)} · ${sportEscape(x.country?.name||'')}</option>`).join('');}catch(e){const n=$('#mbSportCount');if(n)n.textContent='Catalogue compétitions indisponible : '+e.message;}}
async function loadMadBetSports(force=false){const box=$('#mbSportMatches');if(!box)return;box.innerHTML='<div class="mb-sport-loading">Chargement des rencontres officielles…</div>';try{let d;if(madbetSportState.mode==='live')d=await sportApi('/live');else d=await sportApi(`/fixtures?date=${encodeURIComponent(madbetSportState.date)}${madbetSportState.league?`&league=${encodeURIComponent(madbetSportState.league)}`:''}`);let rows=d.fixtures||[];if(madbetSportState.mode==='upcoming')rows=rows.filter(x=>x.fixture?.status?.short==='NS');if(madbetSportState.mode==='finished')rows=rows.filter(x=>['FT','AET','PEN'].includes(x.fixture?.status?.short));if(madbetSportState.mode==='live')rows=rows.filter(x=>x.fixture?.status?.elapsed!=null);madbetSportState.fixtures=rows;madbetSportState.page=1;renderMadBetSportCards();}catch(e){box.innerHTML=`<div class="mb-sport-empty"><b>Données sportives momentanément indisponibles</b><p>${sportEscape(e.message)}</p><button type="button" id="mbSportRetry">Réessayer</button></div>`;$('#mbSportRetry')?.addEventListener('click',()=>loadMadBetSports(true));}}
function renderMadBetSportCards(){const box=$('#mbSportMatches'),count=$('#mbSportCount'),pager=$('#mbSportPagination');if(!box)return;const rows=madbetSportState.fixtures,total=rows.length,pages=Math.max(1,Math.ceil(total/madbetSportState.perPage));madbetSportState.page=Math.min(madbetSportState.page,pages);const from=(madbetSportState.page-1)*madbetSportState.perPage;const pageRows=rows.slice(from,from+madbetSportState.perPage);if(count)count.textContent=`${total} rencontre(s) disponible(s)`;box.innerHTML=pageRows.length?pageRows.map(sportMatchCard).join(''):`<div class="mb-sport-empty"><b>Aucun match pour ce filtre</b><p>Essayez une autre date ou compétition.</p></div>`;if(pager)pager.innerHTML=pages>1?`<button data-sport-page="${Math.max(1,madbetSportState.page-1)}" ${madbetSportState.page===1?'disabled':''}>‹</button><span>Page ${madbetSportState.page} / ${pages}</span><button data-sport-page="${Math.min(pages,madbetSportState.page+1)}" ${madbetSportState.page===pages?'disabled':''}>›</button>`:'';}
async function openMadBetFixture(id){const c=$('#categoryDetailContent');if(!c)return;c.innerHTML='<div class="mb-sport-loading">Chargement des détails et statistiques…</div>';try{const [d,s,ev,ln,od]=await Promise.all([sportApi(`/fixtures/${id}`),sportApi(`/fixtures/${id}/statistics`),sportApi(`/fixtures/${id}/events`).catch(()=>({response:[]})),sportApi(`/fixtures/lineups?fixture=${id}`).catch(()=>({response:[]})),sportApi(`/fixtures/${id}/odds`).catch(()=>({response:[],unavailable:true}))]);const f=d.fixture;if(!f){c.innerHTML='<p>Rencontre introuvable.</p>';return;}const stats=s.statistics||[];const statRows=stats.length?stats[0].statistics.map((x,i)=>{const other=stats[1]?.statistics?.[i];return `<div class="mb-stat-row"><span>${sportEscape(x.type)}</span><b>${sportEscape(x.value??'–')}</b><b>${sportEscape(other?.value??'–')}</b></div>`;}).join(''):'<p class="mb-sport-provider">Aucune statistique détaillée fournie pour cette rencontre pour le moment.</p>';const oddsRows=(od.response||[]).flatMap(book=>((book.bookmakers||[]).flatMap(bm=>(bm.bets||[]).map(bet=>({bookmaker:bm.name,market:bet.name,values:bet.values||[]}))))).filter(x=>x.values.length).slice(0,12);const oddsMarkup=oddsRows.length?`<div class="mb-sport-odds-grid">${oddsRows.map(row=>`<article class="mb-sport-odds-card"><small>${sportEscape(row.bookmaker)}</small><b>${sportEscape(row.market)}</b><div>${row.values.slice(0,8).map(v=>`<span><em>${sportEscape(v.value)}</em><strong>${sportEscape(v.odd)}</strong></span>`).join('')}</div></article>`).join('')}</div>`:`<div class="mb-sport-odds-empty"><b>Cotes indisponibles pour cette rencontre</b><p>Le fournisseur n’a pas encore publié de cotes pour ce match, ou votre formule API-Football ne couvre pas ce marché. Aucune cote estimée n’est affichée.</p></div>`;c.innerHTML=`<section class="mb-sport-page"><button class="mb-sport-back" type="button" id="mbSportDetailBack">← Retour aux matchs</button><header class="mb-sport-hero"><div><small>${sportEscape(f.league?.name||'Compétition')} · ${sportEscape(f.league?.round||'')}</small><h1>Détails du match</h1><p>${sportEscape(sportDateLabel(f.fixture?.date))}</p></div></header><article class="mb-sport-detail-card"><div class="mb-sport-detail-team"><img src="${sportEscape(f.teams?.home?.logo||'')}" alt=""><b>${sportEscape(f.teams?.home?.name||'Domicile')}</b></div><strong class="mb-sport-detail-score">${f.goals?.home??'–'} : ${f.goals?.away??'–'}</strong><div class="mb-sport-detail-team"><img src="${sportEscape(f.teams?.away?.logo||'')}" alt=""><b>${sportEscape(f.teams?.away?.name||'Extérieur')}</b></div></article><h2 class="mb-sport-section-title">Cotes des bookmakers</h2>${oddsMarkup}<p class="mb-sport-provider">Cotes réelles transmises par API-Football lorsqu’elles sont disponibles. Elles peuvent évoluer et ne constituent pas encore une validation de pari.</p><h2 class="mb-sport-section-title">Statistiques du match</h2><div class="mb-stat-head"><span>${sportEscape(f.teams?.home?.name||'Domicile')}</span><span>Indicateur</span><span>${sportEscape(f.teams?.away?.name||'Extérieur')}</span></div><div class="mb-sport-stats">${statRows}</div><p class="mb-sport-provider">Statistiques officielles disponibles selon la couverture de la compétition et l’état du match.</p><h2 class="mb-sport-section-title">Événements</h2><div class="mb-sport-stats">${(ev.response||[]).length?(ev.response||[]).map(x=>`<div class="mb-stat-row"><span>${sportEscape(x.time?.elapsed??'')}</span><b>${sportEscape(x.team?.name||'')}</b><b>${sportEscape(x.type||'')} · ${sportEscape(x.detail||'')}</b></div>`).join(''):'<p class="mb-sport-provider">Aucun événement détaillé disponible.</p>'}</div><h2 class="mb-sport-section-title">Compositions</h2><div class="mb-sport-stats">${(ln.response||[]).length?(ln.response||[]).map(x=>`<div class="mb-stat-row"><span>${sportEscape(x.team?.name||'')}</span><b>${sportEscape(x.formation||'')}</b><b>${sportEscape(x.coach?.name||'')}</b></div>`).join(''):'<p class="mb-sport-provider">Compositions non encore publiées par le fournisseur.</p>'}</div></section>`;$('#mbSportDetailBack')?.addEventListener('click',()=>{renderSportShell();});}catch(e){c.innerHTML=`<div class="mb-sport-empty"><b>Impossible de charger les détails</b><p>${sportEscape(e.message)}</p><button id="mbSportDetailBack" type="button">Retour</button></div>`;$('#mbSportDetailBack')?.addEventListener('click',renderSportShell);}}
async function renderMadBetBasketball() {
  const c = $('#categoryDetailContent');
  if (!c) return;
  const date = madbetSportState.date;
  c.innerHTML = `<section class="mb-sport-page"><header class="mb-sport-hero"><div><small>MADBET · NBA LIVE</small><h1>Basketball</h1><p>Calendrier, scores et détails des rencontres NBA.</p></div><span class="mb-sport-mark">🏀</span></header><div class="mb-sport-filters"><label>Date<input id="mbNbaDate" type="date" value="${sportEscape(date)}"></label><button type="button" id="mbNbaRefresh">↻ Actualiser</button></div><div id="mbNbaMatches" class="mb-sport-matches"><div class="mb-sport-loading">Chargement NBA…</div></div><p class="mb-sport-provider">Source : BallDontLie. Les statistiques détaillées des joueurs et box scores avancés nécessitent une formule payante.</p></section>`;
  const load = async () => {
    const box = $('#mbNbaMatches');
    if (!box) return;
    box.innerHTML = '<div class="mb-sport-loading">Chargement NBA…</div>';
    try {
      const d = await fetch(`${API}/sport/basketball/games?date=${encodeURIComponent($('#mbNbaDate')?.value || date)}`).then(async response => {
        const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Erreur BallDontLie'); return data;
      });
      const games = d.games || [];
      box.innerHTML = games.length ? games.map(g => {
        const away = g.visitor_team?.full_name || g.visitor_team?.name || 'Away';
        const home = g.home_team?.full_name || g.home_team?.name || 'Home';
        return `<button class="mb-sport-match" type="button" data-nba-game="${Number(g.id)}"><div class="mb-sport-match-meta"><span>NBA · ${sportEscape(g.status_state || g.status || '')}</span><span>${sportEscape(g.datetime ? sportDateLabel(g.datetime) : g.date || '')}</span></div><div class="mb-sport-teams"><span class="mb-sport-team"><b>${sportEscape(away)}</b></span><strong class="mb-sport-score">${g.visitor_team_score ?? '–'} : ${g.home_team_score ?? '–'}</strong><span class="mb-sport-team away"><b>${sportEscape(home)}</b></span></div><div class="mb-sport-match-foot"><span>${g.period ? `Période ${g.period}` : ''}</span><span>Détails & scores par quart-temps ›</span></div></button>`;
      }).join('') : '<div class="mb-sport-empty"><b>Aucun match NBA pour cette date</b><p>Choisissez une autre date.</p></div>';
    } catch (e) {
      box.innerHTML = `<div class="mb-sport-empty"><b>NBA indisponible</b><p>${sportEscape(e.message)}</p><small>Vérifiez BALLDONTLIE_API_KEY dans Render.</small></div>`;
    }
  };
  $('#mbNbaDate')?.addEventListener('change', load);
  $('#mbNbaRefresh')?.addEventListener('click', load);
  c.onclick = async event => {
    const button = event.target.closest('[data-nba-game]');
    if (!button) return;
    const id = button.dataset.nbaGame;
    c.innerHTML = '<div class="mb-sport-loading">Chargement du match…</div>';
    try {
      const result = await fetch(`${API}/sport/basketball/games/${id}`).then(async response => {
        const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Erreur API'); return data;
      });
      const g = result.game;
      const periods = [['Q1','q1'],['Q2','q2'],['Q3','q3'],['Q4','q4'],['OT1','ot1'],['OT2','ot2'],['OT3','ot3']].filter(([,k]) => g[`home_${k}`] != null || g[`visitor_${k}`] != null);
      const periodRows = periods.map(([label,k]) => `<div class="mb-stat-row"><span>${label}</span><b>${g[`visitor_${k}`] ?? '–'}</b><b>${g[`home_${k}`] ?? '–'}</b></div>`).join('');
      c.innerHTML = `<section class="mb-sport-page"><button type="button" class="mb-sport-back" id="mbNbaBack">← Retour aux matchs</button><header class="mb-sport-hero"><div><small>NBA · ${sportEscape(g.status_state || g.status || '')}</small><h1>Détails du match</h1><p>${sportEscape(g.datetime ? sportDateLabel(g.datetime) : g.date || '')}</p></div></header><article class="mb-sport-detail-card"><div class="mb-sport-detail-team"><b>${sportEscape(g.visitor_team?.full_name || g.visitor_team?.name || '')}</b></div><strong class="mb-sport-detail-score">${g.visitor_team_score ?? '–'} : ${g.home_team_score ?? '–'}</strong><div class="mb-sport-detail-team"><b>${sportEscape(g.home_team?.full_name || g.home_team?.name || '')}</b></div></article><h2 class="mb-sport-section-title">Score par période</h2><div class="mb-sport-stats">${periodRows || '<p>Scores par quart-temps indisponibles.</p>'}</div><h2 class="mb-sport-section-title">Statistiques avancées</h2><p class="mb-sport-provider">${sportEscape(result.statistics?.reason || 'Les données détaillées ne sont pas incluses dans le forfait actuel.')}</p></section>`;
      $('#mbNbaBack')?.addEventListener('click', renderMadBetBasketball);
    } catch (error) {
      c.innerHTML = `<div class="mb-sport-empty">${sportEscape(error.message)}<button id="mbNbaBack">Retour</button></div>`;
      $('#mbNbaBack')?.addEventListener('click', renderMadBetBasketball);
    }
  };
  await load();
}
document.querySelectorAll('[data-menu-sport]').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('[data-menu-sport]').forEach(item=>{const active=item===button;item.classList.toggle('active',active);item.setAttribute('aria-pressed',String(active));});const key=button.dataset.menuSport;if(key==='featured'){document.querySelector('.menu-directory')?.scrollIntoView({behavior:'smooth',block:'start'});return;}if(key==='basketball'){window.MADBET_ROUTE_OVERRIDE='/sports/basketball';showView('category');renderMadBetBasketball();return;}madbetSportState.mode=key==='live'?'live':'featured';madbetSportState.sport='football';madbetSportState.page=1;window.MADBET_ROUTE_OVERRIDE='/sports/football';renderSportShell();showView('category');}));
document.querySelectorAll('[data-menu-category]').forEach(button => button.addEventListener('click', () => {
  const oldBack=document.querySelector('.category-detail-page > [data-back-menu]'); if(oldBack) oldBack.hidden=false;
  const key=button.dataset.menuCategory;
  if (key==='casino') { showView('games'); return; }
  if (key==='sports') { madbetSportState.mode='featured'; madbetSportState.sport='football'; renderSportShell(); window.MADBET_ROUTE_OVERRIDE='/sports'; showView('category'); return; }
  const data=menuCategoryContent[key]; if (!data) return;
  const content=$('#categoryDetailContent');
  content.innerHTML=`<div class="category-detail-hero"><span>${data.icon}</span><p class="eyebrow">RUBRIQUE</p><h1>${data.title}</h1><p>${data.subtitle}</p></div><div class="category-detail-list">${data.cards.map((card,i)=>`<article class="category-detail-card"><span>${data.icon}</span><div><b>${card[0]}</b><small>${card[1]}</small></div><strong>→</strong></article>`).join('')}</div><div class="category-provider-note">Cette rubrique est accessible. Les événements, résultats et services en direct seront affichés après connexion des fournisseurs officiels correspondants.</div>`;
  showView('category');
}));
document.querySelectorAll('[data-back-menu]').forEach(button=>button.addEventListener('click',()=>showView('menu')));
document.querySelectorAll('[data-menu-competition]').forEach(button=>button.addEventListener('click',()=>{const name=button.dataset.menuCompetition||'Compétition';const content=$('#categoryDetailContent');if(!content)return;content.innerHTML=`<div class="category-detail-hero"><span>🏆</span><p class="eyebrow">COMPÉTITION · MADBET</p><h1>${name}</h1><p>Informations et rencontres de la compétition.</p></div><div class="category-provider-note"><b>Données non encore disponibles</b><p>Le calendrier, les cotes et les résultats de cette compétition apparaîtront après activation du fournisseur sportif officiel.</p></div>`;showView('category');}));
const madbetInfoPages = {
 faq: {path:'/faq', icon:'❔', kicker:'CENTRE D’ASSISTANCE', title:'Questions fréquentes', subtitle:'Toutes les informations utiles pour utiliser MadBet en toute confiance.', accent:'gold', sections:[
  ['Compte & inscription',[
   ['Comment créer un compte MadBet ?','Ouvrez la page d’inscription, renseignez les informations demandées, choisissez un mot de passe sécurisé, confirmez votre majorité et suivez les étapes de validation affichées.'],
   ['Comment me connecter ?','Sélectionnez Connexion puis saisissez l’adresse e-mail et le mot de passe associés à votre compte.'],
   ['J’ai oublié mon mot de passe.','Utilisez « Mot de passe oublié » si cette option est disponible sur l’écran de connexion. Suivez le lien ou les instructions reçues par e-mail.'],
   ['Puis-je créer plusieurs comptes ?','Un compte personnel par utilisateur est la règle. Les comptes multiples destinés à contourner les contrôles ou les limites peuvent être suspendus après vérification.'],
   ['Comment protéger mon compte ?','Choisissez un mot de passe unique, ne le partagez pas, protégez votre téléphone et déconnectez-vous des appareils qui ne vous appartiennent pas.']]],
  ['Dépôts, retraits & portefeuille',[
   ['Quelle devise utilise MadBet ?','Le portefeuille MadBet est affiché en Ariary malgache (MGA).'],
   ['Comment effectuer un dépôt ?','Ouvrez la rubrique Compte ou Portefeuille, choisissez un moyen de paiement effectivement disponible, indiquez le montant et suivez les instructions affichées.'],
   ['Pourquoi mon dépôt n’apparaît-il pas ?','Une confirmation du prestataire ou une vérification peut être nécessaire. Gardez la référence de transaction et contactez le support si le solde ne se met pas à jour.'],
   ['Comment demander un retrait ?','Accédez à Retrait, choisissez un moyen disponible, indiquez le montant et confirmez les informations demandées. Les demandes peuvent faire l’objet de contrôles.'],
   ['Pourquoi mon retrait est-il en attente ?','La transaction peut être en cours de traitement ou de vérification. Consultez son statut et contactez le support avec sa référence.']]],
  ['Jeux & paris sportifs',[
   ['Quels jeux sont proposés ?','Consultez la rubrique Jeux pour voir les jeux actuellement accessibles. La disponibilité peut évoluer selon les mises à jour et les fournisseurs connectés.'],
   ['Comment placer un pari sportif ?','Ouvrez Sports, choisissez une compétition et un match, sélectionnez un marché et une cote, ajoutez-la au coupon, vérifiez la mise et confirmez. Le pari n’est accepté que lorsque le système affiche sa confirmation.'],
   ['Où retrouver mes tickets ?','Consultez la rubrique Mes paris ou l’historique correspondant dans votre espace compte.'],
   ['Que signifie « en attente » ?','Le résultat de l’événement ou le règlement du marché n’a pas encore été finalisé.'],
   ['Un match est annulé : que devient mon pari ?','Le traitement dépend du marché et des règles de règlement applicables. Les sélections annulées peuvent être déclarées nulles ou remboursées selon ces règles.']]],
  ['Cotes, gains & assistance',[
   ['Comment calculer un gain potentiel ?','Pour un pari simple, le gain brut potentiel est égal à la mise multipliée par la cote. Pour un combiné, la mise est multipliée par le produit des cotes des sélections.'],
   ['Un pari confirmé peut-il être modifié ?','En règle générale, un ticket confirmé ne peut plus être modifié. Consultez les règles spécifiques du marché et du service.'],
   ['Comment contacter MadBet ?','Écrivez à madbet.mg@gmail.com ou utilisez les coordonnées de contact affichées dans votre application.'],
   ['Que transmettre au support ?','Indiquez votre identifiant, la référence du ticket ou de la transaction, la date et l’heure, ainsi qu’une description et une capture d’écran si utile. Ne transmettez jamais votre mot de passe ni un code secret.']]]
 ]},
 responsible: {path:'/jeu-responsable', icon:'🛡️', kicker:'PROTECTION DES JOUEURS', title:'Jeu responsable', subtitle:'Le jeu doit rester un divertissement. Gardez le contrôle de votre temps et de votre budget.', accent:'green', sections:[
  ['Notre engagement', [['Le jeu doit-il être une source de revenus ?','Non. Les jeux et paris comportent un risque de perte. Ils ne constituent ni un revenu garanti, ni une solution aux difficultés financières. MadBet encourage une pratique mesurée et responsable.']]],
  ['Les bons réflexes', [['Comment jouer de manière responsable ?','Fixez un budget avant de commencer et ne le dépassez jamais. Définissez une durée de session, faites des pauses, ne jouez qu’avec de l’argent disponible après vos dépenses essentielles et acceptez qu’une perte puisse arriver.'],['Dois-je essayer de récupérer mes pertes ?','Non. Ne cherchez jamais à récupérer une perte en augmentant vos mises ou en empruntant de l’argent. Arrêtez votre session et prenez du recul.'],['Puis-je jouer sous pression ou sous influence ?','Évitez de jouer lorsque vous êtes stressé, en colère, fatigué ou sous l’influence de l’alcool ou de substances.']]],
  ['Reconnaître les signaux d’alerte', [['Quels comportements doivent m’alerter ?','Dépenser plus que prévu, cacher son activité, emprunter pour jouer, négliger ses proches ou ses obligations, jouer plus longtemps que prévu ou ressentir une forte anxiété lorsqu’on ne joue pas sont des signaux à prendre au sérieux.'],['Que faire si je perds le contrôle ?','Interrompez le jeu, parlez à une personne de confiance et demandez de l’aide à un professionnel ou à un service d’accompagnement compétent.']]],
  ['Protection des mineurs', [['Les mineurs peuvent-ils utiliser MadBet ?','Non. Les services de jeux d’argent sont réservés aux personnes ayant atteint l’âge légal applicable. Ne partagez jamais votre compte avec un mineur et protégez vos appareils et moyens de paiement.']]],
  ['Limites & pause', [['Quels outils de protection sont disponibles ?','Lorsqu’ils sont proposés dans votre espace, utilisez les limites de dépôt, de mise ou de temps, la pause temporaire et l’auto-exclusion. Si un outil n’apparaît pas dans votre compte, contactez le support pour connaître les possibilités réellement disponibles.'],['L’auto-exclusion est-elle immédiate ?','Les modalités, la durée et les effets dépendent de l’outil et des conditions applicables. Vérifiez la confirmation affichée par MadBet et conservez-la.']]],
  ['Confidentialité & aide', [['Mes informations sont-elles protégées ?','MadBet traite les informations personnelles selon sa politique de confidentialité et les règles applicables. Ne communiquez jamais vos identifiants à un tiers.'],['Comment demander de l’aide ?','Contactez madbet.mg@gmail.com ou utilisez le canal d’assistance officiel. En cas de difficulté importante, recherchez également un accompagnement spécialisé près de chez vous.']]]
 ]},
 sportsrules: {path:'/regles-paris-sportifs', icon:'📜', kicker:'RÈGLEMENT SPORTIF', title:'Règles des paris sportifs', subtitle:'Conditions générales de sélection, validation et règlement des paris proposés sur MadBet.', accent:'blue', sections:[
  ['1. Objet & accès', [['À quoi servent ces règles ?','Elles décrivent les principes applicables aux paris sportifs proposés sur MadBet. Elles complètent les conditions générales et les règles propres à chaque marché. En cas de différence, les règles spécifiques du marché et les conditions contractuelles applicables doivent être consultées.'],['Qui peut parier ?','L’utilisateur doit disposer d’un compte valide, avoir atteint l’âge légal applicable, utiliser son compte personnel et respecter les conditions de la plateforme. Des contrôles de sécurité ou d’identité peuvent être requis.']]],
  ['2. Sports & événements', [['Quels sports sont concernés ?','Les sports et compétitions proposés sont ceux effectivement affichés dans l’interface, notamment le football et le basketball/NBA lorsque les marchés correspondants sont disponibles. La liste dépend des fournisseurs et de la couverture des événements.'],['Les données en direct sont-elles garanties ?','Non. Les calendriers, scores, statistiques et marchés dépendent des fournisseurs de données. Un flux peut être retardé, interrompu ou indisponible.']]],
  ['3. Types de paris', [['Pari simple','Un seul pronostic est sélectionné sur un marché.'],['Pari combiné','Plusieurs sélections sont réunies dans un ticket. Le règlement suit les règles du combiné et le traitement des sélections annulées ou remboursées.'],['Résultat final','Pronostic sur le résultat d’une rencontre selon la période indiquée par le marché.'],['Double chance','Sélection de deux résultats possibles parmi les choix proposés.'],['Plus/Moins','Pronostic sur un total de buts, points ou autre statistique, au-dessus ou en dessous d’une ligne indiquée.'],['Handicap','Un avantage ou désavantage est appliqué selon la ligne de handicap affichée. Le résultat est calculé conformément au type de handicap.'],['Paris en direct','Les marchés live sont proposés uniquement lorsqu’ils sont activés. Les cotes peuvent évoluer rapidement et être suspendues pendant une rencontre.']]],
  ['4. Cotes & calcul des gains', [['Que représente une cote ?','La cote est le coefficient utilisé pour calculer le gain potentiel. La cote applicable est celle acceptée lors de la confirmation du ticket, sous réserve des règles de validation affichées.'],['Comment calculer un pari simple ?','Gain brut potentiel = mise × cote. Exemple : 1 000 MGA × 2,00 = 2 000 MGA.'],['Comment calculer un combiné ?','Cote combinée = produit des cotes sélectionnées. Gain brut potentiel = mise × cote combinée. Exemple : 2 000 MGA × 1,50 × 2,00 = 6 000 MGA. Le gain net correspond au gain brut diminué de la mise, avant toute déduction applicable qui doit être annoncée.'],['Les cotes peuvent-elles changer ?','Oui. Elles peuvent évoluer avant validation. Vérifiez les sélections, la cote et le montant affichés juste avant de confirmer.']]],
  ['5. Validation & ticket', [['Quand un pari est-il accepté ?','Uniquement lorsque le système confirme son enregistrement et affiche un ticket ou une référence. Un coupon préparé mais non confirmé ne constitue pas un pari accepté.'],['Puis-je modifier un ticket ?','Après acceptation, un ticket ne peut généralement plus être modifié ou annulé, sauf fonctionnalité explicitement proposée et autorisée par les règles applicables.'],['Quelles informations figurent sur un ticket ?','Selon le marché : référence, date et heure, événement, sélection, cote, mise, gain potentiel et statut. Conservez la référence pour toute réclamation.']]],
  ['6. Résultats & règlement', [['Quelles sources déterminent le résultat ?','Les résultats sont traités à partir des sources officielles et des fournisseurs de données utilisés par MadBet. Les marchés sont réglés selon leur description, leur période et leurs règles spécifiques.'],['Comment sont traités les marchés football ?','La période prise en compte — temps réglementaire, prolongations ou autre — est celle indiquée dans le marché. Ne supposez pas qu’une période supplémentaire est incluse si elle n’est pas précisée.'],['Quels marchés NBA peuvent être proposés ?','Selon disponibilité : vainqueur, total de points, handicap, quart-temps ou statistiques individuelles. Chaque marché suit sa description et sa période de règlement.'],['Quand un pari est-il réglé ?','Après disponibilité et validation des informations nécessaires au règlement. Un ticket peut rester en attente jusqu’à la confirmation du résultat.']]],
  ['7. Matchs reportés, suspendus ou annulés', [['Que se passe-t-il si un match est reporté ou annulé ?','Le traitement dépend du marché, de la période et des règles spécifiques. Une sélection impossible à déterminer peut être déclarée nulle ou remboursée selon les conditions applicables. Dans un combiné, les autres sélections restent soumises à leur propre règlement.'],['Que se passe-t-il si un match est interrompu ?','Le règlement suit les dispositions du marché concerné et les informations officielles disponibles.']]],
  ['8. Erreurs, fraude & réclamations', [['Que se passe-t-il en cas d’erreur technique ou de cote manifestement incorrecte ?','MadBet peut examiner le ticket et les données de transaction. Toute correction ou annulation doit être motivée et respecter les conditions applicables et la réglementation.'],['Quels comportements sont interdits ?','La fraude, la manipulation d’événements, l’exploitation abusive de failles, l’utilisation de faux comptes et toute activité interdite par la loi ou les conditions de MadBet.'],['Comment contester un ticket ?','Contactez madbet.mg@gmail.com en fournissant la référence du ticket, l’événement, la date et l’heure, ainsi qu’une explication précise. Ne communiquez jamais votre mot de passe ou vos codes confidentiels.']]],
  ['9. Dispositions finales', [['Où consulter les mises à jour ?','Les règles peuvent être actualisées. La version publiée sur la plateforme et les conditions en vigueur au moment concerné doivent être consultées. Les règles ne remplacent pas les exigences légales applicables.']]]
 ]}
};
function renderMadBetInfo(key, pushRoute=true) {
 const page=madbetInfoPages[key]; const root=document.getElementById('madbetInfoContent'); if(!page||!root)return;
 root.innerHTML=`<header class="mb-info-top"><button type="button" class="mb-info-back" id="mbInfoBack">← Retour aux Jeux</button><div class="mb-info-brand"><span>♛</span><b>MADBET <i>PREMIUM</i></b><small>CENTRE D’INFORMATION</small></div></header><section class="mb-info-hero mb-info-${page.accent}"><div class="mb-info-hero-icon">${page.icon}</div><p>${page.kicker}</p><h1>${page.title}</h1><div class="mb-info-rule"></div><h2>${page.subtitle}</h2><span class="mb-info-hero-glow"></span></section><div class="mb-info-content">${page.sections.map((section,i)=>`<section class="mb-info-section"><header><span>${String(i+1).padStart(2,'0')}</span><h2>${section[0]}</h2></header><div class="mb-info-qa">${section[1].map((item,j)=>`<details class="mb-info-item"><summary><span>${item[0]}</span><b>＋</b></summary><p>${item[1]}</p></details>`).join('')}</div></section>`).join('')}<footer class="mb-info-footer"><b>MADBET · INFORMATIONS OFFICIELLES</b><p>Pour toute question relative à votre compte ou à un ticket, contactez madbet.mg@gmail.com. Jouez avec modération.</p><small>Contenu informatif — les conditions contractuelles et la réglementation applicables prévalent.</small></footer></div>`;
 document.getElementById('mbInfoBack')?.addEventListener('click',()=>showView('menu'));
 if(pushRoute){window.MADBET_ROUTE_OVERRIDE=page.path;showView('info');} else {document.querySelectorAll('[data-view]').forEach(el=>{el.hidden=el.dataset.view!=='info';el.setAttribute('aria-hidden',String(el.hidden));});document.body.classList.remove('casino-view');if(document.getElementById('bottomNav'))document.getElementById('bottomNav').hidden=false;}
}
document.querySelectorAll('[data-casino-info]').forEach(button=>button.addEventListener('click',()=>renderMadBetInfo(button.dataset.casinoInfo)));

// Deep links MadBet : URL unique pour chaque écran et restauration avec précédent/suivant.
function madbetOpenRoute(path, replace=false) {
 const clean=(path||'/').replace(/\/+$/,'')||'/';
 const infoKey=Object.keys(madbetInfoPages).find(k=>madbetInfoPages[k].path===clean);
 if(infoKey){renderMadBetInfo(infoKey,false);return;}
 if(clean==='/sports/basketball'){window.MADBET_ROUTE_OVERRIDE=clean;showView('category');renderMadBetBasketball();return;}
 if(clean==='/sports'||clean==='/sports/football'){madbetSportState.mode='featured';madbetSportState.sport='football';madbetSportState.page=1;renderSportShell();window.MADBET_ROUTE_OVERRIDE=clean;showView('category');return;}
 if(clean==='/decouvrir'){showView('games');return;}
 if(clean==='/compte'){showView('profile');return;}
 if(clean==='/jeux'||clean==='/'){showView('menu');return;}
 if(clean==='/jeux/aviad-mg'){void openGuardedGame('game','aviator');return;}
 if(clean==='/jeux/jetav-mg'){void openGuardedGame('jetx','jetx');return;}
 if(replace)history.replaceState({madbetView:'menu'},'','/jeux');showView('menu');
}
window.addEventListener('popstate',()=>madbetOpenRoute(location.pathname,true));
// Directly opening a nested URL should render its matching MadBet screen after startup.
if(location.pathname!=='/' && location.pathname!=='/jeux') window.addEventListener('load',()=>madbetOpenRoute(location.pathname,true),{once:true});

// Rubrique Découvrir : chaque action ouvre un contenu ou une destination réelle.
document.querySelectorAll('[data-open-contact]').forEach(button => button.addEventListener('click', () => document.getElementById('contactDialog')?.showModal()));
document.getElementById('contactClose')?.addEventListener('click', () => document.getElementById('contactDialog')?.close());
document.getElementById('contactDialog')?.addEventListener('click', event => { if (event.target.id === 'contactDialog') event.currentTarget.close(); });
document.querySelectorAll('[data-discover-panel]').forEach(button => button.addEventListener('click', () => {
  const panel=document.getElementById('discoverDynamicPanel'); if(!panel)return;
  const content={
    news:['Nouveautés MadBet','Les annonces et nouveautés officielles seront publiées dans cet espace. Revenez consulter cette rubrique pour découvrir les prochaines mises à jour.'],
    responsible:['Jeu responsable','Fixez un budget et une durée de jeu, ne cherchez jamais à récupérer vos pertes et interrompez votre session si le jeu devient difficile à contrôler. MadBet est réservé aux personnes majeures.'],
    about:['À propos de MadBet','MadBet est une plateforme de divertissement en ligne. Version 3.2.58. Utilisez les rubriques Jeux et Compte pour accéder aux jeux, aux dépôts, aux retraits et au suivi de vos opérations.']
  }[button.dataset.discoverPanel];
  if(!content)return;
  panel.innerHTML=`<button type="button" class="discover-panel-close" aria-label="Fermer">×</button><h2>${content[0]}</h2><p>${content[1]}</p>`;
  panel.hidden=false; panel.classList.add('is-open'); document.body.classList.add('discover-subpage-open');
  panel.querySelector('button').addEventListener('click',()=>{panel.hidden=true;panel.classList.remove('is-open');document.body.classList.remove('discover-subpage-open');});
  panel.scrollIntoView({behavior:'smooth',block:'nearest'});
}));

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const panel = document.getElementById('discoverDynamicPanel');
  if (panel && !panel.hidden) { panel.hidden = true; panel.classList.remove('is-open'); document.body.classList.remove('discover-subpage-open'); }
});

// Navigation principale et accès rapides.
document.querySelectorAll('[data-bottom]').forEach(button => button.addEventListener('click', () => {
  const target = button.dataset.bottom;
  if (target === 'game') { void openGuardedGame('game','aviator'); return; }
  showView(target);
  if (target === 'profile') { loadDemoWallet(); }
}));
$('#walletShortcut').addEventListener('click', () => { showView('profile'); loadDemoWallet(); setProfileTab('deposit'); });

function madbetDialog({title='Confirmation',message='',confirmLabel='Confirmer',cancelLabel='Annuler',tone='gold',input=false,placeholder='',initialValue=''}={}) {
  return new Promise(resolve=>{
    const overlay=document.createElement('div');overlay.className='mb-dialog-backdrop';overlay.setAttribute('role','presentation');
    const panel=document.createElement('section');panel.className='mb-dialog-card';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','mbDialogTitle');
    panel.innerHTML=`<div class="mb-dialog-emblem">♛</div><small class="mb-dialog-kicker">MADBET · ESPACE SÉCURISÉ</small><h2 id="mbDialogTitle"></h2><p class="mb-dialog-message"></p>${input?'<label class="mb-dialog-input-label">Note ou motif<textarea class="mb-dialog-input" rows="3" maxlength="500"></textarea></label>':''}<div class="mb-dialog-actions"><button type="button" class="mb-dialog-cancel"></button><button type="button" class="mb-dialog-confirm"></button></div>`;
    panel.querySelector('h2').textContent=title;panel.querySelector('.mb-dialog-message').textContent=message;
    panel.querySelector('.mb-dialog-cancel').textContent=cancelLabel;panel.querySelector('.mb-dialog-confirm').textContent=confirmLabel;
    panel.querySelector('.mb-dialog-confirm').classList.toggle('is-danger',tone==='danger');
    const field=panel.querySelector('.mb-dialog-input');if(field){field.placeholder=placeholder;field.value=initialValue;}
    const finish=value=>{overlay.remove();document.removeEventListener('keydown',onKey);resolve(value);};
    const onKey=e=>{if(e.key==='Escape')finish(input?null:false);if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&input)finish(field.value);};
    panel.querySelector('.mb-dialog-cancel').addEventListener('click',()=>finish(input?null:false));
    panel.querySelector('.mb-dialog-confirm').addEventListener('click',()=>finish(input?field.value:true));
    overlay.addEventListener('click',e=>{if(e.target===overlay)finish(input?null:false);});overlay.append(panel);document.body.append(overlay);document.addEventListener('keydown',onKey);
    (field||panel.querySelector('.mb-dialog-confirm')).focus();
  });
}
window.madbetDialog = madbetDialog;
$('#profileLogout')?.addEventListener('click', async () => {
  const confirmed = await madbetDialog({title:'Déconnexion',message:'Voulez-vous fermer votre session MadBet sur cet appareil ?',confirmLabel:'Se déconnecter'});
  if (!confirmed) return;
  await logout();
});
$('#adminBack').addEventListener('click', () => showView('menu'));

function adminNode(tag, className, text) {
  const node=document.createElement(tag);
  if(className) node.className=className;
  if(text!==undefined) node.textContent=String(text);
  return node;
}
function renderAdminUsers(users) {
  const box=$('#adminUsers'); box.replaceChildren();
  $('#adminUserCount').textContent=`${users.length} compte${users.length>1?'s':''} affiché${users.length>1?'s':''}`;
  if(!users.length){box.append(adminNode('p','empty','Aucun compte correspondant.'));return;}
  users.forEach(user=>{
    const row=adminNode('article','admin-user-card');
    const top=adminNode('div','admin-user-top');
    const identity=adminNode('div','admin-user-identity');
    identity.append(adminNode('strong','',user.full_name||user.email||'Utilisateur'),adminNode('small','',user.email||'Adresse e-mail indisponible'));
    const badge=adminNode('span',`admin-badge ${user.role==='admin'?'is-admin':'is-user'}`,user.role==='admin'?'ADMIN':'UTILISATEUR');
    top.append(identity,badge); row.append(top);
    const details=adminNode('div','admin-user-meta');
    details.append(adminNode('span','',`Solde démo : ${Number(user.balance||0).toLocaleString('fr-FR')} MGA`),adminNode('span','',`Inscrit : ${user.created_at?new Date(user.created_at).toLocaleDateString('fr-FR'):'—'}`));
    const state=adminNode('span',`admin-state ${user.is_suspended?'is-suspended':'is-active'}`,user.is_suspended?'Compte suspendu':'Compte actif');
    details.append(state); row.append(details);
    const actions=adminNode('div','admin-user-actions');
    const roleButton=adminNode('button','admin-action',user.role==='admin'?'Retirer le rôle admin':'Promouvoir admin');
    roleButton.type='button'; roleButton.disabled=user.user_id===currentUser?.id;
    roleButton.addEventListener('click',()=>updateAdminUser(user,{role:user.role==='admin'?'user':'admin'}));
    const suspendButton=adminNode('button',`admin-action ${user.is_suspended?'action-restore':'action-suspend'}`,user.is_suspended?'Réactiver':'Suspendre');
    suspendButton.type='button'; suspendButton.disabled=user.user_id===currentUser?.id;
    suspendButton.addEventListener('click',()=>updateAdminUser(user,{is_suspended:!user.is_suspended}));
    actions.append(roleButton,suspendButton); row.append(actions); box.append(row);
  });
}
function renderAdminAudit(items) {
  const box=$('#adminAudit'); box.replaceChildren();
  if(!items?.length){box.append(adminNode('p','empty','Aucune action enregistrée pour le moment.'));return;}
  items.forEach(item=>{
    const row=adminNode('div','admin-audit-row');
    row.append(adminNode('strong','',item.action_label||item.action||'Action'),adminNode('small','',`${item.actor_email||'Administrateur'} · ${item.created_at?new Date(item.created_at).toLocaleString('fr-FR'):'—'}`));
    if(item.details?.target_email) row.append(adminNode('small','',`Compte concerné : ${item.details.target_email}`));
    box.append(row);
  });
}
async function updateAdminUser(user, patch) {
  if(!canOpenAdmin()) return showNotice('Accès réservé aux administrateurs.','error');
  const role=patch.role||user.role;
  const suspended=patch.is_suspended===undefined?Boolean(user.is_suspended):Boolean(patch.is_suspended);
  const action=patch.role ? (role==='admin'?'promouvoir cet utilisateur administrateur':'retirer son rôle administrateur') : (suspended?'suspendre ce compte':'réactiver ce compte');
  if(!await madbetDialog({title:'Administration du compte',message:`Confirmer : ${action} ?`,confirmLabel:'Confirmer'})) return;
  try {
    const {error}=await sb.rpc('klsbet_admin_update_user',{p_user_id:user.user_id,p_role:role,p_suspended:suspended});
    if(error) throw error;
    showNotice('Compte mis à jour.','success');
    await loadAdminOverview();
  } catch(error) { showNotice(`Modification impossible : ${error.message}`,'error'); }
}
let adminCashRequestsCache=[];
let adminCashFilter='all';
function renderAdminCashRequests(){
  const box=$('#adminCashRequests');if(!box)return;
  const query=($('#adminCashSearch')?.value||'').trim().toLocaleLowerCase('fr');
  const filtered=adminCashRequestsCache.filter(tx=>{
    const kind=tx.kind==='deposit'?'deposit':'withdrawal';
    const matchesKind=adminCashFilter==='all'||adminCashFilter===kind;
    const haystack=[tx.full_name,tx.email,tx.reference,tx.phone,tx.account_name,tx.method].filter(Boolean).join(' ').toLocaleLowerCase('fr');
    return matchesKind&&(!query||haystack.includes(query));
  });
  const count=$('#adminCashCount');if(count)count.textContent=`${filtered.length} demande${filtered.length===1?'':'s'} affichée${filtered.length===1?'':'s'} / ${adminCashRequestsCache.length}`;
  box.replaceChildren();
  if(!filtered.length){box.append(adminNode('p','empty',adminCashRequestsCache.length?'Aucune demande ne correspond au filtre.':'Aucune demande en attente.'));return;}
  filtered.forEach(tx=>{
    const row=adminNode('article','admin-cash-card');
    row.append(adminNode('strong','',`${tx.kind==='deposit'?'DÉPÔT':'RETRAIT'} · ${cashMethodLabel(tx.method)} · ${cashFormat(tx.amount)}`));
    row.append(adminNode('small','',`${tx.full_name||'Utilisateur'} · ${tx.email||''}`));
    row.append(adminNode('small','',`Réf. ${tx.reference} · ${new Date(tx.created_at).toLocaleString('fr-FR')}`));
    if(tx.phone)row.append(adminNode('small','',`Numéro : ${tx.phone} · Titulaire : ${tx.account_name||'—'}`));
    const actions=adminNode('div','admin-cash-actions');
    const approve=adminNode('button','admin-action action-restore',tx.kind==='deposit'?'Confirmer le paiement':'Confirmer le paiement du retrait');approve.type='button';
    approve.addEventListener('click',()=>reviewCashRequest(tx,'approved'));
    const reject=adminNode('button','admin-action action-suspend','Refuser');reject.type='button';
    reject.addEventListener('click',()=>reviewCashRequest(tx,'rejected'));
    actions.append(approve,reject);row.append(actions);box.append(row);
  });
}
async function loadAdminCashRequests(){
  const box=$('#adminCashRequests');if(!box||!canOpenAdmin())return;
  box.replaceChildren(adminNode('p','empty','Chargement des demandes…'));
  const {data,error}=await sb.rpc('klsbet_admin_cash_requests');
  if(error){box.replaceChildren(adminNode('p','empty',`Demandes indisponibles : ${error.message}`));return;}
  adminCashRequestsCache=Array.isArray(data)?data:[];
  renderAdminCashRequests();
}
function initAdminCashFilters(){
  const box=$('#adminCashRequests');if(!box||box.dataset.filtersReady==='true')return;
  box.dataset.filtersReady='true';
  const tools=adminNode('div','admin-cash-tools');
  const search=adminNode('input','admin-cash-search');search.id='adminCashSearch';search.type='search';search.placeholder='Rechercher nom, e-mail, référence…';search.setAttribute('aria-label','Rechercher une demande de dépôt ou retrait');
  const filters=adminNode('div','admin-cash-filter-row');filters.setAttribute('role','group');filters.setAttribute('aria-label','Filtrer les demandes');
  [['all','Toutes'],['deposit','Dépôts'],['withdrawal','Retraits']].forEach(([value,label])=>{
    const button=adminNode('button',`admin-cash-filter${value==='all'?' is-active':''}`,label);button.type='button';button.dataset.cashFilter=value;button.setAttribute('aria-pressed',String(value==='all'));
    button.addEventListener('click',()=>{adminCashFilter=value;filters.querySelectorAll('button').forEach(item=>{const active=item===button;item.classList.toggle('is-active',active);item.setAttribute('aria-pressed',String(active));});renderAdminCashRequests();});filters.append(button);
  });
  const count=adminNode('small','admin-cash-count','0 demande affichée');count.id='adminCashCount';
  tools.append(search,filters,count);box.parentNode.insertBefore(tools,box);search.addEventListener('input',renderAdminCashRequests);
}
async function reviewCashRequest(tx,decision){
  if(!canOpenAdmin())return;
  const note=await madbetDialog({title:decision==='approved'?'Validation de l’opération':'Refus de l’opération',message:decision==='approved'?'Ajoutez une note facultative après vérification du paiement ou du transfert.':'Indiquez éventuellement le motif du refus.',confirmLabel:'Continuer',cancelLabel:'Annuler',input:true,placeholder:'Note ou motif (facultatif)'});
  if(note===null)return;
  const confirmText=tx.kind==='deposit'&&decision==='approved'?'Confirmer le paiement reçu et créditer le portefeuille ?':tx.kind==='withdrawal'&&decision==='approved'?'Confirmer que le transfert de retrait a bien été effectué ?':decision==='rejected'?'Refuser la demande ? Le montant d’un retrait sera recrédité automatiquement.':'Confirmer ?';
  if(!await madbetDialog({title:'Confirmation administrateur',message:confirmText,confirmLabel:decision==='approved'?'Valider l’opération':'Confirmer le refus',tone:decision==='rejected'?'danger':'gold'}))return;
  const {error}=await sb.rpc('klsbet_admin_review_cash_request',{p_transaction_id:tx.id,p_decision:decision,p_note:note||null});
  if(error){showNotice(`Action impossible : ${error.message}`,'error');return;}
  showNotice('Demande traitée.','success');await loadAdminOverview();
}

const ADMIN_FEATURE_GAMES = [
  ['Foot Virtuel','Sports virtuels','football','Partie partagée'],
  ['JetAv MG','Crash · multiplicateur','jetx','Moteur JetAv'],
  ['AviaD MG','Crash · multiplicateur','aviator','Moteur AviaD'],
  ['SkyMe MG','Crash · multiplicateur','skyme','Moteur MadBet'],
  ['OriZ MG','Crash · multiplicateur','oriz','Moteur MadBet'],
  ['ProteX','Crash · multiplicateur','protex','Moteur MadBet'],
  ['SpliX MG','Crash · multiplicateur','splix','Moteur MadBet']
];
const ADMIN_NATIVE_GAMES = [
  ['Roulette Royale','Table','roulette'],['Blackjack 21','Table','blackjack'],['Baccarat Privé','Table','baccarat'],
  ['Plinko Drop','Instantané','plinko'],['Dice Precision','Instantané','dice'],['777 Grand Slots','Slots','777'],
  ['Fruit Palace','Slots','fruit'],['Diamond Vault','Slots','gems'],['Lucky Wheel','Chance','lucky-wheel'],
  ['Live Roulette','Live Dealer','live-roulette'],['Live Baccarat','Live Dealer','live-baccarat']
];
function renderAdminGameTables(){
  const host=$('#adminGamesTable'); if(!host)return;
  const row=(name,type,key,detail)=>`<tr><td><strong>${escapeHtml(name)}</strong><small>${escapeHtml(key)}</small></td><td>${escapeHtml(type)}</td><td>${escapeHtml(detail)}</td></tr>`;
  host.innerHTML=`<div class="admin-game-table-group"><header><div><small>JEUX MADBET</small><h3>Les 7 jeux principaux</h3></div><b>07</b></header><div class="admin-game-table-scroll"><table><thead><tr><th>Jeu</th><th>Catégorie</th><th>Moteur / accès</th></tr></thead><tbody>${ADMIN_FEATURE_GAMES.map(g=>row(...g)).join('')}</tbody></table></div></div><div class="admin-game-table-group"><header><div><small>CASINO NATIF</small><h3>Les 11 jeux du catalogue</h3></div><b>11</b></header><div class="admin-game-table-scroll"><table><thead><tr><th>Jeu</th><th>Catégorie</th><th>Accès</th></tr></thead><tbody>${ADMIN_NATIVE_GAMES.map(g=>row(g[0],g[1],g[2],g[1]==='Live Dealer'?'Fournisseur Live Dealer requis':'API MadBet')).join('')}</tbody></table></div></div>`;
}

async function loadAdminOverview(searchValue) {
  initAdminCashFilters();
  if(!canOpenAdmin()) return showNotice('Accès réservé aux administrateurs.','error');
  const feedback=$('#adminFeedback'), stats=$('#adminStats'), users=$('#adminUsers'), audit=$('#adminAudit');
  renderAdminGameTables();
  feedback.textContent='Chargement des données administrateur…'; stats.replaceChildren(); users.replaceChildren(); audit.replaceChildren();
  try {
    const search=searchValue===undefined?($('#adminSearch')?.value||'').trim():String(searchValue||'').trim();
    const [overviewResult,usersResult,auditResult]=await Promise.all([
      sb.rpc('klsbet_admin_overview'),
      sb.rpc('klsbet_admin_users',{p_search:search||null}),
      sb.rpc('klsbet_admin_audit_log')
    ]);
    if(overviewResult.error) throw overviewResult.error;
    if(usersResult.error) throw usersResult.error;
    if(auditResult.error) throw auditResult.error;
    const data=overviewResult.data||{};
    const cards=[['Comptes inscrits',data.userCount??0],['Actifs · 30 jours',data.activeCount??0],['Administrateurs',data.adminCount??0],['Comptes suspendus',data.suspendedCount??0],['Crédits démo en circulation',`${Number(data.totalDemoBalance||0).toLocaleString('fr-FR')} MGA`]];
    cards.forEach(([label,value])=>{const card=adminNode('article','admin-stat-card');card.append(adminNode('small','',label),adminNode('strong','',value));stats.append(card);});
    const usersData=usersResult.data||{};
    renderAdminUsers(Array.isArray(usersData)?usersData:(usersData.users||[]));
    renderAdminAudit(auditResult.data||[]);
    feedback.textContent='Accès administrateur confirmé · données actualisées.';
    await loadAdminCashRequests();
    await loadAdminDeletionRequests();
    await loadMadBetAds();
  } catch(error) {
    feedback.textContent=`Administration indisponible : ${error.message}. Exécutez la migration SQL Admin Console et vérifiez le rôle admin.`;
    users.replaceChildren(adminNode('p','empty','Les comptes ne peuvent pas être chargés.'));
    audit.replaceChildren(adminNode('p','empty','Le journal ne peut pas être chargé.'));
  }
}

async function loadAdminDeletionRequests(){
 const host=$('#adminDeletionRequests');if(!host||!canOpenAdmin())return;host.replaceChildren(adminNode('p','empty','Chargement…'));
 const {data,error}=await sb.rpc('madbet_admin_list_account_deletion_requests');if(error){host.replaceChildren(adminNode('p','empty',`Demandes indisponibles : ${error.message}`));return;}host.replaceChildren();
 if(!data?.length){host.append(adminNode('p','empty','Aucune demande de suppression en attente.'));return;}
 for(const item of data){const row=adminNode('article','admin-deletion-row');const info=adminNode('div','admin-deletion-info');info.append(adminNode('strong','',item.full_name||'Nom non précisé'),adminNode('small','',`${item.email} · ${item.phone||'Téléphone absent'} · ${new Date(item.requested_at).toLocaleString('fr-FR')}`));const doc=adminNode('button','admin-action','Consulter la CIN');doc.type='button';doc.addEventListener('click',async()=>{const {data:link,error:e}=await sb.storage.from('madbet-account-deletion-cin').createSignedUrl(item.cin_path,60);if(e||!link?.signedUrl){showNotice('Document CIN indisponible.','error');return;}window.open(link.signedUrl,'_blank','noopener');});const approve=adminNode('button','admin-action action-approve','Approuver');approve.type='button';approve.addEventListener('click',()=>review(item.id,'approved',approve));const reject=adminNode('button','admin-action action-suspend','Refuser');reject.type='button';reject.addEventListener('click',()=>review(item.id,'rejected',reject));row.append(info,doc,approve,reject);host.append(row);}
 async function review(id,decision,button){if(!await madbetDialog({title:decision==='approved'?'Approuver la suppression ?':'Refuser la demande ?',message:decision==='approved'?'Le compte sera supprimé définitivement et son numéro de téléphone restera réservé.':'Le compte sera débloqué et pourra se reconnecter.',confirmLabel:decision==='approved'?'Supprimer le compte':'Refuser la demande',tone:decision==='approved'?'danger':'default'}))return;button.disabled=true;const {data,error}=await sb.rpc('madbet_admin_review_account_deletion',{p_request_id:id,p_decision:decision});if(error||!data?.success){button.disabled=false;showNotice(error?.message||data?.message||'Action impossible.','error');return;}showNotice(decision==='approved'?'Compte supprimé, numéro réservé.':'Demande refusée, compte réactivé.','success');await loadAdminDeletionRequests();}
}
$('#adminDeletionRefresh')?.addEventListener('click',loadAdminDeletionRequests);

async function loadMadBetAds(){
  const list=$('#adminAdsList');if(!list||!canOpenAdmin())return;
  list.replaceChildren(adminNode('p','empty','Chargement des vidéos…'));
  const {data,error}=await sb.from('madbet_public_ads').select('id,title,storage_path,active,created_at').order('created_at',{ascending:false}).limit(30);
  if(error){list.replaceChildren(adminNode('p','empty',`Vidéos indisponibles : ${error.message}`));return;}
  list.replaceChildren();
  if(!data?.length){list.append(adminNode('p','empty','Aucune vidéo publicitaire publiée.'));return;}
  data.forEach(ad=>{
    const row=adminNode('article','admin-ad-row');
    const meta=adminNode('div','admin-ad-meta');
    meta.append(adminNode('strong','',ad.title||'Publicité MadBet'),adminNode('small','',`${ad.active?'En diffusion':'Archivée'} · ${new Date(ad.created_at).toLocaleString('fr-FR')}`));
    const remove=adminNode('button','admin-action action-suspend','Supprimer');remove.type='button';
    remove.addEventListener('click',async()=>{
      if(!canOpenAdmin())return;
      if(!await madbetDialog({title:'Supprimer la publicité',message:'Cette vidéo sera supprimée définitivement du stockage et de la liste des annonces. Continuer ?',confirmLabel:'Supprimer',tone:'danger'}))return;
      remove.disabled=true;
      try{
        const {error:storageError}=await sb.storage.from('madbet-public-ads').remove([ad.storage_path]);
        if(storageError)throw storageError;
        const {error:rowError}=await sb.from('madbet_public_ads').delete().eq('id',ad.id);
        if(rowError)throw rowError;
        showNotice('Vidéo publicitaire supprimée.','success');await loadMadBetAds();await loadActiveMadBetAd();
      }catch(e){showNotice(`Suppression impossible : ${e.message}`,'error');remove.disabled=false;}
    });
    row.append(meta,remove);list.append(row);
  });
}
async function loadActiveMadBetAd(){
  const player=$('#madbetPublicAd');if(!player||!sb)return;
  try{
    const {data,error}=await sb.from('madbet_public_ads').select('public_url,title').eq('active',true).order('created_at',{ascending:false}).limit(1).maybeSingle();
    if(error)throw error;
    if(!data?.public_url){player.pause();player.removeAttribute('src');player.load();player.closest('.madbet-ad-card')?.setAttribute('hidden','');return;}
    player.closest('.madbet-ad-card')?.removeAttribute('hidden');
    if(player.dataset.currentUrl!==data.public_url){player.dataset.currentUrl=data.public_url;player.src=data.public_url;player.load();}
    player.muted=true;player.loop=true;player.autoplay=true;player.controls=false;player.playsInline=true;
    player.play().catch(()=>{});
  }catch(e){console.warn('Publicité MadBet indisponible:',e.message);}
}
$('#adminAdUploadForm')?.addEventListener('submit',async event=>{
  event.preventDefault();if(!canOpenAdmin())return;
  const file=$('#adminAdFile')?.files?.[0],title=$('#adminAdTitle')?.value.trim()||'Publicité MadBet',button=$('#adminAdUpload');
  if(!file)return showNotice('Choisissez une vidéo avant de publier.','error');
  if(!file.type.startsWith('video/'))return showNotice('Le fichier doit être une vidéo.','error');
  if(file.size>150*1024*1024)return showNotice('La vidéo dépasse la limite de 150 Mo.','error');
  button.disabled=true;button.textContent='Publication…';
  try{
    const safeName=file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'-').slice(-90)||'video.mp4';
    const uniqueId=globalThis.crypto?.randomUUID?.()||`${Math.random().toString(36).slice(2)}-${Date.now()}`;
    const path=`${Date.now()}-${uniqueId}-${safeName}`;
    const {error:uploadError}=await sb.storage.from('madbet-public-ads').upload(path,file,{contentType:file.type,upsert:false,cacheControl:'3600'});
    if(uploadError)throw uploadError;
    const {data:publicData}=sb.storage.from('madbet-public-ads').getPublicUrl(path);
    const {error:deactivateError}=await sb.from('madbet_public_ads').update({active:false}).eq('active',true);
    if(deactivateError)throw deactivateError;
    const {error:insertError}=await sb.from('madbet_public_ads').insert({title,storage_path:path,public_url:publicData.publicUrl,active:true,created_by:currentUser.id});
    if(insertError)throw insertError;
    $('#adminAdUploadForm').reset();showNotice('Publicité publiée. La nouvelle vidéo remplace automatiquement la précédente.','success');await loadMadBetAds();await loadActiveMadBetAd();
  }catch(e){showNotice(`Publication impossible : ${e.message}`,'error');}
  finally{button.disabled=false;button.textContent='Publier la vidéo';}
});
$('#madbetPublicAd')?.addEventListener('ended',event=>{const v=event.currentTarget;v.currentTime=0;v.play().catch(()=>{});});
$('#madbetPublicAd')?.addEventListener('contextmenu',event=>event.preventDefault());
window.setInterval(()=>{if(document.querySelector('[data-view="menu"]:not([hidden])'))loadActiveMadBetAd();},15000);

$('#adminRefresh').addEventListener('click',()=>loadAdminOverview());
$('#adminCashRefresh')?.addEventListener('click',()=>loadAdminCashRequests());
$('#adminSearchForm').addEventListener('submit',event=>{event.preventDefault();loadAdminOverview($('#adminSearch').value);});

// Liens externes présentés avec un libellé premium, sans afficher les URL brutes.
document.querySelectorAll('a[href]').forEach(link=>{const label=(link.textContent||'').trim();if(/^https?:\/\//i.test(label)){link.textContent='Ouvrir le service MadBet';link.setAttribute('aria-label','Ouvrir le service MadBet');link.classList.add('premium-link');}});

// Publicité défilante et accès aux catégories/jeux.
document.querySelectorAll('[data-category-open]').forEach(button=>button.addEventListener('click',()=>{
  const panel=$('#gamesCategoryPanel'); const key=button.dataset.categoryOpen;
  const labels={live:['Casino en direct','Les tables et jeux en direct seront affichés ici après activation du fournisseur.'],slots:['Machines à sous','Le catalogue des machines à sous sera disponible après activation des fournisseurs.'],sports:['Sports','La rubrique sports est prévue pour présenter les disciplines, compétitions et actualités.'],tournaments:['Tournois','Les tournois apparaîtront ici lorsqu’ils seront programmés.'],favorites:['Favoris','Ajoutez vos jeux favoris pour les retrouver rapidement.'],coming:['Nouveautés','Retrouvez ici les prochaines nouveautés.']};
  const [title,description]=labels[key]||labels.coming; panel.innerHTML=`<h2>${title}</h2><p>${description}</p>`; panel.hidden=false; panel.scrollIntoView({behavior:'smooth',block:'nearest'});
}));
document.querySelectorAll('[data-open-games]').forEach(button => button.addEventListener('click', () => showView('games')));
document.querySelectorAll('[data-open-aviator]').forEach(button => button.addEventListener('click', () => openGuardedGame('game','aviator')));
document.querySelectorAll('[data-menu-open-jetx]').forEach(button => button.addEventListener('click', () => openGuardedGame('jetx','jetx')));


// Défilement automatique des jeux actifs, limité au menu principal.
(() => {
  const rail = document.querySelector('[data-view="menu"] .menu-active-games');
  if (!rail) return;
  let timer = null;
  const start = () => {
    if (timer) window.clearInterval(timer);
    timer = window.setInterval(() => {
      if (document.querySelector('[data-view="menu"]:not([hidden])') && rail.scrollWidth > rail.clientWidth + 4) {
        const card = rail.querySelector('.menu-active-game');
        const step = card ? card.getBoundingClientRect().width + 9 : rail.clientWidth / 2;
        const end = rail.scrollWidth - rail.clientWidth;
        rail.scrollTo({left: rail.scrollLeft >= end - 4 ? 0 : Math.min(end, rail.scrollLeft + step), behavior: 'smooth'});
      }
    }, 3200);
  };
  start();
  rail.addEventListener('touchstart', () => { if (timer) window.clearInterval(timer); }, {passive:true});
  rail.addEventListener('touchend', start, {passive:true});
  new MutationObserver(start).observe(rail, {childList:true});
})();
document.querySelectorAll('[data-game]').forEach(button => button.addEventListener('click', () => { const n=String(button.dataset.game||'').toLowerCase().replace(/[^a-z]/g,''); const key=n.includes('skyme')?'skyme':n.includes('oriz')?'oriz':n.includes('protex')?'protex':(n.includes('splix')||n.includes('splitx'))?'splix':null; if(key) window.MADBET_V30_OPEN?.(key); else if(n==='jetavmg') openGuardedGame('jetx','jetx'); else showUnavailableCrash(button.dataset.game); }));
document.querySelectorAll('[data-category="favorites"]').forEach(button => button.addEventListener('click', () => showNotice('Vos jeux favoris apparaîtront ici lorsque vous les aurez ajoutés.')));
document.querySelectorAll('[data-category="tournaments"]').forEach(button => button.addEventListener('click', () => showNotice('Aucun tournoi actif pour le moment.')));

// Dépôts et retraits : les écritures de solde sont effectuées exclusivement par les fonctions SQL sécurisées.
async function refreshMadBetVersion() {
  const fallback=String(document.querySelector('meta[name="klsbet-version"]')?.content||window.MADBET_VERSION||'3.2.58');
  const paint=value=>document.querySelectorAll('[data-app-version],.madbet-version-label').forEach(el=>{el.textContent=`Version ${value}`;});
  paint(fallback);
  try {
    const path=location.pathname==='/app'||location.pathname.startsWith('/app/')?'/app/app-version.json':'/app-version.json';
    const url=new URL(path,location.origin); url.searchParams.set('_',String(Date.now()));
    const response=await fetch(url.toString(),{cache:'no-store',headers:{'Accept':'application/json'}});
    if(!response.ok)throw new Error(`Version HTTP ${response.status}`);
    const payload=await response.json();
    const deployed=String(payload?.version||'').trim();
    if(!/^\d+\.\d+\.\d+$/.test(deployed))throw new Error('Fichier de version invalide.');
    window.MADBET_VERSION=deployed; paint(deployed); return deployed;
  } catch(error) {
    console.warn('Version du déploiement indisponible ; version embarquée conservée.',error.message||error);
    return fallback;
  }
}
const cashFormat = value => `${Number(value || 0).toLocaleString('fr-FR')} Ar`;
const cashMethodLabel = method => ({mvola:'MVola',orange:'Orange Money',airtel:'Airtel Money',bettingshop:'BettingShop'})[String(method||'').toLowerCase()] || 'Moyen non précisé';
const cashStatusLabel = status => ({
  approved:'Validée',paid:'Payée',completed:'Terminée',success:'Validée',confirmed:'Validée',
  rejected:'Refusée',declined:'Refusée',cancelled:'Annulée',canceled:'Annulée',
  pending:'En attente de validation',processing:'Traitement en cours',queued:'En attente',
  awaiting_review:'En attente de validation',under_review:'En cours de vérification'
})[String(status||'').toLowerCase()] || 'Statut à vérifier';
function setProfileTab(tab) {
  if (tab === 'bets') {
    document.querySelectorAll('[data-profile-tab]').forEach(button => button.classList.toggle('active', button.dataset.profileTab === tab));
    const panel = $('#profilePanel');
    document.body.classList.add('profile-subpage-open');
    if (panel) panel.classList.add('profile-subpage-active');
    document.querySelectorAll('.profile-card').forEach(card => { if (card !== panel) card.hidden = true; });
    if (panel) panel.hidden = false;
    loadDemoBets();
    return;
  }
  document.querySelectorAll('[data-profile-tab]').forEach(button => button.classList.toggle('active', button.dataset.profileTab === tab));
  const panel = $('#profilePanel');
  document.body.classList.add('profile-subpage-open');
  panel?.classList.add('profile-subpage-active');
  const templates = {
    bets: '<button type="button" class="profile-panel-back" data-profile-back>‹ Compte</button><div class="profile-subpage-heading"><span class="profile-subpage-icon">♜</span><div><h2>Historiques</h2><p>Historique réel de vos activités de jeu</p></div></div><div class="empty-state">Aucun historique enregistré.</div>',
    'game-stats': '<button type="button" class="profile-panel-back" data-profile-back>‹ Compte</button><div class="profile-subpage-heading"><span class="profile-subpage-icon">▥</span><div><h2>Statistiques des jeux</h2><p>Vos résultats personnels enregistrés</p></div></div><div id="profileGameStats" class="profile-game-stats"><p class="muted">Chargement des statistiques…</p></div>',
    transactions: '<div class="cash-history-topbar"><button type="button" class="profile-panel-back" data-profile-back>‹ Compte</button><span>PORTEFEUILLE MADBET</span></div><div class="profile-subpage-heading"><span class="profile-subpage-icon">⇄</span><div><h2>Historique des dépôts et retraits</h2><p>Historique de votre portefeuille MadBet</p></div></div><div id="cashTransactionHistory" class="cash-transaction-list"><p class="muted">Chargement…</p></div>',
    account: `<button type="button" class="profile-panel-back" data-profile-back>‹ Compte</button><div class="profile-subpage-heading"><span class="profile-subpage-icon">♙</span><div><h2>Informations du compte</h2><p>Vos informations personnelles</p></div></div><div class="profile-detail"><span>Nom complet</span><strong>${escapeHtml(currentUser?.fullName || 'Joueur')}</strong></div><div class="profile-detail"><span>Adresse e-mail</span><strong>${escapeHtml(currentUser?.email || '—')}</strong></div><div class="profile-detail profile-phone-editor ${currentUser?.phoneLocked?'is-locked':''}"><label for="profilePhoneInput">Numéro de téléphone du compte</label><input id="profilePhoneInput" type="tel" inputmode="tel" maxlength="15" placeholder="Ex. 0341234567" value="${escapeHtml(currentUser?.phone || '')}" ${currentUser?.phoneLocked?'readonly aria-readonly="true"':''}><button type="button" class="primary-btn" id="saveProfilePhone" ${currentUser?.phoneLocked?'hidden disabled':''}>Enregistrer le numéro</button><small>${currentUser?.phoneLocked?'Numéro verrouillé : il ne peut plus être modifié après son premier enregistrement. Il sera utilisé pour tous vos retraits.':'Enregistrez votre numéro une seule fois. Après validation, il sera verrouillé et utilisé pour vos retraits.'}</small></div><div class="profile-detail"><span>Identifiant du compte</span><strong id="profileNumericId">${numericAccountId(currentUser?.id)}</strong></div><div class="profile-detail"><span>Solde disponible</span><strong>${cashFormat(cashBalance)}</strong></div><div class="profile-detail"><span>Statut</span><strong class="status-active">Compte connecté</strong></div><section class="profile-delete-account"><div><strong>Demande de suppression du compte</strong><p>Votre compte restera bloqué jusqu’à la décision de l’administration. La suppression n’est pas immédiate.</p></div><button type="button" class="profile-delete-btn" id="deleteMyAccount">Demander la suppression</button></section>`,
    deposit: `<button type="button" class="profile-panel-back" data-profile-back>‹ Retour au compte</button><section class="cash-operation-shell cash-deposit-shell"><header class="cash-operation-hero"><span class="cash-operation-mark">＋</span><div><small>PORTEFEUILLE MADBET · OPÉRATION 01</small><h2>Nouveau dépôt</h2><p>Ajoutez des fonds à votre portefeuille en toute sécurité.</p></div><b class="cash-operation-status">DÉPÔT</b></header><div class="cash-operation-steps"><span class="is-current"><i>1</i> Informations</span><span><i>2</i> Paiement</span><span><i>3</i> Confirmation</span></div><div class="cash-operation-limit"><span>Montant autorisé</span><strong>1 000 – 100 000 Ar</strong></div>
      <form id="cashDepositForm" class="cash-form cash-form-premium"><label>Moyen de dépôt<select id="depositMethod"><option value="mvola">MVola</option><option value="orange">Orange Money</option><option value="airtel" disabled>Airtel Africa · en attente d’activation</option><option value="bettingshop" disabled>BettingShop · momentanément indisponible</option></select><small class="cash-field-help">Airtel Money et BettingShop seront activés après intégration et vérification de leur système de paiement.</small></label><label>Numéro ayant effectué le dépôt</label><div class="cash-phone-field"><select id="depositPhonePrefix" aria-label="Préfixe du numéro"><option value="034">034</option><option value="036">036</option><option value="038">038</option><option value="032" hidden>032</option><option value="037" hidden>037</option></select><input id="depositPhoneDigits" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="7" pattern="[0-9]{7}" placeholder="7 chiffres" aria-label="Les sept chiffres restants" required></div><small class="cash-field-help">Saisissez le numéro utilisé pour effectuer le paiement.</small><label>Montant du dépôt (Ar)<input id="depositAmount" type="number" min="1000" max="100000" step="1" inputmode="numeric" placeholder="Ex. 10 000" required></label><div class="cash-amount-presets" aria-label="Montants rapides"><button type="button" data-cash-preset="depositAmount" data-value="5000">5 000 Ar</button><button type="button" data-cash-preset="depositAmount" data-value="10000">10 000 Ar</button><button type="button" data-cash-preset="depositAmount" data-value="20000">20 000 Ar</button><button type="button" data-cash-preset="depositAmount" data-value="50000">50 000 Ar</button></div><p class="cash-hint" id="depositHint">Code USSD : <b id="depositCodePreview">#111*1*2*0383955105*1000*1*21#</b></p><button class="primary-btn full cash-operation-submit" type="submit">Continuer vers le paiement <span>→</span></button></form><div id="depositInstructions"></div><p class="cash-warning">Après le paiement, revenez ici et appuyez sur « Valider le dépôt » pour préparer le SMS de confirmation. Le dépôt sera crédité uniquement après vérification par l’administrateur. Ne communiquez jamais votre code secret ou OTP.</p></section>`,
    withdraw: `<button type="button" class="profile-panel-back" data-profile-back>‹ Retour au compte</button><section class="cash-operation-shell cash-withdraw-shell"><header class="cash-operation-hero"><span class="cash-operation-mark">↗</span><div><small>PORTEFEUILLE MADBET · OPÉRATION 02</small><h2>Nouveau retrait</h2><p>Recevez vos fonds sur votre compte mobile money.</p></div><b class="cash-operation-status">RETRAIT</b></header><div class="cash-operation-steps"><span class="is-current"><i>1</i> Bénéficiaire</span><span><i>2</i> Montant</span><span><i>3</i> Confirmation</span></div><div class="cash-balance-line"><span>Solde disponible</span><strong>${cashFormat(cashBalance)}</strong></div><div class="cash-operation-limit"><span>Montant autorisé · 2 demandes / 24 h</span><strong>10 000 – 500 000 Ar</strong></div>
      <form id="cashWithdrawForm" class="cash-form cash-form-premium"><label>Moyen de retrait<select id="withdrawMethod"><option value="mvola">MVola</option><option value="orange">Orange Money</option><option value="airtel" disabled>Airtel Africa · en attente d’activation</option><option value="bettingshop" disabled>BettingShop · momentanément indisponible</option></select><small class="cash-field-help">Airtel Money et BettingShop seront activés après intégration et vérification de leur système de paiement.</small></label><label>Nom du titulaire du compte mobile<input id="withdrawName" type="text" maxlength="90" autocomplete="name" placeholder="Nom et prénom" required></label><label>Numéro du compte (non modifiable)<input id="withdrawPhone" type="tel" maxlength="20" inputmode="tel" value="${escapeHtml(currentUser?.phone || '')}" readonly required><small>Numéro enregistré dans votre compte MadBet. MVola : 034 / 036 / 038 · Orange Money : 032 / 037. Airtel n’est pas encore activé.</small></label><label>Montant à retirer (Ar)<input id="withdrawAmount" type="number" min="10000" max="500000" step="1" inputmode="numeric" placeholder="Ex. 10 000" required></label><div class="cash-amount-presets" aria-label="Montants rapides"><button type="button" data-cash-preset="withdrawAmount" data-value="10000">10 000 Ar</button><button type="button" data-cash-preset="withdrawAmount" data-value="25000">25 000 Ar</button><button type="button" data-cash-preset="withdrawAmount" data-value="50000">50 000 Ar</button><button type="button" data-cash-preset="withdrawAmount" data-value="100000">100 000 Ar</button></div><button class="primary-btn full cash-operation-submit" type="submit">Créer ma demande de retrait <span>→</span></button></form><div id="withdrawInstructions"></div><p class="cash-warning">Le montant est réservé dès la création de la demande. Il sera définitivement débité après validation et paiement par l’administrateur. En cas de refus, le montant réservé est recrédité automatiquement.</p></section>`,
    promotions: '<button type="button" class="profile-panel-back" data-profile-back>‹ Compte</button><div class="profile-subpage-heading"><span class="profile-subpage-icon">🎁</span><div><h2>Cadeaux et promotions</h2><p>Offres et actualités MadBet</p></div></div><div class="payment-pending">Aucun cadeau ou bonus actif pour le moment.</div>',
    preferences: `<button type="button" class="profile-panel-back" data-profile-back>‹ Compte</button><div class="profile-subpage-heading"><span class="profile-subpage-icon">⚙</span><div><h2>Préférences du compte</h2><p>Personnalisez l’affichage de votre espace personnel.</p></div></div><div class="profile-preference-row"><div><strong>Masquer mon solde</strong><small>Cache le montant de votre portefeuille sur cet appareil.</small></div><label class="profile-switch"><input id="profilePrivacyToggle" type="checkbox"><span></span></label></div><div class="profile-preference-note">Ce réglage est enregistré sur cet appareil uniquement. Il ne modifie pas votre solde ni vos opérations.</div>`
  };
  panel.classList.toggle('cash-operation-active', tab === 'deposit' || tab === 'withdraw');
  panel.classList.toggle('cash-history-active', tab === 'transactions');
  panel.dataset.cashOperation = tab === 'deposit' || tab === 'withdraw' ? tab : '';
  document.body.classList.toggle('cash-subpage-open', ['deposit','withdraw','transactions'].includes(tab));
  panel.innerHTML = templates[tab] || templates.bets;
  panel.querySelectorAll('[data-cash-preset]').forEach(button=>button.addEventListener('click',()=>{const input=document.getElementById(button.dataset.cashPreset);if(input){input.value=button.dataset.value;input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();}}));
  panel.querySelector('[data-profile-back]')?.addEventListener('click',()=>{panel.hidden=true;panel.classList.remove('cash-operation-active','cash-history-active','profile-subpage-active');panel.dataset.cashOperation='';document.body.classList.remove('cash-subpage-open','profile-subpage-open');document.querySelectorAll('.profile-card').forEach(card=>{if(card!==panel)card.hidden=false;});});
  document.querySelectorAll('.profile-card').forEach(card=>{if(card!==panel)card.hidden=true;});
  panel.hidden=false;
  if (tab === 'preferences') { const privacy=$('#profilePrivacyToggle'); const saved=localStorage.getItem('klsbet-profile-hide-balance')==='true'; privacy.checked=saved; document.body.classList.toggle('profile-balance-hidden',saved); $('#toggleProfileBalance').setAttribute('aria-pressed',String(saved)); $('#toggleProfileBalance').textContent=saved?'◉ Afficher le solde':'◉ Masquer le solde'; $('#profileBalance').textContent=saved?'•••••• MGA':cashFormat(cashBalance); privacy.addEventListener('change',()=>{localStorage.setItem('klsbet-profile-hide-balance',String(privacy.checked));document.body.classList.toggle('profile-balance-hidden',privacy.checked);$('#toggleProfileBalance').setAttribute('aria-pressed',String(privacy.checked));$('#toggleProfileBalance').textContent=privacy.checked?'◉ Afficher le solde':'◉ Masquer le solde';$('#profileBalance').textContent=privacy.checked?'•••••• MGA':cashFormat(cashBalance);}); }
  if (tab === 'account') {
    const phoneInput=$('#profilePhoneInput'), savePhone=$('#saveProfilePhone');
    if (currentUser?.phoneLocked) { if(phoneInput) phoneInput.readOnly=true; if(savePhone) { savePhone.hidden=true; savePhone.disabled=true; } }
    savePhone?.addEventListener('click',async()=>{
      const phone=String(phoneInput?.value||'').replace(/\\s+/g,'').trim();
      if(!/^(0[0-9]{9}|\\+261[0-9]{9})$/.test(phone)){showNotice('Entrez un numéro malgache valide (ex. 0341234567).','error');phoneInput?.focus();return;}
      savePhone.disabled=true;savePhone.textContent='Enregistrement…';
      try{
        const {data,error}=await sb.rpc('madbet_update_my_phone',{p_phone:phone});
        if(error)throw error;
        if(!data?.success)throw new Error(data?.message||'Le numéro n’a pas été enregistré.');
        currentUser.phone=String(data.phone||phone);
        currentUser.phoneLocked=true;
        showNotice('Numéro du compte enregistré. Il sera utilisé pour les retraits.','success');
        setProfileTab('account');
      }catch(error){showNotice(error.message||'Impossible d’enregistrer le numéro.','error');}
      finally{savePhone.disabled=false;savePhone.textContent='Enregistrer le numéro';}
    });
  }
  if (tab === 'transactions') loadCashTransactionHistory();
  if (tab === 'game-stats') loadProfileGameStats();
  if (tab === 'deposit') bindDepositForm();
  if (tab === 'withdraw') bindWithdrawForm();
}
async function loadProfileGameStats() {
  const host=$('#profileGameStats'); if(!host||!sb)return;
  host.innerHTML='<p class="muted">Chargement des statistiques personnelles…</p>';
  const cards=[];
  try {
    const {data,error}=await sb.rpc('klsbet_keno_analytics',{p_days:30});
    if(error)throw error; const d=data||{};
    cards.push(['KenoD MG',d.total_games,d.total_stake,d.total_payout,d.net_result]);
  } catch(e) { cards.push(['KenoD MG',null,null,null,null]); }
  try {
    const {data,error}=await sb.rpc('klsbet_minos_analytics',{p_days:30});
    if(error)throw error; const d=Array.isArray(data)?data[0]||{}:data||{};
    cards.push(['MinoS MG',d.total_games,d.total_stake,d.total_payout,d.net_result]);
  } catch(e) { cards.push(['MinoS MG',null,null,null,null]); }
  const money=n=>n==null?'—':Number(n||0).toLocaleString('fr-FR')+' MGA';
  host.innerHTML=cards.map(([name,games,stake,payout,net])=>`<article class="profile-game-stat"><h3>${name}</h3><div><span>Parties</span><b>${games==null?'—':Number(games).toLocaleString('fr-FR')}</b></div><div><span>Total misé</span><b>${money(stake)}</b></div><div><span>Total payé</span><b>${money(payout)}</b></div><div><span>Résultat net</span><b>${money(net)}</b></div><small>Sur les 30 derniers jours · données personnelles</small></article>`).join('')+'<p class="profile-game-stats-note">Les statistiques des autres jeux seront affichées lorsqu’un historique personnel compatible sera disponible.</p>';
}

let cashHistoryRows = [];
let cashHistoryKind = 'all';
let cashHistoryDays = '30';
let cashHistoryPage = 1;
const CASH_HISTORY_PAGE_SIZE = 10;
function renderCashTransactionHistory() {
  const box=$('#cashTransactionHistory'); if(!box)return;
  const cutoff=cashHistoryDays==='all'?0:Date.now()-Number(cashHistoryDays)*86400000;
  const rows=cashHistoryRows.filter(tx=>{
    const kind=cashHistoryKind==='all'||tx.kind===cashHistoryKind;
    const date=new Date(tx.created_at||0).getTime();
    return kind&&(!cutoff||(Number.isFinite(date)&&date>=cutoff));
  });
  const totalPages=Math.max(1,Math.ceil(rows.length/CASH_HISTORY_PAGE_SIZE));
  cashHistoryPage=Math.min(Math.max(1,cashHistoryPage),totalPages);
  const visibleRows=rows.slice((cashHistoryPage-1)*CASH_HISTORY_PAGE_SIZE,cashHistoryPage*CASH_HISTORY_PAGE_SIZE);
  const tabs=[['all','Tout'],['deposit','Dépôts'],['withdrawal','Retraits']];
  const statusLabel=status=>({
    pending:'En attente de validation',approved:'Validée',paid:'Payée',completed:'Terminée',success:'Validée',confirmed:'Validée',
    rejected:'Refusée',declined:'Refusée',cancelled:'Annulée',canceled:'Annulée',processing:'Traitement en cours',under_review:'En cours de vérification',
    awaiting_review:'En attente de validation',queued:'En attente'
  })[String(status||'').toLowerCase()]||'Statut à vérifier';
  const tabHtml=tabs.map(([value,label])=>`<button type="button" class="cash-history-filter${cashHistoryKind===value?' is-active':''}" data-cash-history-kind="${value}" aria-pressed="${cashHistoryKind===value}">${label}</button>`).join('');
  const rowsHtml=visibleRows.map(tx=>{
    const deposit=tx.kind==='deposit';
    const amount=`${deposit?'+':'−'}${cashFormat(tx.amount)}`;
    const timestamp=new Date(tx.created_at||'');
    const date=Number.isFinite(timestamp.getTime())?timestamp.toLocaleString('fr-FR'):'Date indisponible';
    const reference=String(tx.reference||'—');
    const status=String(tx.status||'unknown').toLowerCase().replace(/[^a-z0-9_-]/g,'');
    return `<article class="cash-transaction">
      <div class="cash-transaction-main"><strong>${deposit?'Dépôt':'Retrait'} · ${cashMethodLabel(tx.method)}</strong>
      <small>${date}</small><small>Réf. ${escapeHtml(reference)}</small>
      ${tx.admin_note?`<small class="cash-transaction-note">Note : ${escapeHtml(tx.admin_note)}</small>`:''}</div>
      <div class="cash-transaction-side"><b>${amount}</b><span class="cash-status status-${status}">${statusLabel(tx.status)}</span>
      ${reference!=='—'?`<button type="button" class="cash-copy-reference" data-copy-reference="${escapeHtml(reference)}">Copier la référence</button>`:''}</div>
    </article>`;
  }).join('');
  box.innerHTML=`<div class="cash-history-toolbar"><div class="cash-history-filters" role="group" aria-label="Filtrer les transactions">${tabHtml}</div>
    <label class="cash-history-period">Période <select id="cashHistoryDays"><option value="7" ${cashHistoryDays==='7'?'selected':''}>7 derniers jours</option><option value="30" ${cashHistoryDays==='30'?'selected':''}>30 derniers jours</option><option value="90" ${cashHistoryDays==='90'?'selected':''}>90 derniers jours</option><option value="all" ${cashHistoryDays==='all'?'selected':''}>Toutes les dates</option></select></label>
    <small class="cash-history-count">${rows.length} opération${rows.length===1?'':'s'} · page ${cashHistoryPage}/${totalPages}</small></div>
    <div class="cash-transaction-list-inner">${rowsHtml||'<div class="empty-state">Aucune transaction pour cette période.</div>'}</div>
    ${rows.length>CASH_HISTORY_PAGE_SIZE?`<nav class="cash-history-pagination" aria-label="Pagination des transactions"><button type="button" data-cash-history-page="-1" ${cashHistoryPage===1?'disabled':''}>‹ Précédent</button><span>Page ${cashHistoryPage} / ${totalPages}</span><button type="button" data-cash-history-page="1" ${cashHistoryPage===totalPages?'disabled':''}>Afficher plus ›</button></nav>`:''}`;
  box.querySelectorAll('[data-cash-history-kind]').forEach(button=>button.addEventListener('click',()=>{
    cashHistoryKind=button.dataset.cashHistoryKind;cashHistoryPage=1;renderCashTransactionHistory();
  }));
  $('#cashHistoryDays')?.addEventListener('change',event=>{cashHistoryDays=event.target.value;cashHistoryPage=1;renderCashTransactionHistory();});
  box.querySelectorAll('[data-cash-history-page]').forEach(button=>button.addEventListener('click',()=>{
    if(button.disabled)return;cashHistoryPage+=Number(button.dataset.cashHistoryPage||0);renderCashTransactionHistory();
  }));
  box.querySelectorAll('[data-copy-reference]').forEach(button=>button.addEventListener('click',()=>copyCashText(button.dataset.copyReference)));
}
async function loadCashTransactionHistory() {
  const box=$('#cashTransactionHistory'); if(!box || !sb || !currentUser) return;
  box.innerHTML='<p class="muted">Chargement de vos transactions…</p>';
  const {data,error}=await sb.from('cash_transactions')
    .select('reference,kind,method,amount,status,created_at,admin_note')
    .eq('user_id',currentUser.id).order('created_at',{ascending:false}).limit(100);
  if(error){box.textContent=`Historique indisponible : ${error.message}`;return;}
  cashHistoryRows=Array.isArray(data)?data:[];
  cashHistoryKind='all';cashHistoryDays='30';cashHistoryPage=1;
  renderCashTransactionHistory();
}

function returnToProfileHome() {
  // Always release the submenu overlay when returning home; otherwise its fixed blur layer can block the whole app.
  document.body.classList.remove('profile-subpage-open','cash-subpage-open');
  const panel=$('#profilePanel');
  if(panel) { panel.hidden=true; panel.classList.remove('profile-subpage-active','cash-operation-active','cash-history-active'); panel.dataset.cashOperation=''; }
  document.querySelectorAll('[data-view=\"profile\"] .profile-card').forEach(card=>{if(card!==panel)card.hidden=false;});
  document.querySelectorAll('[data-profile-tab]').forEach(button=>button.classList.remove('active'));
}
function attachCashStepFlow(form, kind) {
  if(!form || form.dataset.stepFlowReady==='true')return;
  form.dataset.stepFlowReady='true'; form.dataset.flowStep='1';
  const shell=form.closest('.cash-operation-shell');
  const steps=shell?.querySelector('.cash-operation-steps');
  const titles=kind==='deposit'?['Informations','Vérification','Paiement']:['Bénéficiaire','Vérification','Confirmation'];
  const updateSteps=(active)=>{if(steps)steps.innerHTML=titles.map((label,i)=>`<span class="${i+1===active?'is-current':i+1<active?'is-done':''}"><i>${i+1}</i>${label}</span>`).join('');};
  const renderStep=(step)=>{
    form.dataset.flowStep=String(step); form.hidden=true;
    let host=shell.querySelector('.cash-step-screen');
    if(!host){host=document.createElement('section');host.className='cash-step-screen';form.insertAdjacentElement('afterend',host);}
    const method=kind==='deposit'?$('#depositMethod')?.value:$('#withdrawMethod')?.value;
    const amount=Number($(kind==='deposit'?'#depositAmount':'#withdrawAmount')?.value||0);
    const phone=kind==='deposit'?($('#depositPhonePrefix')?.value||'')+($('#depositPhoneDigits')?.value||''):String(currentUser?.phone||'');
    const name=kind==='withdraw'?String($('#withdrawName')?.value||currentUser?.fullName||''):'';
    const currency=cashFormat(amount);
    if(step===2){
      host.innerHTML=`<div class="cash-step-card"><small>ÉTAPE 2 SUR 3</small><h3>Vérifiez vos informations</h3><p>Vérifiez chaque donnée avant de continuer. Aucune demande n’est encore envoyée.</p><dl><div><dt>Opération</dt><dd>${kind==='deposit'?'Dépôt':'Retrait'}</dd></div><div><dt>Moyen</dt><dd>${cashMethodLabel(method)}</dd></div>${name?`<div><dt>Titulaire</dt><dd>${escapeHtml(name)}</dd></div>`:''}<div><dt>Numéro</dt><dd>${escapeHtml(phone||'Non renseigné')}</dd></div><div><dt>Montant</dt><dd>${currency}</dd></div></dl><button type="button" class="outline-btn full" data-cash-step-back>Modifier les informations</button><button type="button" class="primary-btn full" data-cash-step-next>Continuer vers l’étape 3 →</button></div>`;
    }else{
      host.innerHTML=`<div class="cash-step-card"><small>ÉTAPE 3 SUR 3</small><h3>${kind==='deposit'?'Prêt à effectuer le dépôt ?':'Confirmer la demande de retrait ?'}</h3><p>${kind==='deposit'?'La demande sera créée pour générer les instructions de paiement. Le solde ne sera crédité qu’après vérification.':'Votre demande sera envoyée à MadBet. Le montant pourra être réservé selon les règles du portefeuille.'}</p><div class="cash-step-final-amount">${currency}</div><p class="cash-step-legal">Vérifiez les informations ci-dessus. Vous ne pourrez pas modifier la demande après sa création.</p><button type="button" class="outline-btn full" data-cash-step-back>Retour à la vérification</button><button type="button" class="primary-btn full" data-cash-step-submit>${kind==='deposit'?'Créer les instructions de paiement':'Envoyer la demande de retrait'} →</button></div>`;
    }
    host.querySelector('[data-cash-step-back]')?.addEventListener('click',()=>{host.remove();form.hidden=false;form.dataset.flowStep=step===3?'2':'1';updateSteps(step===3?2:1);});
    host.querySelector('[data-cash-step-next]')?.addEventListener('click',()=>{renderStep(3);});
    host.querySelector('[data-cash-step-submit]')?.addEventListener('click',()=>{
      host.remove();form.hidden=false;form.dataset.flowStep='3';updateSteps(3);
      if(form.requestSubmit)form.requestSubmit();else form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
    });
    updateSteps(step);
  };
  form.addEventListener('submit',event=>{
    if(form.dataset.flowStep==='3')return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!form.reportValidity())return;
    renderStep(form.dataset.flowStep==='1'?2:3);
  },true);
}
function bindDepositForm() {
  const form=$('#cashDepositForm'); if(!form)return; attachCashStepFlow(form,'deposit');
  const methodSelect=$('#depositMethod'), prefixSelect=$('#depositPhonePrefix'), digitsInput=$('#depositPhoneDigits');
  if(!methodSelect || !prefixSelect || !digitsInput || !$('#depositAmount')) return;
  const syncPrefixes=()=>{const prefixes=methodSelect.value==='mvola'?['034','036','038']:['032','037'];[...prefixSelect.options].forEach(o=>{o.hidden=!prefixes.includes(o.value);o.disabled=!prefixes.includes(o.value);});if(!prefixes.includes(prefixSelect.value))prefixSelect.value=prefixes[0];const amount=Number($('#depositAmount')?.value)||1000;if($('#depositCodePreview'))$('#depositCodePreview').textContent=methodSelect.value==='mvola'?`#111*1*2*0383955105*${amount}*1*21#`:'#144#1#';};
  methodSelect.addEventListener('change',syncPrefixes);$('#depositAmount')?.addEventListener('input',syncPrefixes);digitsInput.addEventListener('input',()=>{digitsInput.value=digitsInput.value.replace(/\D/g,'').slice(0,7);});syncPrefixes();
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(form.dataset.requestCreated==='true'||form.dataset.smsFlowBusy==='true')return;
    const method=methodSelect.value,amount=Number($('#depositAmount').value),phone=prefixSelect.value+digitsInput.value,target=$('#depositInstructions');
    if(digitsInput.value.length!==7){showNotice('Entrez exactement les 7 chiffres après le préfixe.','error');digitsInput.focus();return;}
    if(!Number.isSafeInteger(amount)||amount<1000||amount>100000){showNotice('Le dépôt doit être compris entre 1 000 et 100 000 Ar.','error');return;}
    const recipient=method==='mvola'?'+261383955105':'+261379594257';
    const smsBody=`MadBet – CONFIRMATION DÉPÔT\nOpérateur : ${cashMethodLabel(method)}\nNuméro : ${phone}\nMontant demandé : ${amount.toLocaleString('fr-FR')} Ar\nCompte : ${currentUser?.email||''}\nJe confirme ma demande de dépôt.`;
    form.hidden=true;target.hidden=false;
    target.innerHTML=`<section class="cash-sms-gate"><small>ÉTAPE 1 SUR 2 · SÉCURISATION</small><h3>Envoyez le SMS avant de continuer</h3><p>La demande de dépôt ne sera créée qu’après votre retour et confirmation de l’envoi du SMS.</p><div class="cash-sms-mandatory"><b>IMPORTANT</b><span>Sans SMS envoyé, aucune demande de dépôt ne sera enregistrée et aucun solde ne sera crédité.</span></div><dl><div><dt>Opérateur</dt><dd>${escapeHtml(cashMethodLabel(method))}</dd></div><div><dt>Montant</dt><dd>${cashFormat(amount)}</dd></div><div><dt>Numéro</dt><dd>${escapeHtml(phone)}</dd></div></dl><textarea id="depositSmsBody" readonly rows="5">${escapeHtml(smsBody)}</textarea><button type="button" class="outline-btn full" id="copyDepositSms">Copier le SMS</button><button type="button" class="cash-sms-send-btn full" id="sendDepositSms">✉ Ouvrir les SMS et envoyer</button><label class="cash-sms-attest"><input type="checkbox" id="depositSmsSent"> Je suis revenu après avoir envoyé le SMS.</label><button type="button" class="primary-btn full" id="finishDepositRequest" disabled>Continuer et afficher le dépôt</button><button type="button" class="text-link full" id="cancelDepositSms">Annuler</button></section>`;
    $('#copyDepositSms')?.addEventListener('click',()=>copyCashText(smsBody));$('#sendDepositSms')?.addEventListener('click',()=>{window.location.href=`sms:${recipient}?body=${encodeURIComponent(smsBody)}`;});
    $('#depositSmsSent')?.addEventListener('change',e=>{$('#finishDepositRequest').disabled=!e.currentTarget.checked;});
    $('#cancelDepositSms')?.addEventListener('click',()=>{target.hidden=true;target.innerHTML='';form.hidden=false;});
    $('#finishDepositRequest')?.addEventListener('click',async()=>{
      if(!$('#depositSmsSent')?.checked)return;const finish=$('#finishDepositRequest');finish.disabled=true;finish.textContent='Création sécurisée…';
      try{const {data,error}=await sb.rpc('klsbet_create_cash_request',{p_kind:'deposit',p_method:method,p_amount:amount,p_account_name:null,p_phone:phone});if(error)throw error;form.dataset.requestCreated='true';
        const ussd=method==='mvola'?`#111*1*2*0383955105*${amount}*1*21#`:'#144#1#';
        target.innerHTML=`<section class="cash-instructions"><small>ÉTAPE 2 SUR 2 · PAIEMENT</small><h3>Votre dépôt peut maintenant être effectué</h3><p>Référence : <b>${escapeHtml(data.reference)}</b></p><p>Montant : <b>${cashFormat(amount)}</b></p>${method==='mvola'?`<p>Effectuez le paiement dans le menu officiel MVola.</p>`:`<p>Envoyez le montant au numéro Orange Money MadBet : <b>0379594257</b></p>`}<code>${escapeHtml(ussd)}</code><button type="button" class="outline-btn full" id="copyDepositCode">Copier le code USSD</button><button type="button" class="primary-btn full" id="openDepositCode">Ouvrir le code USSD</button><p class="cash-sms-after-note">La demande attend la vérification du paiement par MadBet. Le SMS préalable a été confirmé par vous.</p></section>`;
        $('#copyDepositCode')?.addEventListener('click',()=>copyCashText(ussd));$('#openDepositCode')?.addEventListener('click',()=>{window.location.href=`tel:${encodeURIComponent(ussd)}`;});showNotice('SMS confirmé. Les instructions de dépôt sont maintenant disponibles.','success');
      }catch(err){finish.disabled=false;finish.textContent='Réessayer';showNotice(err.message||'Impossible de créer la demande après le SMS.','error');}
    });
  });
}
async function bindWithdrawForm() {
  const form=$('#cashWithdrawForm');if(!form)return;attachCashStepFlow(form,'withdraw');
  form.addEventListener('submit',event=>{
    event.preventDefault();if(form.dataset.requestCreated==='true'||form.dataset.smsFlowBusy==='true')return;
    const method=$('#withdrawMethod').value,name=$('#withdrawName').value.trim(),phone=String(currentUser?.phone||'').trim(),amount=Number($('#withdrawAmount').value),target=$('#withdrawInstructions');
    if(!phone){showNotice('Ajoutez d’abord votre numéro dans Informations du compte.','error');return;}$('#withdrawPhone').value=phone;
    if(!Number.isSafeInteger(amount)||amount<10000||amount>500000){showNotice('Le retrait doit être compris entre 10 000 et 500 000 Ar.','error');return;}
    const recipient=method==='mvola'?'+261383955105':'+261379594257';
    const body=`MadBet – FANGATAHANA RETRAIT\nAnaran'ny tompon'ny kaonty : ${name}\nNuméro ${cashMethodLabel(method)} : ${phone}\nVola angatahina : ${amount.toLocaleString('fr-FR')} Ar\nCompte : ${currentUser?.email||''}\nManamarina ny fangatahako retrait aho.`;
    form.hidden=true;target.hidden=false;
    target.innerHTML=`<section class="cash-sms-gate"><small>ÉTAPE 1 SUR 2 · SÉCURISATION</small><h3>Envoyez le SMS avant le retrait</h3><p>Aucune demande de retrait ne sera créée avant l’envoi du SMS et votre confirmation de retour.</p><div class="cash-sms-mandatory"><b>IMPORTANT</b><span>Le solde ne sera pas débité ni réservé si le SMS n’a pas été confirmé.</span></div><dl><div><dt>Titulaire</dt><dd>${escapeHtml(name)}</dd></div><div><dt>Numéro enregistré</dt><dd>${escapeHtml(phone)}</dd></div><div><dt>Montant</dt><dd>${cashFormat(amount)}</dd></div></dl><textarea id="withdrawSmsBody" readonly rows="7">${escapeHtml(body)}</textarea><button type="button" class="outline-btn full" id="copyWithdrawSms">Copier le message</button><button type="button" class="cash-sms-send-btn full" id="sendWithdrawSms">✉ Ouvrir les SMS et envoyer</button><label class="cash-sms-attest"><input type="checkbox" id="withdrawSmsSent"> Je suis revenu après avoir envoyé le SMS.</label><button type="button" class="primary-btn full" id="finishWithdrawRequest" disabled>Continuer et envoyer la demande</button><button type="button" class="text-link full" id="cancelWithdrawSms">Annuler</button></section>`;
    $('#copyWithdrawSms')?.addEventListener('click',()=>copyCashText(body));$('#sendWithdrawSms')?.addEventListener('click',()=>{window.location.href=`sms:${recipient}?body=${encodeURIComponent(body)}`;});
    $('#withdrawSmsSent')?.addEventListener('change',e=>{$('#finishWithdrawRequest').disabled=!e.currentTarget.checked;});
    $('#cancelWithdrawSms')?.addEventListener('click',()=>{target.hidden=true;target.innerHTML='';form.hidden=false;});
    $('#finishWithdrawRequest')?.addEventListener('click',async()=>{if(!$('#withdrawSmsSent')?.checked)return;const finish=$('#finishWithdrawRequest');finish.disabled=true;finish.textContent='Envoi sécurisé…';
      try{const {data,error}=await sb.rpc('klsbet_create_cash_request',{p_kind:'withdrawal',p_method:method,p_amount:amount,p_account_name:name,p_phone:phone});if(error)throw error;form.dataset.requestCreated='true';
        target.innerHTML=`<section class="cash-instructions"><small>ÉTAPE 2 SUR 2 · DEMANDE TRANSMISE</small><h3>Votre demande de retrait est enregistrée</h3><p>Référence : <b>${escapeHtml(data.reference)}</b></p><p>Montant demandé : <b>${cashFormat(amount)}</b></p><p>Statut : <b>En attente de validation par MadBet</b></p><p>Le retrait sera traité selon la vérification de l’administrateur.</p></section>`;
        try{await loadCashWalletOnly();}catch(e){console.warn(e);}showNotice('SMS confirmé. Votre demande de retrait est transmise.','success');
      }catch(err){finish.disabled=false;finish.textContent='Réessayer';showNotice(err.message||'Impossible de créer la demande de retrait.','error');}
    });
  });
}
async function loadCashWalletOnly(){
  if(!sb||!currentUser)return;
  const {data,error}=await sb.from('cash_wallets').select('balance').eq('user_id',currentUser.id).maybeSingle();
  if(error)throw error;cashBalance=Number(data?.balance||0);
  $('#profileBalance').textContent=document.body.classList.contains('profile-balance-hidden')?'•••••• MGA':cashFormat(cashBalance);
  const balanceLine=$('.cash-balance-line strong');if(balanceLine)balanceLine.textContent=cashFormat(cashBalance);
}
const savedProfileBalancePrivacy = localStorage.getItem('klsbet-profile-hide-balance') === 'true';
if (savedProfileBalancePrivacy && $('#toggleProfileBalance')) { document.body.classList.add('profile-balance-hidden'); $('#toggleProfileBalance').setAttribute('aria-pressed','true'); $('#toggleProfileBalance').textContent='◉ Afficher le solde'; }
document.querySelectorAll('[data-profile-tab]').forEach(button => button.addEventListener('click', () => setProfileTab(button.dataset.profileTab)));
let madbetAccountDeletionBusy=false;
async function runAccountDeletionWizard(){
  if(madbetAccountDeletionBusy)return;
  if(Number(cashBalance)!==0){showNotice('Le solde doit être exactement de 0 MGA avant toute demande de suppression.','error');return;}
  const host=$('#profilePanel');if(!host)return;
  const original=host.innerHTML;let step=0;
  const state={fullName:'',email:String(currentUser?.email||''),password:'',cin:null};
  const render=()=>{
    const pages=[
      `<div class="delete-wizard-head"><small>ÉTAPE 1 SUR 5</small><h2>Vérification du solde</h2><p>La demande n’est possible que si votre portefeuille est à zéro.</p></div><div class="delete-wizard-balance"><span>Solde disponible</span><strong>${cashFormat(cashBalance)}</strong></div><button type="button" class="primary-btn full" data-delete-next ${Number(cashBalance)!==0?'disabled':''}>Continuer</button>`,
      `<div class="delete-wizard-head"><small>ÉTAPE 2 SUR 5</small><h2>Confirmer votre identité Gmail</h2><p>Vérifiez l’adresse e-mail enregistrée sur votre compte MadBet.</p></div><label class="delete-wizard-field">Adresse Gmail du compte<input id="deleteEmail" type="email" value="${escapeHtml(state.email)}" readonly></label><label class="delete-wizard-field">Nom complet du titulaire<input id="deleteFullName" type="text" maxlength="120" autocomplete="name" placeholder="Nom complet identique à votre pièce" value="${escapeHtml(state.fullName)}" required></label><button type="button" class="primary-btn full" data-delete-next>Continuer</button>`,
      `<div class="delete-wizard-head"><small>ÉTAPE 3 SUR 5</small><h2>Confirmer le mot de passe</h2><p>Le mot de passe sert uniquement à vérifier votre identité. Il ne sera ni enregistré ni envoyé à MadBet.</p></div><label class="delete-wizard-field">Mot de passe du compte<input id="deletePassword" type="password" autocomplete="current-password" required></label><button type="button" class="primary-btn full" data-delete-next>Vérifier et continuer</button>`,
      `<div class="delete-wizard-head"><small>ÉTAPE 4 SUR 5</small><h2>Envoyer votre véritable CIN</h2><p>Ajoutez une photo nette de votre carte d’identité nationale. Elle sera accessible uniquement à l’administration pour vérifier la demande.</p></div><label class="delete-wizard-field">Photo de la CIN<input id="deleteCin" type="file" accept="image/jpeg,image/png,image/webp" required></label><small class="delete-wizard-note">Formats JPG, PNG ou WEBP · 5 Mo maximum. N’envoyez pas de document appartenant à une autre personne.</small><button type="button" class="primary-btn full" data-delete-next>Continuer</button>`,
      `<div class="delete-wizard-head"><small>ÉTAPE 5 SUR 5</small><h2>Envoyer la demande à l’administration</h2><p>Votre compte sera immédiatement bloqué. Il ne sera supprimé qu’après approbation de l’administrateur.</p></div><div class="delete-wizard-summary"><p><b>Adresse Gmail :</b> ${escapeHtml(state.email)}</p><p><b>Nom :</b> ${escapeHtml(state.fullName)}</p><p><b>Solde :</b> 0 MGA</p><p><b>Document :</b> CIN jointe</p></div><label class="delete-wizard-consent"><input id="deleteConsent" type="checkbox"> Je confirme que les informations et la CIN transmises sont exactes et m’appartiennent.</label><button type="button" class="profile-delete-btn full" id="submitAccountDeletion" disabled>Envoyer la demande</button>`
    ];
    host.classList.add('delete-wizard-active');host.innerHTML=`<button type="button" class="profile-panel-back" id="cancelDeleteWizard">‹ Retour au compte</button><div class="delete-wizard-progress"><i style="width:${(step+1)*20}%"></i></div>${pages[step]}`;
    $('#cancelDeleteWizard')?.addEventListener('click',()=>{host.innerHTML=original;host.classList.remove('delete-wizard-active');});
    $('[data-delete-next]')?.addEventListener('click',async()=>{
      if(step===1){state.fullName=$('#deleteFullName')?.value.trim()||'';if(state.fullName.length<3){showNotice('Saisissez votre nom complet.','error');return;}}
      if(step===2){state.password=$('#deletePassword')?.value||'';if(!state.password){showNotice('Saisissez le mot de passe pour vérifier votre identité.','error');return;}const {data,error}=await sb.auth.signInWithPassword({email:state.email,password:state.password});if(error||data?.user?.id!==currentUser?.id){showNotice('Mot de passe incorrect ou compte non vérifié.','error');return;}state.password='';}
      if(step===3){state.cin=$('#deleteCin')?.files?.[0]||null;if(!state.cin||state.cin.size>5*1024*1024||!['image/jpeg','image/png','image/webp'].includes(state.cin.type)){showNotice('Ajoutez une image CIN valide de 5 Mo maximum.','error');return;}}
      step++;render();
    });
    $('#deleteConsent')?.addEventListener('change',e=>{$('#submitAccountDeletion').disabled=!e.target.checked;});
    $('#submitAccountDeletion')?.addEventListener('click',submitDeletion);
  };
  async function submitDeletion(){
    const btn=$('#submitAccountDeletion');if(!btn||madbetAccountDeletionBusy)return;
    madbetAccountDeletionBusy=true;btn.disabled=true;btn.textContent='Envoi sécurisé…';
    try{
      const ext=state.cin.type==='image/png'?'png':state.cin.type==='image/webp'?'webp':'jpg';
      const path=`${currentUser.id}/${crypto.randomUUID()}.${ext}`;
      const upload=await sb.storage.from('madbet-account-deletion-cin').upload(path,state.cin,{contentType:state.cin.type,upsert:false});if(upload.error)throw upload.error;
      const {data,error}=await sb.rpc('madbet_request_account_deletion',{p_full_name:state.fullName,p_cin_path:path});if(error)throw error;if(!data?.success)throw new Error(data?.message||'Demande non enregistrée.');
      await sb.auth.signOut();['klsbet_token','klsbet_refresh_token','klsbet_user','klsbet_last_view'].forEach(key=>localStorage.removeItem(key));
      host.innerHTML='<section class="delete-wizard-success"><span>✓</span><h2>Demande envoyée</h2><p>Votre compte est maintenant bloqué. Vous ne pourrez plus vous connecter pendant l’examen. Vous pourrez consulter le statut de votre demande auprès de l’administration.</p></section>';
      showNotice('Demande transmise à l’administration.','success');
    }catch(error){madbetAccountDeletionBusy=false;btn.disabled=false;btn.textContent='Réessayer l’envoi';showNotice(error.message||'Impossible d’envoyer la demande.','error');}
  }
  render();
}
document.addEventListener('click',event=>{if(event.target.closest('#deleteMyAccount'))runAccountDeletionWizard();});
$('#toggleProfileBalance')?.addEventListener('click', () => {
  const hidden = document.body.classList.toggle('profile-balance-hidden');
  localStorage.setItem('klsbet-profile-hide-balance', String(hidden));
  $('#toggleProfileBalance').setAttribute('aria-pressed', String(hidden));
  $('#toggleProfileBalance').textContent = hidden ? '◉ Afficher le solde' : '◉ Masquer le solde';
  $('#profileBalance').textContent = hidden ? '•••••• MGA' : `${cashBalance.toLocaleString('fr-FR')} MGA`;
});
document.querySelectorAll('[data-profile-admin]').forEach(button => button.addEventListener('click', async () => {
  if (!canOpenAdmin()) return showNotice('Accès réservé aux administrateurs.', 'error');
  showView('admin');
  await loadAdminOverview();
  const target = button.dataset.profileAdmin;
  const node = target === 'users' ? $('#adminUsersModule') : target === 'audit' ? $('#adminAuditModule') : $('#adminStats');
  node?.scrollIntoView({behavior:'smooth',block:'start'});
}));
refreshMadBetVersion();
setInterval(refreshMadBetVersion,60000);
if(sb?.channel && !window.__MADBET_VERSION_DISPLAY_CHANNEL__){
  window.__MADBET_VERSION_DISPLAY_CHANNEL__=true;
  sb.channel('madbet-version-display-live')
    .on('postgres_changes',{event:'INSERT',schema:'public',table:'madbet_app_releases'},()=>refreshMadBetVersion())
    .subscribe();
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }

const KLSBET_AUDIO = (() => {
  let ctx = null, active = null, generation = 0, unlocked = false, enabled = true;
  function getContext(){
    const Ctx=window.AudioContext||window.webkitAudioContext;
    if(!Ctx)return null;
    if(!ctx)ctx=new Ctx();
    return ctx;
  }
  async function unlock(){
    const c=getContext(); if(!c)return false;
    try{
      if(c.state==='suspended') await c.resume();
      // A very short silent source reliably unlocks WebAudio on mobile browsers.
      const buffer=c.createBuffer(1,1,c.sampleRate), source=c.createBufferSource();
      source.buffer=buffer; source.connect(c.destination); source.start(0);
      unlocked=c.state==='running';
    }catch{unlocked=false;}
    return unlocked;
  }
  function stop(){
    generation++;
    if(!active||!ctx)return;
    const a=active; active=null;
    try{
      a.master.gain.cancelScheduledValues(ctx.currentTime);
      a.master.gain.setTargetAtTime(0.0001,ctx.currentTime,0.035);
      setTimeout(()=>{for(const node of a.nodes){try{node.stop?.();}catch{}try{node.disconnect();}catch{}}try{a.master.disconnect();}catch{}},180);
    }catch{}
  }
  function tone(freq,duration,type,volume,endFreq){
    const c=getContext();if(!c||!unlocked||c.state!=='running')return;
    const osc=c.createOscillator(),gain=c.createGain();
    osc.type=type;osc.frequency.setValueAtTime(freq,c.currentTime);
    if(endFreq)osc.frequency.exponentialRampToValueAtTime(Math.max(20,endFreq),c.currentTime+duration);
    gain.gain.setValueAtTime(0.0001,c.currentTime);
    gain.gain.exponentialRampToValueAtTime(volume,c.currentTime+0.035);
    gain.gain.setTargetAtTime(0.0001,c.currentTime+Math.max(0.08,duration-0.12),0.05);
    osc.connect(gain);gain.connect(c.destination);osc.start();osc.stop(c.currentTime+duration+0.15);
  }
  function delayedTone(token,delay,...args){setTimeout(()=>{if(token===generation)tone(...args);},delay);}
  function setEnabled(value){enabled=Boolean(value);if(!enabled)stop();}
  function countdown(game,second){
    if(!enabled)return;
    const visible=game==='aviator'?!document.querySelector('[data-view="game"]')?.hidden:!document.querySelector('[data-view="jetx"]')?.hidden;
    if(!visible||!unlocked||!ctx||ctx.state!=='running')return;
    if(game==='aviator'){
      if(second<=0){tone(880,0.32,'sine',0.045,1320);return;}
      tone(430+((5-second)*42),0.13,'triangle',0.032,560+((5-second)*42));
    }else{
      if(second<=0){tone(1180,0.3,'square',0.035,1680);return;}
      tone(260+((5-second)*95),0.12,'square',0.03,440+((5-second)*120));
    }
  }
  function engineLoop(game){
    if(!enabled)return;
    const c=getContext();if(!c||!unlocked||c.state!=='running')return;
    const aviator=game==='aviator', nodes=[];
    const master=c.createGain();master.gain.setValueAtTime(0.0001,c.currentTime);
    master.gain.linearRampToValueAtTime(aviator?0.035:0.026,c.currentTime+0.45);
    const filter=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=aviator?520:1450;filter.Q.value=0.7;
    filter.connect(master);master.connect(c.destination);
    // Distinct engine harmonics: deep propeller/jet rumble for Aviator, sharper rocket turbine for JetX.
    const base=aviator?72:138;
    for(const [ratio,volume,shape] of [[1,0.55,aviator?'sawtooth':'triangle'],[1.97,0.19,'sine'],[0.51,0.22,'triangle']]){
      const osc=c.createOscillator(),gain=c.createGain();osc.type=shape;osc.frequency.setValueAtTime(base*ratio,c.currentTime);
      osc.frequency.setTargetAtTime(base*ratio*(aviator?1.22:1.34),c.currentTime+0.25,aviator?1.8:0.95);
      gain.gain.value=volume;osc.connect(gain);gain.connect(filter);osc.start();nodes.push(osc,gain);
    }
    // Filtered noise adds airflow/engine texture without loading external audio files.
    const length=2*c.sampleRate,buffer=c.createBuffer(1,length,c.sampleRate),data=buffer.getChannelData(0);
    for(let i=0;i<length;i++)data[i]=(Math.random()*2-1)*0.32;
    const noise=c.createBufferSource(),noiseFilter=c.createBiquadFilter(),noiseGain=c.createGain();
    noise.buffer=buffer;noise.loop=true;noiseFilter.type='bandpass';noiseFilter.frequency.value=aviator?330:1050;noiseFilter.Q.value=0.55;noiseGain.gain.value=aviator?0.18:0.12;
    noise.connect(noiseFilter);noiseFilter.connect(noiseGain);noiseGain.connect(filter);noise.start();nodes.push(noise,noiseFilter,noiseGain,filter);
    active={master,nodes};
  }
  function play(game,phase){
    if(!enabled){stop();return;}
    const visible=game==='aviator'?!document.querySelector('[data-view="game"]')?.hidden:!document.querySelector('[data-view="jetx"]')?.hidden;
    if(!visible)return;
    stop();
    const token=generation;
    if(!unlocked||!ctx||ctx.state!=='running'){
      unlock().then(ok=>{if(ok&&token===generation)play(game,phase);});
      return;
    }
    if(phase==='WAITING'){
      if(game==='aviator'){
        // Propeller engine starting; countdown ticks are synchronized separately.
        tone(48,1.65,'sawtooth',0.055,105);
        delayedTone(token,520,105,0.72,'triangle',0.038,185);
        delayedTone(token,1280,185,0.52,'sawtooth',0.026,245);
      }else{
        // JetX has a separate, sharper turbine ignition sound.
        tone(185,0.28,'square',0.03,320);
        delayedTone(token,420,320,0.24,'square',0.03,465);
        delayedTone(token,900,465,0.3,'triangle',0.032,680);
      }
    }else if(phase==='FLYING'){
      engineLoop(game);
    }else if(phase==='CRASHED'){
      // Two-second end signal; the two games deliberately use different timbres.
      if(game==='aviator'){
        tone(420,1.05,'sawtooth',0.05,62);
        delayedTone(token,950,155,1.0,'sine',0.038,48);
      }else{
        tone(1080,0.9,'square',0.035,510);
        delayedTone(token,850,510,1.1,'triangle',0.04,78);
      }
    }
  }
  // Unlock at the first real user interaction as well as when either game opens.
  document.addEventListener('pointerdown',()=>{if(!unlocked)unlock();},{once:true,capture:true});
  document.addEventListener('touchstart',()=>{if(!unlocked)unlock();},{once:true,capture:true,passive:true});
  return {unlock,play,stop,countdown,setEnabled};
})();

// Compteurs d'affichage simulés : le tooltip précise leur nature.
const KLSBET_SIMULATED_COUNTERS = new Map();
function klsbetSimulatedPlayerCount(game, roundKey, phase){
 const g=String(game||'').toLowerCase()==='aviator'?'aviator':'jetx';
 const key=`${g}:${roundKey||'tour'}`;
 let state=KLSBET_SIMULATED_COUNTERS.get(key);
 if(!state){
  let seed=2166136261; for(let i=0;i<key.length;i++){seed^=key.charCodeAt(i);seed=Math.imul(seed,16777619);}
  const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
  const min=g==='aviator'?3001:2001, max=g==='aviator'?5000:4000;
  const total=min+Math.floor(rand()*(max-min+1));
  state={total,startedAt:Date.now(),startActive:Math.max(min,Math.min(total,Math.floor(total*(0.82+rand()*0.17)))),seed:seed>>>0};
  KLSBET_SIMULATED_COUNTERS.set(key,state);
  if(KLSBET_SIMULATED_COUNTERS.size>8)KLSBET_SIMULATED_COUNTERS.delete(KLSBET_SIMULATED_COUNTERS.keys().next().value);
 }
 const elapsed=Math.max(0,(Date.now()-state.startedAt)/1000);
 const running=String(phase||'').toUpperCase()==='FLYING';
 const drift=running?Math.floor(elapsed*(g==='aviator'?1.7:1.35)):0;
 const wave=Math.floor(Math.sin(elapsed/4+(state.seed%31))*4);
 const active=Math.max(0,Math.min(state.total,state.startActive-drift+wave));
 return `${active.toLocaleString('fr-FR')}/${state.total.toLocaleString('fr-FR')}`;
}

// Points Rouges : comptes virtuels d'affichage, sans mise ni portefeuille réel.
// Le volume varie à chaque nouveau tour et reste stable pendant ce tour.
const KLSBET_POINT_ROUGE_RANGES = Object.freeze({ aviator: [3201, 3899], jetx: [2001, 2799] });
const KLSBET_DEMO_PLAYER_CACHE = new Map();
function klsbetBuildDemoPlayers(game, roundKey, phase, multiplier){
 const normalizedGame=String(game||'').toLowerCase()==='aviator'?'aviator':'jetx';
 const key=`${normalizedGame}:${roundKey||'tour'}`;
 let base=KLSBET_DEMO_PLAYER_CACHE.get(key);
 if(!base){
  let seed=2166136261;
  for(let i=0;i<key.length;i++){seed^=key.charCodeAt(i);seed=Math.imul(seed,16777619);}
  const range=KLSBET_POINT_ROUGE_RANGES[normalizedGame];
  const count=range[0]+((seed>>>0)%(range[1]-range[0]+1));
  const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296;};
  base=Array.from({length:count},(_,index)=>({
   id:`Points Rouges · Joueur ${String(index+1).padStart(4,'0')}`,
   player:`Points Rouges · Joueur ${String(index+1).padStart(4,'0')}`,
   // Stakes variées : majorité de montants irréguliers, avec quelques montants ronds.
   stake:rand()<0.22
     ? Math.round((5000+rand()*495000)/1000)*1000
     : Math.floor(5000+rand()*495001),
   target:Number((1.18+rand()*5.7).toFixed(2)),
   is_demo:true,
   round:roundKey
  }));
  KLSBET_DEMO_PLAYER_CACHE.set(key,base);
  // Keep the cache bounded while retaining the current and recent rounds.
  if(KLSBET_DEMO_PLAYER_CACHE.size>4){const oldest=KLSBET_DEMO_PLAYER_CACHE.keys().next().value;KLSBET_DEMO_PLAYER_CACHE.delete(oldest);}
 }
 const current=Math.max(1,Number(multiplier)||1);
 const normalizedPhase=String(phase||'WAITING').toUpperCase();
 return base.map(row=>{
  let status='active',payout=0,shownMultiplier=0;
  if(normalizedPhase==='CRASHED'){
   if(row.target<=current){status='cashed_out';shownMultiplier=row.target;payout=Math.min(25000000,Math.floor(row.stake*row.target));}
   else status='lost';
  }else if(normalizedPhase==='FLYING'&&current>=row.target){
   status='cashed_out';shownMultiplier=row.target;payout=Math.min(25000000,Math.floor(row.stake*row.target));
  }
  return {...row,status,payout,multiplier:shownMultiplier};
 });
}
function klsbetDemoActiveCount(rows){return (rows||[]).filter(row=>row.is_demo&&row.status==='active').length;}
function klsbetDemoPayoutTotal(rows){return (rows||[]).filter(row=>row.is_demo&&row.status==='cashed_out').reduce((sum,row)=>sum+Math.max(0,Number(row.payout)||0),0);}
// Garde le cumul des gains monotone pendant un même tour : une réponse réseau
// plus ancienne ne peut pas faire redescendre le montant affiché. Le cumul repart
// du total communiqué pour le nouveau tour.
const KLSBET_ROUND_PAYOUT_MAX = new Map();
function klsbetStableRoundPayout(game, roundKey, amount){
 const key=`${game}:${String(roundKey??'unknown')}`;
 const value=Math.max(0,Math.floor(Number(amount)||0));
 const previous=KLSBET_ROUND_PAYOUT_MAX.get(game);
 if(!previous || previous.key!==key){KLSBET_ROUND_PAYOUT_MAX.set(game,{key,value});return value;}
 previous.value=Math.max(previous.value,value);
 return previous.value;
}
// Affiche progressivement le total réellement calculé (aucun montant inventé).
const KLSBET_MONEY_ANIMATIONS = new WeakMap();
function klsbetAnimateMoney(element, target){
 if(!element)return;
 const end=Math.max(0,Math.floor(Number(target)||0));
 const previous=KLSBET_MONEY_ANIMATIONS.get(element);
 if(previous?.frame)cancelAnimationFrame(previous.frame);
 const start=previous?.value ?? (Number(String(element.textContent||'').replace(/[^0-9]/g,'')) || 0);
 const began=performance.now(),duration=1800;
 const state={value:start,frame:0};
 KLSBET_MONEY_ANIMATIONS.set(element,state);
 const tick=now=>{
  const progress=Math.min(1,(now-began)/duration);
  const eased=1-Math.pow(1-progress,3);
  state.value=Math.round(start+(end-start)*eased);
  element.textContent=state.value.toLocaleString('fr-FR')+' MGA';
  if(progress<1)state.frame=requestAnimationFrame(tick);
  else {state.value=end;state.frame=0;element.textContent=end.toLocaleString('fr-FR')+' MGA';}
 };
 state.frame=requestAnimationFrame(tick);
}


// Aviator DEMO local : provably-fair vérifiable côté navigateur, crédits démo uniquement.
// Important : la seed secrète est générée côté client. Ce mécanisme est pédagogique
// et vérifiable, mais ne constitue PAS une preuve opérateur indépendante pour de l'argent réel.
const aviatorCashGame = (() => {
  const fmt=n=>Math.round(Number(n)||0).toLocaleString('fr-FR');
  const el=id=>document.getElementById(id);
  let round=null, bets={one:null,two:null}, placingBets={one:false,two:false}, phase='WAITING', currentMultiplier=1, pollTimer=null, tickTimer=null, aviatorFrame=null, busy=false, lastRoundId=null, lastCountdownSecond=null, serverOffsetMs=0, publicActivity={current:[],previous:[],top:null,history:[],participants:0}, activityTab='current', activityPage=0, lastActivityRoundId=null, lastActivityAt=0, autoBetRound={one:null,two:null}, autoCashoutBusy={one:false,two:false};
  const setMessage=(msg)=>{if(el('gameMessage'))el('gameMessage').textContent=msg;};
  function updateWallet(){if(el('aviatorBalance'))el('aviatorBalance').textContent=`${fmt(cashBalance)} MGA`;}
  function setPlane(mult){const progress=Math.min(1,Math.max(0,(mult-1)/8));const plane=el('livePlane');if(!plane)return;plane.style.left=`${17+progress*68}%`;plane.style.top=`${60-progress*43}%`;plane.classList.add('plane-flying');el('aviatorCurve')?.classList.add('path-active');}
  function resetPlane(){const plane=el('livePlane');if(!plane)return;plane.style.left='17%';plane.style.top='60%';plane.classList.remove('plane-flying');el('aviatorCurve')?.classList.remove('path-active');}
  function updateCards(){
    ['one','two'].forEach(key=>{const bet=bets[key],card=document.querySelector(`[data-demo-bet="${key}"]`)?.closest('.aviator-bet-card');if(!card)return;
      const input=card.querySelector('input[type="number"]'),stake=Math.floor(Number(input?.value||400));
      const place=card.querySelector(`[data-demo-bet="${key}"]`),cash=card.querySelector(`[data-demo-cashout="${key}"]`);
      if(place){
        const pending=bet?.status==='pending';
        const settled=bet&&['cashed_out','lost'].includes(bet.status);
        const active=bet?.status==='active';
        place.hidden=active||settled;
        place.disabled=phase!=='WAITING'||!!bet||placingBets[key]||stake<400||stake>500000||stake>cashBalance||pending||!!settled;
        place.innerHTML=pending?'En attente du tour':settled?(bet.status==='cashed_out'?'Cashout effectué':'Tour terminé'):`Miser <b>${fmt(stake)} MGA</b>`;
      }
      if(cash){cash.hidden=!bet||bet.status!=='active'||phase!=='FLYING';cash.disabled=!bet||bet.status!=='active';cash.innerHTML=`Cashout <b>${fmt((bet?.stake||0)*currentMultiplier)} MGA</b>`;}
    });
    const active=Object.values(bets).filter(b=>b?.status==='active');
    if(el('aviatorCurrentWin'))el('aviatorCurrentWin').textContent=`Gain potentiel : ${fmt(active.reduce((a,b)=>a+b.stake*currentMultiplier,0))} MGA`;
  }
  function applyState(data){
    if(!data)return;
    const previousPhase=phase;
    if(data.serverTime)serverOffsetMs=new Date(data.serverTime).getTime()-Date.now();
    const changed=lastRoundId!==data.round_id;
    if(changed){lastRoundId=data.round_id;resetPlane();}
    round=data;bets={one:null,two:null};(data.bets||[]).forEach(b=>{bets[b.slot]=b;});
    const now=Date.now()+serverOffsetMs,starts=new Date(data.starts_at).getTime();
    if(data.status==='crashed'){
      phase='CRASHED';currentMultiplier=Number(data.crash_at||1);
      if(el('liveMultiplier'))el('liveMultiplier').textContent=`${currentMultiplier.toFixed(2)}x`;
      if(el('liveStatus'))el('liveStatus').textContent='CRASH';
      setMessage((data.bets||[]).some(b=>b.status==='lost')?'PERDU — votre mise est perdue. Attendez le prochain tour.':'Tour terminé. Le prochain tour va commencer automatiquement.');
      if(el('liveCommit'))el('liveCommit').textContent=`Tour #${data.round_no} · Résultat serveur : ${currentMultiplier.toFixed(2)}x · Horodatage : ${data.crashed_at||'—'}.`;
    }else if(now<starts){
      const remaining=Math.max(0,(starts-now)/1000);
      const previousResult=aviatorHistoryRows?.[0];
      if(remaining>5.02 && previousResult){
        phase='CRASHED';currentMultiplier=Number(previousResult.crash_at||1);
        if(el('liveMultiplier'))el('liveMultiplier').textContent=`${currentMultiplier.toFixed(2)}x`;
        if(el('liveStatus'))el('liveStatus').textContent='TOUR TERMINÉ';
        setMessage('Résultat confirmé · prochain décollage dans 2 secondes.');
        resetPlane();
      }else{
        phase='WAITING';currentMultiplier=1;
        if(el('liveMultiplier'))el('liveMultiplier').textContent='1.00x';
        if(el('liveStatus'))el('liveStatus').textContent='MISES OUVERTES';
        const countdown=Math.max(0,Math.ceil(remaining));
        setMessage(countdown>0?`DÉCOLLAGE DANS ${countdown}`:'GO MG');
        resetPlane();
      }
    }else{
      phase='FLYING';currentMultiplier=Math.min(Number(data.crash_at||Infinity),Math.exp(((now-starts)/1000)*0.07));
      if(el('liveMultiplier'))el('liveMultiplier').textContent=`${currentMultiplier.toFixed(2)}x`;
      if(el('liveStatus'))el('liveStatus').textContent='EN VOL';
      setMessage('Le tour continue. Vous pouvez encaisser vos mises actives.');setPlane(currentMultiplier);
    }
    if(el('liveRound'))el('liveRound').textContent=`#${String(data.round_no).padStart(8,'0')}`;
    if(el('liveClock'))el('liveClock').textContent=new Date(Date.now()+serverOffsetMs).toLocaleTimeString('fr-FR',{hour12:false});
    if(el('nextRound'))el('nextRound').textContent=`#${Number(data.round_no)+1}`;
    if(changed || previousPhase!==phase){KLSBET_AUDIO.play('aviator',phase);lastCountdownSecond=null;}
    updateWallet();updateCards();renderActivity();
    if(phase==='WAITING'){
      ['one','two'].forEach(key=>{
        const toggle=document.querySelector(`[data-auto-bet="${key}"]`);
        if(toggle?.checked && autoBetRound[key]!==data.round_id && !bets[key]){
          autoBetRound[key]=data.round_id;
          setTimeout(()=>{if(phase==='WAITING'&&round?.round_id===data.round_id&&!bets[key])placeBet(key);},150);
        }
      });
    }
  }
  // Activité publique : uniquement les mises réellement enregistrées dans Supabase.
  function renderActivity(){
    const demoPhase=phase==='CRASHED'?'CRASHED':phase==='FLYING'?'FLYING':'WAITING';
    const demoRows=klsbetBuildDemoPlayers('aviator',round?.round_id||round?.round_no,demoPhase,currentMultiplier);
    const realActive=Number(publicActivity.active_participants??publicActivity.participants??0);
    const realTotal=Number(publicActivity.participants||0);
    const count=el('aviatorScenePlayerCount');
    if(count){count.textContent=klsbetSimulatedPlayerCount('aviator',round?.round_id||round?.round_no,phase);count.title='Compteur de joueurs simulé';count.setAttribute('aria-label','Compteur de joueurs simulé');}
    const ownPayout=(Array.isArray(bets)?bets:Object.values(bets)).filter(b=>b&&b.status==='cashed_out').reduce((sum,b)=>sum+Number(b.payout||0),0);
    if(el('roundTotalStake'))klsbetAnimateMoney(el('roundTotalStake'),ownPayout);
  }
  async function refreshPublicActivity(){
    if(!sb||!currentUser?.id)return;
    if(!round?.round_id)return;
    const data=await api(`/aviator/round/${encodeURIComponent(round.round_id)}/activity`);
    publicActivity=data||publicActivity;
    const stats=await api(`/aviator/round/${encodeURIComponent(round.round_id)}/stats`);
    if(stats){publicActivity.participants=Number(stats.participants||0);publicActivity.active_participants=Number(stats.active_participants||0);publicActivity.total_stake=Number(stats.total_stake||0);publicActivity.total_payout=Number(stats.total_payout||0);}
    renderActivity();
  }
  let aviatorHistoryRows=[];
  let aviatorHistorySignature='';
  let aviatorHistoryLoading=false;
  let aviatorHistoryLastRefresh=0;
  function aviatorHistoryButton(x){
    const mult=Number(x.crash_at||0),tone=mult<2?'mult-yellow':mult<10?'mult-green':'mult-red';
    return `<button type="button" class="aviator-history-item ${tone}" data-aviator-proof-round="${escapeHtml(x.round_id)}"><b>${mult.toFixed(2)}x</b><small>#${escapeHtml(x.round_no)}</small></button>`;
  }
  function renderAviatorHistory(){
    const list=el('aviatorHistoryStrip');if(!list)return;
    const firstTen=aviatorHistoryRows.slice(0,10);
    const groups=[firstTen.slice(0,5),firstTen.slice(5,10)];
    const html=groups.map((group,index)=>group.length?`<div class="aviator-history-group" aria-label="${index===0?'Cinq tours les plus récents':'Cinq tours suivants'}">${group.map(aviatorHistoryButton).join('')}</div>`:'').join('')||'<p class="aviator-history-empty">Aucun tour clôturé disponible.</p>';
    if(list.dataset.rendered!==html){list.innerHTML=html;list.dataset.rendered=html;}
    const pagination=el('aviatorHistoryPagination');if(pagination)pagination.hidden=aviatorHistoryRows.length<=10;
    if(el('aviatorHistoryPageLabel'))el('aviatorHistoryPageLabel').textContent=`${Math.min(10,aviatorHistoryRows.length)} derniers tours affichés`;
    if(el('aviatorHistoryPageToggle'))el('aviatorHistoryPageToggle').textContent='Voir les 20 autres';
    const more=el('aviatorHistoryMoreList');
    if(more){const rest=aviatorHistoryRows.slice(10,30);const moreHtml=rest.length?rest.map(aviatorHistoryButton).join(''):'<p class="aviator-history-empty">Aucun autre tour disponible.</p>';if(more.dataset.rendered!==moreHtml){more.innerHTML=moreHtml;more.dataset.rendered=moreHtml;}}
  }
  async function loadAviatorHistory(force=false){
    const list=el('aviatorHistoryStrip');if(!list||!sb||aviatorHistoryLoading)return;
    const now=Date.now();if(!force&&now-aviatorHistoryLastRefresh<3500)return;
    aviatorHistoryLastRefresh=now;aviatorHistoryLoading=true;
    if(!list.dataset.rendered)list.innerHTML='<p class="aviator-history-empty">Chargement des tours clôturés…</p>';
    try{
      const data=await api('/aviator/proofs?limit=30');
      const rows=Array.isArray(data)?data:[];
      const signature=rows.map(x=>`${x.round_id}:${x.crash_at}:${x.round_no}`).join('|');
      if(signature!==aviatorHistorySignature){aviatorHistorySignature=signature;aviatorHistoryRows=rows;renderAviatorHistory();}
      else if(!list.dataset.rendered){renderAviatorHistory();}
    }catch(error){if(!list.dataset.rendered)list.innerHTML=`<p class="aviator-history-empty">Historique indisponible : ${escapeHtml(error.message||'erreur de chargement')}</p>`;}
    finally{aviatorHistoryLoading=false;}
  }
  function closeAviatorHistory(){const modal=el('aviatorHistoryModal');if(modal){modal.hidden=true;document.body.classList.remove('aviator-history-open');}}
  el('aviatorHistoryPageToggle')?.addEventListener('click',()=>{const modal=el('aviatorHistoryModal');if(modal){renderAviatorHistory();modal.hidden=false;document.body.classList.add('aviator-history-open');}});
  document.addEventListener('click',event=>{if(event.target.closest('[data-aviator-history-close]'))closeAviatorHistory();});
  function closeAviatorProof(){const modal=el('aviatorProofModal');if(modal){modal.hidden=true;document.body.classList.remove('aviator-proof-open');}}
  document.addEventListener('click',event=>{
    const item=event.target.closest('[data-aviator-proof-round]');
    if(item){closeAviatorHistory();const modal=el('aviatorProofModal');if(modal){modal.hidden=false;modal.dataset.roundId=item.dataset.aviatorProofRound;document.body.classList.add('aviator-proof-open');}cachedProof=null;if(el('proofRevealPanel'))el('proofRevealPanel').hidden=true;if(el('verifyAviatorProof'))el('verifyAviatorProof').disabled=true;loadAviatorProof(item.dataset.aviatorProofRound);}
    if(event.target.closest('[data-aviator-proof-close]'))closeAviatorProof();
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape'){closeAviatorProof();closeAviatorHistory();}});
  let cachedProof=null;
  const proofStatus=(message,type='')=>{const node=el('aviatorProofStatus');if(node){node.textContent=message;node.className=`aviator-proof-status ${type?`is-${type}`:''}`;}};
  const hexBytes=hex=>new Uint8Array((hex.match(/.{1,2}/g)||[]).map(x=>parseInt(x,16)));
  async function sha256Hex(bytes){const digest=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');}
  async function verifyProofLocally(proof){
    if(!crypto?.subtle)throw new Error('Web Crypto indisponible. Ouvrez le site en HTTPS.');
    const seedBytes=new TextEncoder().encode(proof.server_seed);
    const commitment=await sha256Hex(seedBytes);
    if(commitment!==String(proof.server_seed_hash).toLowerCase())return {ok:false,reason:'Le Server Seed ne correspond pas au hash publié.'};
    const key=await crypto.subtle.importKey('raw',hexBytes(proof.server_seed),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const payload=new TextEncoder().encode(`${proof.client_seed}:${proof.nonce}`);
    const digest=new Uint8Array(await crypto.subtle.sign('HMAC',key,payload));
    const digestHex=[...digest].map(x=>x.toString(16).padStart(2,'0')).join('');
    const roll=BigInt(`0x${digestHex.slice(0,14)}`), bucket=Number(roll%1000000n), quotient=roll/1000000n;
    let cents;
    if(bucket<650000)cents=101n+(quotient%99n);
    else if(bucket<900000)cents=200n+(quotient%300n);
    else if(bucket<990000)cents=500n+(quotient%500n);
    else if(bucket<999000)cents=1000n+(quotient%4000n);
    else cents=5000n+(quotient%95001n);
    const expected=Number(cents)/100, actual=Number(proof.crash_at);
    return {ok:Math.abs(expected-actual)<0.000001,expected,actual,reason:Math.abs(expected-actual)<0.000001?'Hash, HMAC et coefficient concordent.':'Le coefficient recalculé ne correspond pas au résultat serveur.'};
  }
  async function loadAviatorProof(selectedRoundId){
    const targetRoundId=selectedRoundId||el('aviatorProofModal')?.dataset.roundId||round?.round_id;
    if(!targetRoundId){proofStatus('Choisissez un tour ou attendez un tour actif.','error');return;}
    const load=el('loadAviatorProof'),verify=el('verifyAviatorProof');if(load)load.disabled=true;
    try{
      const data=await api(`/aviator/proof/${encodeURIComponent(targetRoundId)}`);
      if(!data?.available){cachedProof=null;proofStatus(data?.message||'Preuve indisponible pour ce tour.','error');return;}
      cachedProof=data;
      if(el('proofServerHash'))el('proofServerHash').textContent=data.server_seed_hash||'—';
      if(el('proofClientSeed'))el('proofClientSeed').textContent=data.client_seed||'—';
      if(el('proofNonce'))el('proofNonce').textContent=String(data.nonce??'—');
      if(el('proofRoundNo'))el('proofRoundNo').textContent=String(data.round_no??'—');
      const revealed=!!data.revealed&&!!data.server_seed;
      if(el('proofRevealPanel'))el('proofRevealPanel').hidden=!revealed;
      if(revealed){if(el('proofServerSeed'))el('proofServerSeed').textContent=data.server_seed;if(el('proofCrashAt'))el('proofCrashAt').textContent=`${Number(data.crash_at).toFixed(2)}x`;}
      if(verify)verify.disabled=!revealed;
      proofStatus(revealed?'Server Seed révélé. Vous pouvez vérifier le résultat sur cet appareil.':'Engagement enregistré. Le Server Seed sera révélé après la clôture du tour.','');
    }catch(error){proofStatus(error.message||'Impossible de charger la preuve.','error');}
    finally{if(load)load.disabled=false;}
  }
  async function loadProofHistory(){
    const button=el('loadProofHistory'),select=el('proofHistorySelect');
    if(button)button.disabled=true;
    try{
      const data=await api('/aviator/proofs?limit=50');
      if(!select)return;
      const rows=Array.isArray(data)?data:[];
      select.innerHTML='<option value="">Choisir un tour clôturé</option>'+rows.map(x=>`<option value="${escapeHtml(x.round_id)}">Tour #${escapeHtml(x.round_no)} · ${x.status==='crashed'&&x.crash_at!=null?Number(x.crash_at).toFixed(2)+'x':'En cours'} · ${escapeHtml(String(x.server_seed_hash||'').slice(0,12))}…</option>`).join('');
      proofStatus(rows.length?`${rows.length} preuves chargées. Sélectionnez un tour puis cliquez sur « Afficher la preuve ».`:'Aucune preuve historique disponible.',rows.length?'':'error');
    }catch(error){proofStatus(error.message||'Impossible de charger l’historique des preuves.','error');}
    finally{if(button)button.disabled=false;}
  }
  el('loadAviatorProof')?.addEventListener('click',()=>loadAviatorProof());
  el('verifyAviatorProof')?.addEventListener('click',async()=>{
    if(!cachedProof?.server_seed)return;
    const button=el('verifyAviatorProof');button.disabled=true;
    try{const result=await verifyProofLocally(cachedProof);proofStatus(result.ok?`VÉRIFIÉ ✓ — ${result.reason} Coefficient recalculé : ${result.expected.toFixed(2)}x.`:`ÉCHEC ✕ — ${result.reason}` ,result.ok?'success':'error');}
    catch(error){proofStatus(error.message||'Erreur pendant la vérification locale.','error');}
    finally{button.disabled=false;}
  });
  async function refreshState(){
    if(busy||!currentUser?.id||!sb)return;busy=true;
    try{const data=await api('/aviator/state');const previousRoundId=lastActivityRoundId;const previousPhase=phase;applyState(data);const now=Date.now();const roundChanged=previousRoundId!==data.round_id;const roundJustFinished=String(data.status||'').toLowerCase()==='crashed'&&previousPhase!=='CRASHED';if(roundJustFinished)await loadAviatorHistory(true);else await loadAviatorHistory(false);if(roundChanged||now-lastActivityAt>3000){lastActivityRoundId=data.round_id;lastActivityAt=now;await refreshPublicActivity();if(roundChanged){cachedProof=null; if(el('proofRevealPanel'))el('proofRevealPanel').hidden=true; if(el('verifyAviatorProof'))el('verifyAviatorProof').disabled=true;} if(roundChanged || (data.status==='crashed' && !cachedProof?.revealed)){await loadAviatorProof();}}await refreshCashBalance();}
    catch(e){if(el('liveStatus'))el('liveStatus').textContent='CONNEXION';setMessage(e.message||'Connexion au serveur impossible.');}
    finally{busy=false;}
  }
  window.addEventListener('online',()=>{refreshState();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&document.querySelector('[data-view="game"]:not([hidden])')){refreshState();}});
  async function refreshCashBalance(){
    if(!currentUser?.id||!sb)return;
    const {data,error}=await sb.from('cash_wallets').select('balance').eq('user_id',currentUser.id).maybeSingle();
    if(!error){cashBalance=Number(data?.balance||0);updateWallet();}
  }
  async function placeBet(key){
    if(!['one','two'].includes(key)||phase!=='WAITING'||bets[key]||placingBets[key])return;
    const button=document.querySelector(`[data-demo-bet="${key}"]`);
    const input=button?.closest('.aviator-bet-card')?.querySelector('input[type="number"]');
    const stake=Math.floor(Number(input?.value||400));
    if(!currentUser?.id){showNotice('Connectez-vous pour jouer.','error');return;}
    if(!Number.isSafeInteger(stake)||stake<400||stake>500000){showNotice('Mise invalide : 400 à 500 000 MGA.','error');return;}
    placingBets[key]=true;updateCards();
    try{
      const data=await api('/aviator/bet',{method:'POST',body:JSON.stringify({slot:key,stake})});
      cashBalance=Number(data.balance);
      showNotice(data.queued?`Mise ${key==='one'?'1':'2'} enregistrée pour le prochain tour : ${fmt(stake)} MGA.`:`Mise ${key==='one'?'1':'2'} de ${fmt(stake)} MGA enregistrée.`,'success');
      await refreshState();
    }catch(e){showNotice(e.message||'Impossible d’enregistrer la mise.','error');await refreshCashBalance();}
    finally{placingBets[key]=false;updateCards();}
  }
  async function cashout(key){
    const bet=bets[key];if(phase!=='FLYING'||!bet||bet.status!=='active')return;
    try{
      const data=await api('/aviator/cashout',{method:'POST',body:JSON.stringify({betId:bet.id})});
      cashBalance=Number(data.balance);bet.status='cashed_out';bet.payout=Number(data.payout||0);bet.cashout_multiplier=Number(data.multiplier||0);
      updateWallet();updateCards();showNotice(data.payout_capped?`Plafond de gains de 25 000 000 MGA atteint pour ce tour. Versement : ${fmt(data.payout)} MGA.`:`Cashout réussi : ${fmt(data.payout)} MGA à ${Number(data.multiplier).toFixed(2)}x.`,'success');
      // Rafraîchissement immédiat : le cashout enregistré par Supabase apparaît aussitôt dans Toutes les mises.
      await refreshPublicActivity();
      await refreshState();
      await refreshPublicActivity();
    }catch(e){showNotice(e.message||'Cashout refusé.','error');await refreshState();}
  }
  document.querySelectorAll('[data-demo-bet]').forEach(btn=>btn.addEventListener('click',()=>placeBet(btn.dataset.demoBet)));
  document.querySelectorAll('[data-demo-cashout]').forEach(btn=>btn.addEventListener('click',()=>cashout(btn.dataset.demoCashout)));
  ['demoStakeOne','demoStakeTwo'].forEach(id=>el(id)?.addEventListener('input',updateCards));
  function start(){
    if(pollTimer){KLSBET_AUDIO.play('aviator',phase);return;}
    KLSBET_AUDIO.unlock();updateWallet();refreshState();
    pollTimer=setInterval(refreshState,700);
    const animate=()=>{
      if(phase==='WAITING'&&round){
        const remaining=Math.max(0,Math.ceil((new Date(round.starts_at).getTime()-(Date.now()+serverOffsetMs))/1000));
        if(remaining!==lastCountdownSecond){lastCountdownSecond=remaining;KLSBET_AUDIO.countdown('aviator',remaining);}
        setMessage(remaining>0?`DÉCOLLAGE DANS ${remaining}`:'GO MG');
      }else if(phase==='FLYING'&&round){
        lastCountdownSecond=null;
        const elapsed=(Date.now()+serverOffsetMs-new Date(round.starts_at).getTime())/1000;
        // Same frame-driven interpolation style as JetAv: server-synchronised clock,
        // smooth repaint every animation frame, no dependency on the 700ms poll.
        currentMultiplier=Math.min(Number(round.crash_at||Infinity),Math.exp(Math.max(0,elapsed)*0.07));
        if(el('liveMultiplier'))el('liveMultiplier').textContent=`${currentMultiplier.toFixed(2)}x`;
        setPlane(currentMultiplier);updateCards();
        ['one','two'].forEach(key=>{
          const target=Number(document.querySelector(`[data-auto-cashout="${key}"]`)?.value||0);
          const bet=bets[key];
          if(document.querySelector(`[data-auto-cashout-enabled="${key}"]`)?.checked&&target>=1.01&&bet?.status==='active'&&currentMultiplier>=target&&!autoCashoutBusy[key]){
            autoCashoutBusy[key]=true;cashout(key).finally(()=>{autoCashoutBusy[key]=false;});
          }
        });
      }
      if(pollTimer)aviatorFrame=requestAnimationFrame(animate);
    };
    aviatorFrame=requestAnimationFrame(animate);
  }
  return {start,stop(){clearInterval(pollTimer);clearInterval(tickTimer);if(aviatorFrame)cancelAnimationFrame(aviatorFrame);pollTimer=tickTimer=aviatorFrame=null;}};
})();
function startLive() { KLSBET_AUDIO.unlock(); aviatorCashGame.start(); }
$('#backGames').addEventListener('click', () => showView('games'));

document.addEventListener('visibilitychange', () => { if (!document.hidden && document.querySelector('[data-view="game"]:not([hidden])')) { /* animation utilise l'horloge locale */ } });
window.addEventListener('online', () => { if (token) refreshAccount(); });

document.querySelectorAll('[data-amount-step]').forEach(button => button.addEventListener('click', () => {
  const input = button.closest('.aviator-bet-card')?.querySelector('input[type="number"]');
  if (!input) return;
  input.value = String(Math.max(400, Math.min(500000, Number(input.value || 400) + Number(button.dataset.amountStep))));
  input.dispatchEvent(new Event('input', {bubbles:true}));
}));
document.querySelectorAll('[data-stake-target]').forEach(button => button.addEventListener('click', () => {
  const input = document.getElementById(button.dataset.stakeTarget);
  if (input) { input.value = button.dataset.stake; input.dispatchEvent(new Event('input', {bubbles:true})); }
}));
['demoStakeOne','demoStakeTwo'].forEach(id => {
  const input=document.getElementById(id);
  input?.addEventListener('change',()=>{ input.value=String(Math.max(400,Math.min(500000,Math.floor(Number(input.value||400))))); });
});

(async function init() {
  if (!sb) { showView('auth'); showNotice('Impossible de charger Supabase. Vérifiez votre connexion Internet.','error'); return; }
  try {
    const {data:{session}}=await sb.auth.getSession();
    if (session) {
      token=session.access_token; refreshToken=session.refresh_token;
      localStorage.setItem('klsbet_token',token); localStorage.setItem('klsbet_refresh_token',refreshToken);
      const signedUser=session.user;
      if (signedUser) {
        currentUser={id:signedUser.id,email:signedUser.email,
          fullName:signedUser.user_metadata?.full_name || signedUser.email?.split('@')[0] || 'Joueur',
          role:'user',isSuspended:false};
        setUserUI();
      }
      // Ouvrir le menu immédiatement ; profil et portefeuille sont actualisés
      // après le rendu et ne peuvent plus laisser l'application bloquée sur Auth.
      await showView('menu');
      refreshAccount().catch(error=>console.warn('Actualisation du compte au démarrage:',error));
    } else showView('auth');
  } catch(error) {
    console.warn('Initialisation MadBet:',error);
    showView('auth');
    showNotice('Connexion au service momentanément indisponible. Réessayez.','error');
  }
})();


// Protection contre la copie ordinaire du texte de l'interface (les champs restent éditables).
(function protectVisibleText(){
  const isFormField=target=>target instanceof Element && !!target.closest('input,textarea,select,[contenteditable="true"]');
  document.addEventListener('copy',event=>{if(!isFormField(event.target)) event.preventDefault();});
  document.addEventListener('cut',event=>{if(!isFormField(event.target)) event.preventDefault();});
  document.addEventListener('contextmenu',event=>{if(!isFormField(event.target)) event.preventDefault();});
  document.addEventListener('keydown',event=>{
    if(isFormField(event.target)) return;
    const key=event.key.toLowerCase();
    if((event.ctrlKey||event.metaKey)&&['c','x','a'].includes(key)) event.preventDefault();
  });
})();
/* MadBet FOOT VIRTUEL V2 — affichage séparé des matchs à venir et en direct.
   Lecture via la fonction Supabase V1. Aucun pari ni mouvement MGA dans cette version. */
(function(){
  const $v=id=>document.getElementById(id);
  let matches=[], competitions=[], selected=new Map(), builderMatches=new Set(), detailMatchId='', detailCloseTimer=null, filter='all', refreshTimer=null, clockTimer=null, eventSyncTimer=null, couponStage='selection', walletBalance=null, realtimeChannel=null, refreshDebounce=null, pages={upcoming:1,live:1}, eventPages={};
  const PAGE_SIZE=3, EVENT_PAGE_SIZE=5;
  // Conserve la même clé si le réseau coupe après le commit SQL : un nouvel essai
  // du même coupon ne peut donc pas débiter le portefeuille une seconde fois.
  let pendingBetSignature='', pendingBetRequestId='';
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const statusLabel=m=>m.status==='live'?`EN DIRECT · ${Number(m.minute)||0}'`:m.status==='finished'?'TERMINÉ':'À VENIR';
  function normalize(row){
    const md=row.market_data||{};
    const markets=Array.isArray(md)?md:(Array.isArray(md.markets)?md.markets:[]);
    return {id:row.match_id,competition:{id:row.competition_id||'other',name:row.competition||'Compétition'},
      home:{name:row.home_team||'Équipe domicile',short:row.home_team_id||''},away:{name:row.away_team||'Équipe extérieure',short:row.away_team_id||''},
      status:row.match_status==='scheduled'?'upcoming':row.match_status,minute:Number(row.match_minute)||0,
      score:row.home_score==null?null:{home:Number(row.home_score)||0,away:Number(row.away_score)||0},scheduledAt:row.scheduled_at,
      startedAt:row.started_at||null,finishedAt:row.finished_at||null,markets,events:Array.isArray(row.events)?row.events:[]};
  }
  async function loadRows(status='all'){
    const payload=await api('/virtual/markets');
    const rows=(payload?.matches||[]).map(m=>({match_id:m.id,competition_id:m.competition?.id,competition:m.competition?.name,home_team:m.home?.name,home_team_id:m.home?.short,away_team:m.away?.name,away_team_id:m.away?.short,match_status:m.status==='upcoming'?'scheduled':m.status,match_minute:m.minute,home_score:m.score?.home,away_score:m.score?.away,scheduled_at:m.kickoff,market_data:m.markets,events:Array.isArray(m.events)?m.events:[]}));
    return rows.map(normalize).filter(m=>status==='all'||m.status===status);
  }
  function renderFilters(){
    const el=$v('vfCompetitions');if(!el)return;
    const ids=[...new Map(matches.map(m=>[m.competition.id,m.competition])).entries()].map(x=>x[1]);
    el.innerHTML=`<button type="button" data-vf-filter="all" class="${filter==='all'?'active':''}">Tous</button>`+
      ids.map(c=>`<button type="button" data-vf-filter="${esc(c.id)}" class="${filter===c.id?'active':''}">${esc(c.name)}</button>`).join('');
  }
  function matchStats(m){
    const ev=Array.isArray(m.events)?m.events:[];
    const goals=ev.filter(e=>e.type==='goal'||e.event_type==='goal').length;
    const yellow=ev.filter(e=>e.type==='yellow_card'||e.event_type==='yellow_card').length;
    const red=ev.filter(e=>e.type==='red_card'||e.event_type==='red_card').length;
    return `<div class="vf-stats-strip"><span>⚽ Buts <b>${goals}</b></span><span>🟨 Cartons jaunes <b>${yellow}</b></span><span>🟥 Cartons rouges <b>${red}</b></span><span>Événements <b>${ev.length}</b></span></div>`;
  }
  function eventMarkup(m){
    const events=(m.events||[]).filter(e=>['goal','yellow_card','red_card'].includes(e.type||e.event_type)).sort((a,b)=>Number(a.minute??a.event_minute)-Number(b.minute??b.event_minute));
    if(!events.length)return '<div class="vf-no-events">Aucun événement enregistré pour le moment.</div>';
    const total=Math.max(1,Math.ceil(events.length/EVENT_PAGE_SIZE)),page=Math.min(Math.max(1,Number(eventPages[m.id]||1)),total);eventPages[m.id]=page;
    const slice=events.slice((page-1)*EVENT_PAGE_SIZE,page*EVENT_PAGE_SIZE);
    const rows=slice.map(e=>{const type=e.type||e.event_type,side=e.team||e.team_side;return `<div class="vf-event"><b>${Number(e.minute??e.event_minute)||0}'</b><span>${type==='goal'?'⚽':type==='yellow_card'?'🟨':'🟥'} ${esc(e.player||e.player_name||e.description||'Événement')}</span><small>${side==='home'?esc(m.home.name):side==='away'?esc(m.away.name):''}</small></div>`;}).join('');
    const nav=events.length>EVENT_PAGE_SIZE?`<nav class="vf-pagination vf-event-pagination"><button type="button" data-vf-event-page="${esc(m.id)}" data-page-dir="-1" ${page===1?'disabled':''}>‹ Précédent</button><span>Page ${page} / ${total}</span><button type="button" data-vf-event-page="${esc(m.id)}" data-page-dir="1" ${page===total?'disabled':''}>Suivant ›</button></nav>`:'';
    return `<div class="vf-events">${rows}</div>${nav}`;
  }
  async function syncLiveEvents(){ /* Le moteur virtuel actuel ne publie pas de flux d'événements détaillés. */ }
  function formatKickoff(value){if(!value)return 'Horaire à confirmer';const d=new Date(value);return Number.isNaN(d.getTime())?'Horaire à confirmer':d.toLocaleString('fr-FR',{timeZone:'Indian/Antananarivo',hour12:false,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}
  function renderCard(m,isLive){
    const status=isLive?`<b class="vf-match-live">${statusLabel(m)}</b>`:`<b class="vf-match-upcoming">${statusLabel(m)}</b>`;
    const score=isLive?`${m.score?.home??0} – ${m.score?.away??0}`:'VS';
    const primary=(m.markets||[]).find(x=>x.id==='1x2')||(m.markets||[])[0];
    const marketHtml=!isLive&&primary?`<div class="vf-quick-odds">${(primary.selections||[]).slice(0,3).map(sel=>{const key=`${m.id}:${primary.id}:${sel.id}`,active=selected.has(key);return `<button type="button" class="vf-odd ${active?'selected':''}" data-vf-pick="${esc(m.id)}" data-market="${esc(primary.id)}" data-selection="${esc(sel.id)}"><span>${esc(sel.label)}</span><b>${esc(sel.odds)}</b></button>`;}).join('')}</div>`:isLive?'<div class="vf-live-card-note">Suivez le score et les événements dans la fiche du match.</div>':'';
    return `<article class="vf-match-card"><div class="vf-match-meta"><span>${esc(m.competition.name)}</span>${status}</div>
      <div class="vf-teams"><div><b>${esc(m.home.name)}</b><small>${esc(m.home.short)}</small></div><strong class="${isLive?'vf-live-score':''}">${score}</strong><div><b>${esc(m.away.name)}</b><small>${esc(m.away.short)}</small></div></div>
      ${isLive?`<div class="vf-live-match-clock"><span>⏱ <b data-live-minute="${esc(m.id)}" data-started-at="${esc(m.startedAt||'')}">${Number(m.minute)||0}'</b> · <span data-live-clock="${esc(m.id)}" data-started-at="${esc(m.startedAt||'')}">00:00</span></span><span class="vf-local-clock">Heure Madagascar : <b data-local-clock>--:--:--</b></span></div>${matchStats(m)}<div class="vf-live-events"><h4>Événements du match</h4>${eventMarkup(m)}</div><button type="button" class="vf-detail-open" data-vf-detail="${esc(m.id)}">Suivre le match ↗</button>`:`<div class="vf-kickoff">Coup d’envoi : <b>${formatKickoff(m.scheduledAt)}</b><span class="vf-countdown" data-kickoff="${esc(m.scheduledAt||'')}"></span></div><div class="vf-card-actions"><button type="button" class="vf-detail-open" data-vf-detail="${esc(m.id)}">Voir le match et toutes les cotes ↗</button><button type="button" class="vf-builder-toggle-button ${builderMatches.has(m.id)?'active':''}" data-vf-builder="${esc(m.id)}">${builderMatches.has(m.id)?'✓ Builder activé':'＋ Builder Bet'}</button></div>${marketHtml}`}
    </article>`;
  }
  function renderMatches(){
    const upcoming=$v('vfUpcoming'),live=$v('vfLive');if(!upcoming||!live)return;
    const filtered=matches.filter(m=>filter==='all'||m.competition.id===filter);
    const u=filtered.filter(m=>m.status==='upcoming').sort((a,b)=>String(a.scheduledAt||'').localeCompare(String(b.scheduledAt||'')));
    const l=filtered.filter(m=>m.status==='live').sort((a,b)=>String(a.startedAt||a.scheduledAt||'').localeCompare(String(b.startedAt||b.scheduledAt||'')));
    const renderPage=(rows,key,isLive)=>{const total=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));pages[key]=Math.min(Math.max(1,pages[key]),total);const start=(pages[key]-1)*PAGE_SIZE;const slice=rows.slice(start,start+PAGE_SIZE);const html=slice.length?slice.map(m=>renderCard(m,isLive)).join(''):`<div class="vf-loading">${isLive?'Tsy misy match mandeha amin’izao.':'Tsy misy match ho avy amin’izao.'}</div>`;const nav=rows.length>PAGE_SIZE?`<nav class="vf-pagination" aria-label="Pagination ${key}"><button type="button" data-vf-page="${key}" data-page-dir="-1" ${pages[key]===1?'disabled':''}>‹ Précédent</button><span>Page <b>${pages[key]}</b> / ${total} · ${rows.length} matchs</span><button type="button" data-vf-page="${key}" data-page-dir="1" ${pages[key]===total?'disabled':''}>Suivant ›</button></nav>`:'';return html+nav;};
    upcoming.innerHTML=renderPage(u,'upcoming',false);live.innerHTML=renderPage(l,'live',true);tickClocks();if(detailMatchId)renderMatchDetail();
  }
  function tickClocks(){
    const now=Date.now();document.querySelectorAll('[data-kickoff]').forEach(node=>{const t=Date.parse(node.dataset.kickoff||'');if(!Number.isFinite(t))return;const left=t-now;if(left>0){const sec=Math.floor(left/1000),h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60),s=sec%60;node.textContent=` · Débute dans ${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;}else node.textContent=' · Début imminent';});
    const local=new Date(now).toLocaleTimeString('fr-FR',{timeZone:'Indian/Antananarivo',hour12:false});document.querySelectorAll('[data-local-clock]').forEach(n=>n.textContent=local);
    document.querySelectorAll('[data-live-clock]').forEach(node=>{const start=Date.parse(node.dataset.startedAt||'');if(!Number.isFinite(start))return;const sec=Math.max(0,Math.floor((now-start)/1000));node.textContent=`${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;});
    // Synchronisé sur le moteur serveur : 90 minutes virtuelles en 120 secondes réelles.
    document.querySelectorAll('[data-live-minute]').forEach(node=>{const start=Date.parse(node.dataset.startedAt||'');if(!Number.isFinite(start))return;const elapsed=Math.max(0,now-start);const minute=Math.min(90,Math.floor(elapsed/1000*0.75));node.textContent=`${minute}'`;});
  }
  function combinedOdds(){return [...selected.values()].reduce((a,x)=>a*Number(x.odds||1),1);}
  function renderCoupon(){
    const items=$v('vfCouponItems');if(!items)return;const rows=[...selected.values()],total=combinedOdds();
    $v('vfSelectionCount').textContent=`${rows.length} sélection${rows.length>1?'s':''}`;
    $v('vfCouponLegCount').textContent=String(rows.length);
    items.innerHTML=rows.length?rows.map(x=>`<div class="vf-coupon-row"><span><b>${esc(x.home)} – ${esc(x.away)}</b><small>${esc(x.market)} · ${esc(x.label)}</small></span><b>${Number(x.odds).toFixed(2)}</b><button type="button" data-vf-remove="${esc(x.key)}" aria-label="Retirer cette sélection">×</button></div>`).join(''):'<p class="vf-empty-coupon">Choisissez une cote dans un match à venir.</p>';
    $v('vfCombinedOdds').textContent=rows.length?total.toFixed(2):'—';
    $v('vfValidateCoupon').disabled=!rows.length;
    $v('vfStakeOdds').textContent=rows.length?total.toFixed(2):'—';
    updateStakePreview();
  }
  function updateStakePreview(){
    const stake=Math.max(0,Number($v('vfStakeAmount')?.value)||0),total=combinedOdds();
    $v('vfStakePotential').textContent=selected.size&&stake?`${Math.round(stake*total).toLocaleString('fr-FR')} MGA`:'— MGA';
    $v('vfStakeBalance').textContent=walletBalance==null?'— MGA':`${Math.round(walletBalance).toLocaleString('fr-FR')} MGA`;
    const button=$v('vfPlaceBetPreview');if(button&&!button.dataset.busy){const valid=couponStage==='stake'&&selected.size>0&&Number.isSafeInteger(stake)&&stake>=1000&&stake<=500000&&walletBalance!==null&&stake<=walletBalance;button.disabled=!valid;button.textContent='Placer le pari';button.classList.toggle('vf-place-ready',valid);}
  }
  async function validateCoupon(){
    if(!selected.size)throw new Error('Choisissez au moins une cote.');
    matches=await loadRows('all');renderFilters();renderMatches();
    for(const pick of selected.values()){
      const match=matches.find(m=>m.id===pick.matchId);
      if(!match||match.status!=='upcoming')throw new Error('Un match a commencé ou n’est plus disponible. Actualisez votre coupon.');
      const market=match.markets.find(x=>x.id===pick.marketId),selection=market?.selections.find(x=>x.id===pick.selectionId);
      if(!selection||Number(selection.odds)!==Number(pick.odds))throw new Error('Une cote a changé. Veuillez vérifier votre sélection.');
    }
    couponStage='stake';$v('vfStakeStage').hidden=false;$v('vfCouponItems').hidden=true;$v('vfValidateCoupon').hidden=true;
    updateStakePreview();$v('vfStakeStage').scrollIntoView({behavior:'smooth',block:'center'});
  }
  async function placeBet(){
    if(couponStage!=='stake') throw new Error('Validez d’abord votre coupon.');
    if(!sb) throw new Error('Connexion Supabase indisponible.');
    const stake=Math.floor(Number($v('vfStakeAmount')?.value||0));
    if(!Number.isSafeInteger(stake)||stake<1000||stake>500000) throw new Error('La mise doit être comprise entre 1 000 et 500 000 MGA.');
    if(walletBalance===null) throw new Error('Solde indisponible. Reconnectez-vous puis actualisez.');
    const control=await sb.rpc('madbet_game_is_enabled',{p_game:'foot-virtuel'});
    if(control.error) throw control.error;
    if(control.data?.active===false) throw new Error(control.data.message||'Jeu en cours de mise à jour.');
    if(stake>walletBalance) throw new Error('Solde MGA insuffisant.');
    const selections=[...selected.values()].map(x=>({matchId:x.matchId,marketId:x.marketId,selectionId:x.selectionId,odds:Number(x.odds)}));
    if(!selections.length) throw new Error('Votre coupon est vide.');
    const button=$v('vfPlaceBetPreview');
    if(button?.dataset.busy==='1') return;
    if(button){button.dataset.busy='1';button.disabled=true;button.textContent='Validation sécurisée…';}
    try{
      const signature=JSON.stringify({stake,selections:selections.map(x=>({matchId:x.matchId,marketId:x.marketId,selectionId:x.selectionId,odds:x.odds})),builderMatchIds:[...builderMatches].sort()});
      if(!pendingBetRequestId||pendingBetSignature!==signature){
        pendingBetSignature=signature;
        pendingBetRequestId=(globalThis.crypto?.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16);}));
      }
      const data=await api('/virtual/bet',{method:'POST',body:JSON.stringify({requestId:pendingBetRequestId,stake,selections,builderMatchIds:[...builderMatches]})});
      if(!data?.ok) throw new Error(data?.error||'Placement du pari impossible.');
      pendingBetRequestId='';pendingBetSignature='';
      walletBalance=Number(data.balance);
      $v('vfWalletBalance').textContent=`${Math.round(walletBalance).toLocaleString('fr-FR')} MGA`;
      $v('vfWalletStatus').textContent='Solde mis à jour';
      updateStakePreview();
      selected.clear();couponStage='selection';
      $v('vfStakeStage').hidden=true;$v('vfCouponItems').hidden=false;$v('vfValidateCoupon').hidden=false;
      renderCoupon();
      showNotice(`Pari enregistré · ${Number(data.stake).toLocaleString('fr-FR')} MGA · Cote ${Number(data.combined_odds).toFixed(2)} · Gain potentiel ${Number(data.potential_payout).toLocaleString('fr-FR')} MGA. Référence : ${data.ticket_id}`,'success');
      await refreshWallet();
    }finally{
      if(button){delete button.dataset.busy;button.disabled=false;button.textContent='Placer le pari';}
    }
  }
  async function refreshWallet(){
    try{const {data:{user},error:authError}=await sb.auth.getUser();if(authError||!user)throw new Error('Session absente');const {data,error}=await sb.from('cash_wallets').select('balance').eq('user_id',user.id).maybeSingle();if(error)throw error;
      $v('vfWalletBalance').textContent=`${Math.round(Number(data?.balance)||0).toLocaleString('fr-FR')} MGA`;
      walletBalance=Number(data?.balance)||0;$v('vfWalletStatus').textContent='Solde du compte · consultation';updateStakePreview();
    }catch(e){walletBalance=null;$v('vfWalletBalance').textContent='— MGA';$v('vfWalletStatus').textContent='Solde indisponible';updateStakePreview();}
  }
  async function refreshMatches(){
    try{
      const current=await loadRows('all');
      const historyPayload=await api('/virtual/history');
      const history=(historyPayload?.matches||[]).map(m=>normalize({match_id:m.id,competition_id:m.competition?.id,competition:m.competition?.name,home_team:m.home?.name,home_team_id:m.home?.short,away_team:m.away?.name,away_team_id:m.away?.short,match_status:m.status,match_minute:m.minute,home_score:m.score?.home,away_score:m.score?.away,scheduled_at:m.kickoff,market_data:m.markets,events:m.events||[]}));
      matches=[...current,...history];competitions=[];renderFilters();renderMatches();
      const historyNode=$v('vfHistory');if(historyNode)historyNode.innerHTML=history.length?history.map(m=>`<button type="button" class="vf-history-row" data-vf-detail="${esc(m.id)}"><span><b>${esc(m.competition.name)}</b><small>${formatKickoff(m.scheduledAt)}</small></span><strong>${esc(m.home.name)} <em>${m.score?.home??0}–${m.score?.away??0}</em> ${esc(m.away.name)}</strong><i>Suivre ›</i></button>`).join(''):'<div class="vf-loading">Aucun résultat terminé pour le moment.</div>';
      $v('vfSyncStatus').textContent='Synchronisation automatique · 5 prochains matchs par compétition';
    }catch(e){$v('vfUpcoming').innerHTML=`<div class="vf-loading">Chargement impossible : ${esc(e.message||e)}</div>`;$v('vfLive').innerHTML='';$v('vfSyncStatus').textContent='Connexion indisponible';}
  }
  function scheduleRealtimeRefresh(){
    if(refreshDebounce)clearTimeout(refreshDebounce);
    refreshDebounce=setTimeout(()=>{refreshMatches();},450);
  }
  function connectRealtime(){
    if(!sb||typeof sb.channel!=='function')return;
    if(realtimeChannel){sb.removeChannel(realtimeChannel);realtimeChannel=null;}
    realtimeChannel=sb.channel('klsbet-virtual-football-v6')
      .on('postgres_changes',{event:'*',schema:'public',table:'klsbet_virtual_match_results'},scheduleRealtimeRefresh)
      .on('postgres_changes',{event:'*',schema:'public',table:'klsbet_virtual_match_events'},scheduleRealtimeRefresh)
      .subscribe();
  }
  function disconnectRealtime(){
    if(refreshDebounce){clearTimeout(refreshDebounce);refreshDebounce=null;}
    if(realtimeChannel&&sb){sb.removeChannel(realtimeChannel);realtimeChannel=null;}
  }
  function closeMatchDetail(){const panel=$v('vfMatchDetail');if(panel)panel.hidden=true;document.body.classList.remove('vf-detail-opened');detailMatchId='';if(detailCloseTimer){clearTimeout(detailCloseTimer);detailCloseTimer=null;}}
  function openMatchDetail(id){detailMatchId=id;renderMatchDetail();const panel=$v('vfMatchDetail');if(panel){panel.hidden=false;document.body.classList.add('vf-detail-opened');panel.scrollTop=0;}}
  function renderMatchDetail(){const panel=$v('vfMatchDetail');if(!panel||!detailMatchId)return;const m=matches.find(x=>x.id===detailMatchId);if(!m){panel.innerHTML='<p>Match introuvable.</p>';return;}const ev=eventMarkup(m);const mk=(m.markets||[]).map(group=>`<section class="vf-market"><b>${esc(group.name)}</b><div>${(group.selections||[]).map(x=>`<span class="vf-detail-odd">${esc(x.label)} <b>${esc(x.odds)}</b></span>`).join('')}</div></section>`).join('');panel.innerHTML=`<div class="vf-detail-head"><div><small>SUIVI DU MATCH · ${esc(m.competition.name)}</small><h2>${esc(m.home.name)} ${m.score?`${m.score.home} – ${m.score.away}`:'vs'} ${esc(m.away.name)}</h2><p>${esc(statusLabel(m))} · ${formatKickoff(m.scheduledAt)}</p></div><button type="button" data-vf-detail-close aria-label="Fermer">×</button></div>${m.status==='finished'?'<p class="vf-detail-finished">Match terminé · règlement automatique en cours.</p>':m.status==='live'?`<p class="vf-detail-live">Match en direct · ${Number(m.minute)||0}e minute</p>`:'<p>Match à venir · les sélections sont ouvertes.</p>'}<h3>Événements du match</h3>${ev}<h3>Marchés et cotes</h3>${mk}`;if(m.status==='finished'&&!detailCloseTimer){detailCloseTimer=setTimeout(closeMatchDetail,10000);}else if(m.status!=='finished'&&detailCloseTimer){clearTimeout(detailCloseTimer);detailCloseTimer=null;}}
  async function open(){try{const {data,error}=await sb.rpc('madbet_game_is_enabled',{p_game:'foot-virtuel'});if(error)throw error;if(data?.active===false){showGameMaintenance('Foot Virtuel',data.message||'Jeu en cours de mise à jour.');return;}}catch(e){showNotice(e.message||'État du jeu indisponible.','error');return;}showView('virtual-football');selected.clear();builderMatches.clear();closeMatchDetail();pages={upcoming:1,live:1};eventPages={};couponStage='selection';$v('vfStakeStage').hidden=true;$v('vfCouponItems').hidden=false;$v('vfValidateCoupon').hidden=false;renderCoupon();disconnectRealtime();refreshMatches();refreshWallet();if(refreshTimer)clearInterval(refreshTimer);if(eventSyncTimer)clearInterval(eventSyncTimer);if(clockTimer)clearInterval(clockTimer);eventSyncTimer=setInterval(syncLiveEvents,1500);clockTimer=setInterval(tickClocks,1000);refreshTimer=setInterval(refreshMatches,5000);}
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-vf-detail-close]')){closeMatchDetail();return;}
    if(e.target.closest('[data-open-virtual]')){e.preventDefault();open();return;}
    if(e.target.closest('[data-back-menu]')){if(refreshTimer)clearInterval(refreshTimer);if(clockTimer)clearInterval(clockTimer);if(eventSyncTimer)clearInterval(eventSyncTimer);disconnectRealtime();showView('menu');return;}
    const pg=e.target.closest('[data-vf-page]');if(pg&&!pg.disabled){const key=pg.dataset.vfPage;pages[key]=Math.max(1,pages[key]+Number(pg.dataset.pageDir||0));renderMatches();return;}
    const ep=e.target.closest('[data-vf-event-page]');if(ep&&!ep.disabled){const key=ep.dataset.vfEventPage;eventPages[key]=Math.max(1,Number(eventPages[key]||1)+Number(ep.dataset.pageDir||0));renderMatches();return;}
    const f=e.target.closest('[data-vf-filter]');if(f){filter=f.dataset.vfFilter;pages={upcoming:1,live:1};renderFilters();renderMatches();return;}
    const odd=e.target.closest('[data-vf-pick]');if(odd){const m=matches.find(x=>x.id===odd.dataset.vfPick),market=m?.markets.find(x=>x.id===odd.dataset.market),sel=market?.selections.find(x=>x.id===odd.dataset.selection);
      if(couponStage!=='selection'){showNotice('Revenez aux choix pour modifier le coupon.','info');return;}
      if(m&&m.status==='upcoming'&&market&&sel){const key=`${m.id}:${market.id}:${sel.id}`;if(!builderMatches.has(m.id)){for(const [oldKey,oldPick] of selected)if(oldPick.matchId===m.id)selected.delete(oldKey);}if(selected.has(key))selected.delete(key);else selected.set(key,{key,matchId:m.id,marketId:market.id,selectionId:sel.id,home:m.home.name,away:m.away.name,market:market.name,label:sel.label,odds:Number(sel.odds)});pendingBetRequestId='';pendingBetSignature='';}
      renderMatches();renderCoupon();return;}
    const builder=e.target.closest('[data-vf-builder]');if(builder){const id=builder.dataset.vfBuilder;pendingBetRequestId='';pendingBetSignature='';if(builderMatches.has(id)){builderMatches.delete(id);const picks=[...selected.values()].filter(x=>x.matchId===id);for(const pick of picks.slice(1))selected.delete(pick.key);}else builderMatches.add(id);renderMatches();renderCoupon();return;}
    const detail=e.target.closest('[data-vf-detail]');if(detail){openMatchDetail(detail.dataset.vfDetail);return;}
    const rem=e.target.closest('[data-vf-remove]');if(rem){selected.delete(rem.dataset.vfRemove);pendingBetRequestId='';pendingBetSignature='';renderMatches();renderCoupon();return;}
    if(e.target.closest('#vfValidateCoupon')){validateCoupon().catch(err=>showNotice(err.message||String(err),'error'));return;}
    if(e.target.closest('#vfBackToCoupon')){couponStage='selection';$v('vfStakeStage').hidden=true;$v('vfCouponItems').hidden=false;$v('vfValidateCoupon').hidden=false;return;}
    if(e.target.closest('#vfPlaceBetPreview')){placeBet().catch(err=>showNotice(err.message||String(err),'error'));return;}
    if(e.target.closest('#vfRefresh')){refreshMatches();refreshWallet();}
  });
  document.addEventListener('input',e=>{if(e.target.id==='vfStakeAmount'){pendingBetRequestId='';pendingBetSignature='';updateStakePreview();}});
  window.addEventListener('beforeunload',()=>{if(refreshTimer)clearInterval(refreshTimer);if(clockTimer)clearInterval(clockTimer);if(eventSyncTimer)clearInterval(eventSyncTimer);disconnectRealtime();});
  window.MadBetVirtualAPI=Object.freeze({refresh:refreshMatches,getSelections:()=>[...selected.values()]});
})();


/* Demo players are always visually distinguished from real-money bets. */
if(!document.getElementById('klsbet-demo-players-style')){const st=document.createElement('style');st.id='klsbet-demo-players-style';st.textContent='.klsbet-demo-row{border-style:dashed!important;opacity:.94}.klsbet-demo-tag{display:block;margin-top:3px;color:#f0bd62;font-size:9px;font-weight:800;letter-spacing:.04em}.klsbet-demo-row .bot-who{display:flex;flex-direction:column;align-items:flex-start}';document.head.appendChild(st);}

/* Pagination des listes publiques de jeux */
if(!document.getElementById('klsbet-game-pagination-style')){const st=document.createElement('style');st.id='klsbet-game-pagination-style';st.textContent='.game-list-pagination{display:flex;align-items:center;justify-content:center;gap:10px;padding:10px 6px;color:#aebbd0;font-size:11px}.game-list-pagination button{border:1px solid #34465d;border-radius:8px;padding:7px 10px;background:#17263a;color:#eef5ff;font-weight:700}.game-list-pagination button:disabled{opacity:.35}.game-list-pagination span{white-space:nowrap}';document.head.appendChild(st);}

// JetX — tours partagés et mises MGA réglées côté Supabase.
let jetxTimer=null, jetxLive=null, jetxBets=[], jetxListMode='all', jetxActivityPage=0, jetxActivityStats={participants:0,active_players:0,total_payout:0}, jetxMyBet=null, jetxOwnRoundPayout=0, jetxOwnPayoutRound=null, jetxCashoutBusy=false, jetxLastBetsRefresh=0, jetxFrame=null, jetxSnapshot=null, jetxSoundPhase=null, jetxRefreshInFlight=false, jetxLastRoundNo=0, jetxLastCountdownSecond=null, jetxServerOffsetMs=0;
async function jetxRequest(path, options={}){
 if(!sb) throw new Error('Connexion Supabase indisponible. Rechargez la page et reconnectez-vous.');
 const {data:sessionData,error:sessionError}=await sb.auth.getSession();
 if(sessionError) throw new Error(`Session Supabase : ${sessionError.message}`);
 if(!sessionData?.session) throw new Error('Connectez-vous pour jouer.');
 if(path==='live') return api('/jetx/live');
 if(path==='activity') return api('/jetx/activity');
 if(path==='my-bet') return api('/jetx/my-bet');
 if(path.startsWith('bets')) return api(`/jetx/bets?${path.split('?')[1]||'filter=all'}`);
 if(path==='bet') return api('/jetx/bet',options);
 if(path==='cashout') return api('/jetx/cashout',options);
 throw new Error('Action JetX inconnue.');
}
async function startJetX(){
 if(jetxTimer){KLSBET_AUDIO.play('jetx',jetxSnapshot?.status||'WAITING');return;}
 KLSBET_AUDIO.unlock();
 $('#jetxBack')?.addEventListener('click',()=>showView('games'));
 $('#jetxWalletRefresh')?.addEventListener('click',refreshJetXBalance);
 await restoreJetXBet(); await refreshJetXBalance();
 $('#jetxBet')?.addEventListener('click',()=>jetxMyBet?cashoutJetX():placeJetXBet());
 $('#jetxStake')?.addEventListener('input',()=>updateJetXBetPreview(jetxSnapshot?.baseMultiplier||1));
 document.querySelectorAll('[data-jetx-preset]').forEach(b=>b.addEventListener('click',()=>{$('#jetxStake').value=b.dataset.jetxPreset;}));
 document.querySelectorAll('[data-jetx-step]').forEach(b=>b.addEventListener('click',()=>{const i=$('#jetxStake');i.value=Math.max(1000,Math.min(100000,(Number(i.value)||1000)+Number(b.dataset.jetxStep)));}));
 $('#jetxHistoryStrip')?.addEventListener('click',e=>{const b=e.target.closest('[data-jetx-detail]');if(b)openJetXHistory(b.dataset.jetxDetail);});
 $('#jetxOpenHistory')?.addEventListener('click',()=>openJetXHistory());
 $('#jetxCloseHistory')?.addEventListener('click',closeJetXHistory);
 $('#jetxHistoryModal')?.addEventListener('click',e=>{if(e.target.matches('[data-jetx-close]')){closeJetXHistory();return;}const back=e.target.closest('#jetxProofBack');if(back){$('#jetxProofDetail').hidden=true;$('#jetxFullHistory').hidden=false;return;}const row=e.target.closest('[data-jetx-proof]');if(row){e.preventDefault();e.stopPropagation();showJetXProof(row.dataset.jetxProof);}});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeJetXHistory();});
 jetxTimer=setInterval(refreshJetX,750); if(!jetxFrame){const animate=()=>{paintJetXMultiplier();jetxFrame=requestAnimationFrame(animate);};jetxFrame=requestAnimationFrame(animate);} await refreshJetX();
}
async function refreshJetX(){
 // Ne lance jamais deux lectures live en parallèle : une réponse lente ne doit
 // pas être invalidée par le tick suivant (ancien bug : toutes les réponses
 // >750 ms pouvaient être ignorées et le jeu restait à 1.00x).
 if(jetxRefreshInFlight)return;
 jetxRefreshInFlight=true;
 try{
  const incoming=await jetxRequest('live');
  const c=(incoming&&incoming.current&&typeof incoming.current==='object')?incoming.current:(incoming||{});
  const status=String(c.status??incoming?.status??'').toUpperCase();
  if(!['WAITING','FLYING','CRASHED'].includes(status))throw new Error('État JetAv invalide reçu du serveur.');
  const multRaw=Number(c.multiplier??incoming?.multiplier??1);
  const mult=Number.isFinite(multRaw)?multRaw:1;
  const roundNo=Number(c.no??c.roundNo??c.round_no??incoming?.round_no??0);
  const startAtRaw=c.startAt??c.start_at??incoming?.starts_at??incoming?.startAt??null;
  const parsedStart=startAtRaw?new Date(startAtRaw).getTime():NaN;
  const serverTimeRaw=incoming?.serverTime??incoming?.server_time;
  const parsedServer=serverTimeRaw?new Date(serverTimeRaw).getTime():NaN;
  const serverNowMs=Number.isFinite(parsedServer)?parsedServer:Date.now()+jetxServerOffsetMs;
  if(Number.isFinite(parsedServer))jetxServerOffsetMs=parsedServer-Date.now();
  const startAtMs=Number.isFinite(parsedStart)?parsedStart:(status==='FLYING'?serverNowMs-Math.max(0,Number(c.elapsedMs??c.elapsed_ms??0)):NaN);
  const roundId=String(c.id??c.round_id??incoming?.round_id??(roundNo||'')??(Number.isFinite(startAtMs)?startAtMs:''));
  if(roundNo&&roundNo<jetxLastRoundNo)return;
  if(roundNo>jetxLastRoundNo)jetxLastRoundNo=roundNo;
  const sameRound=!!roundId&&!!jetxSnapshot&&jetxSnapshot.roundId===roundId;
  const rank={WAITING:0,FLYING:1,CRASHED:2};
  // Ignore only a genuinely regressive state for the same round, not a slow
  // but valid response from an overlapping poll (polls are now serialized).
  if(sameRound&&(rank[status]??0)<(rank[jetxSnapshot.status]??0))return;
  jetxLive=incoming;
  let elapsedMs=Number(c.elapsedMs??c.elapsed_ms??incoming?.elapsedMs??incoming?.elapsed_ms??0);
  if(!Number.isFinite(elapsedMs)||elapsedMs<0)elapsedMs=0;
  if(status==='FLYING'&&elapsedMs===0&&Number.isFinite(startAtMs))elapsedMs=Math.max(0,serverNowMs-startAtMs);
  const crashRaw=Number(c.crashAt??c.crash_at??incoming?.crash_at??0);
  const crashAt=Number.isFinite(crashRaw)&&crashRaw>=1?crashRaw:0;
  jetxSnapshot={roundId:roundId||String(startAtRaw||'jetav-current'),status,serverStatus:status,baseMultiplier:mult,elapsedMs,receivedAt:performance.now(),crashAt,startAtMs:Number.isFinite(startAtMs)?startAtMs:serverNowMs};
  if(jetxSoundPhase!==status){jetxSoundPhase=status;KLSBET_AUDIO.play('jetx',status);}
  paintJetXMultiplier();
  const waitMs=Math.max(0,jetxSnapshot.startAtMs-serverNowMs);
  const previous=(incoming?.history||[])[0];
  if(status==='WAITING'){
    const remaining=waitMs/1000;
    if(remaining>5.02&&previous){
      jetxSnapshot.holdCrashAt=Number(previous.crashAt||1);
      if($('#jetxStatus'))$('#jetxStatus').textContent=`TOUR TERMINÉ · ${jetxSnapshot.holdCrashAt.toFixed(2)}x`;
      jetxLastCountdownSecond=null;
    }else{
      jetxSnapshot.holdCrashAt=0;
      const countdown=Math.max(0,Math.ceil(remaining));
      if($('#jetxStatus'))$('#jetxStatus').textContent=countdown>0?`DÉPART DANS ${countdown}s`:'DÉCOLLAGE…';
      if(countdown!==jetxLastCountdownSecond){jetxLastCountdownSecond=countdown;KLSBET_AUDIO.countdown('jetx',countdown);}
    }
  }else{
    jetxLastCountdownSecond=null;
    if($('#jetxStatus'))$('#jetxStatus').textContent=status==='FLYING'?'JETAV EN VOL':'TOUR TERMINÉ · '+Number(jetxSnapshot.crashAt||mult).toFixed(2)+'x';
  }
  $('#jetxMultiplier').className='jetx-multiplier '+(status==='CRASHED'?'crashed':'');
  $('#jetxStage')?.classList.toggle('is-flying',status==='FLYING');
  $('#jetxStage')?.classList.toggle('is-waiting',status==='WAITING');
  $('#jetxStage')?.classList.toggle('is-crashed',status==='CRASHED');
  if($('#jetxClock'))$('#jetxClock').textContent=new Date(serverNowMs).toLocaleTimeString('fr-FR',{hour12:false});
  if($('#jetxRoundTime'))$('#jetxRoundTime').textContent=status==='FLYING'?`${Math.floor(elapsedMs/1000)} s`:status==='WAITING'?`${Math.ceil(waitMs/1000)}s`:'—';
  const roundKey=jetxSnapshot.roundId||roundNo||'current';
  if(jetxOwnPayoutRound!==roundKey){jetxOwnPayoutRound=roundKey;jetxOwnRoundPayout=0;}
  if($('#jetxPlayers')){$('#jetxPlayers').textContent=klsbetSimulatedPlayerCount('jetx',c.id||roundNo||incoming?.round_no||'current',status);$('#jetxPlayers').title='Compteur de joueurs simulé';$('#jetxPlayers').setAttribute('aria-label','Compteur de joueurs simulé');}
  klsbetAnimateMoney($('#jetxTotal'),jetxOwnRoundPayout);
  renderJetXHistory(incoming?.history||[]);
  if(jetxMyBet&&roundNo&&Number(jetxMyBet.round)!==roundNo){jetxMyBet=null;await restoreJetXBet();}
  if(jetxMyBet&&status==='CRASHED'){
    jetxMyBet=null;
    if($('#jetxBetFeedback'))$('#jetxBetFeedback').textContent='PERDU — votre mise est perdue. Attendez le prochain tour.';
    if($('#jetxStatus'))$('#jetxStatus').textContent='PERDU · ATTENDEZ LE PROCHAIN TOUR';
    showNotice('PERDU — votre mise a été réglée. Attendez le prochain tour.','error');
    await refreshJetXBalance();
  }
  const liveMultiplier=jetxCurrentMultiplier();
  if(jetxMyBet&&$('#jetxAutoCash')?.checked&&status==='FLYING'&&liveMultiplier>=Number($('#jetxAutoCashAt')?.value||0))await cashoutJetX(Number($('#jetxAutoCashAt').value));
  const stake=Number($('#jetxStake')?.value||0);
  const beforeStart=status==='WAITING'&&Number.isFinite(startAtMs)&&serverNowMs<startAtMs;
  if($('#jetxBet')){
    $('#jetxBet').disabled=jetxCashoutBusy||(jetxMyBet?false:(!beforeStart||!Number.isSafeInteger(stake)||stake<1000||stake>100000));
    $('#jetxBet').textContent=jetxMyBet?'ENCAISSER':'PLACER MA MISE';
  }
  updateJetXBetPreview(liveMultiplier||mult);
  if($('#jetxBetFeedback'))$('#jetxBetFeedback').textContent=jetxMyBet?`Mise active : ${Number(jetxMyBet.stake).toLocaleString('fr-FR')} MGA · tour ${jetxMyBet.round}`:'Les mises sont enregistrées et débitées du portefeuille MGA.';
  if($('#jetxAutoBet')?.checked&&beforeStart&&!jetxMyBet&&!window.jetxAutoPlaced){window.jetxAutoPlaced=true;await placeJetXBet();}
  if(status!=='WAITING'||!beforeStart)window.jetxAutoPlaced=false;
  if(Date.now()-jetxLastBetsRefresh>3500){jetxLastBetsRefresh=Date.now();void refreshJetXBets();}
 }catch(e){
  if($('#jetxStatus'))$('#jetxStatus').textContent=e.message==='Failed to fetch'?'RECONNEXION…':e.message;
  if($('#jetxBetFeedback'))$('#jetxBetFeedback').textContent=e.message;
  console.warn('JetAv live:',e);
 }finally{jetxRefreshInFlight=false;}
}
function jetxElapsedSeconds(s=jetxSnapshot){
 if(!s)return 0;
 if(s.status==='FLYING')return Math.max(0,Number(s.elapsedMs||0)/1000+Math.max(0,(performance.now()-s.receivedAt)/1000));
 if(s.status==='WAITING')return Math.max(0,(Date.now()+jetxServerOffsetMs-Number(s.startAtMs||0))/1000);
 if(s.status==='CRASHED'&&s.crashAt>0)return Math.log(s.crashAt)/0.06;
 return 0;
}
function jetxCurrentMultiplier(s=jetxSnapshot){
 if(!s)return 1;
 if(s.status==='CRASHED')return Number(s.crashAt||s.baseMultiplier||1);
 if(s.status==='WAITING'&&jetxElapsedSeconds(s)<=0)return Number(s.holdCrashAt||1);
 let value=Math.exp(jetxElapsedSeconds(s)*0.06);
 if(s.crashAt>0)value=Math.min(value,s.crashAt);
 return Math.max(1,value);
}
function paintJetXMultiplier(){
 if(!jetxSnapshot||!$('#jetxMultiplier'))return;
 const s=jetxSnapshot;
 const elapsed=jetxElapsedSeconds(s);
 const crashElapsed=s.crashAt>1?Math.log(s.crashAt)/0.06:Infinity;
 let displayStatus=s.status;
 if(s.status==='WAITING'&&elapsed>0)displayStatus=elapsed>=crashElapsed?'CRASHED':'FLYING';
 if(s.status==='FLYING'&&elapsed>=crashElapsed)displayStatus='CRASHED';
 let value=1;
 if(s.status==='WAITING'&&elapsed<=0&&Number(s.holdCrashAt)>0)value=Number(s.holdCrashAt);
 else if(displayStatus==='FLYING')value=jetxCurrentMultiplier(s);
 else if(displayStatus==='CRASHED')value=Number(s.crashAt||s.baseMultiplier||1);
 $('#jetxMultiplier').textContent=value.toFixed(2)+'x';
 $('#jetxMultiplier').className='jetx-multiplier '+(displayStatus==='CRASHED'?'crashed':'');
 $('#jetxStage')?.classList.toggle('is-flying',displayStatus==='FLYING');
 $('#jetxStage')?.classList.toggle('is-waiting',displayStatus==='WAITING');
 $('#jetxStage')?.classList.toggle('is-crashed',displayStatus==='CRASHED');
 if($('#jetxStatus')&&s.status==='WAITING'&&displayStatus!=='WAITING')$('#jetxStatus').textContent=displayStatus==='CRASHED'?`TOUR TERMINÉ · ${value.toFixed(2)}x`:'JETAV EN VOL';
 if($('#jetxRoundTime'))$('#jetxRoundTime').textContent=displayStatus==='FLYING'||displayStatus==='CRASHED'?`${Math.floor(elapsed)} s`:$('#jetxRoundTime').textContent;
 updateJetXBetPreview(value);
}
function updateJetXBetPreview(multiplier){const el=$('#jetxPayoutPreview');if(!el)return;const stake=Number(jetxMyBet?.stake||$('#jetxStake')?.value||0);const active=!!jetxMyBet&&jetxSnapshot?.status==='FLYING';const amount=active?Math.floor(stake*Number(multiplier||1)):0;el.innerHTML=active?`<span>ENCAISSER MAINTENANT</span><strong>${amount.toLocaleString('fr-FR')} MGA</strong><small>${stake.toLocaleString('fr-FR')} MGA × ${Number(multiplier).toFixed(2)}x</small>`:'<span>GAIN POTENTIEL</span><strong>— MGA</strong><small>Placez une mise pour suivre le montant encaissable.</small>';el.classList.toggle('is-active',active);}
function jetxColor(v){return v<2?'violet':v<5?'orange':v<10?'blue':'green';}
function renderJetXHistory(rows){
 const chips=rows.slice(0,30).map(r=>`<button class="jetx-chip ${jetxColor(Number(r.crashAt))}" data-jetx-detail="${r.no}">${Number(r.crashAt).toFixed(2)}x</button>`).join('');
 $('#jetxHistoryStrip').innerHTML=chips||'<span class="jetx-history-empty">Les résultats clôturés apparaîtront ici.</span>';
 $('#jetxFullHistory').innerHTML=rows.slice(0,30).map(r=>`<button type="button" class="jetx-modal-row" data-jetx-proof="${r.no}"><b class="${jetxColor(Number(r.crashAt))}">${Number(r.crashAt).toFixed(2)}x</b><span><strong>Tour #${r.no}</strong><small>${new Date(r.startAt).toLocaleString('fr-FR',{hour12:false})}</small></span><i>Voir la preuve ›</i></button>`).join('')||'<p class="jetx-history-empty">Aucun tour clôturé pour le moment.</p>';
}
function openJetXHistory(roundNo=null){const modal=$('#jetxHistoryModal');if(!modal)return;modal.hidden=false;document.body.classList.add('jetx-modal-open');$('#jetxFullHistory').hidden=false;$('#jetxProofDetail').hidden=true;if(roundNo)showJetXProof(roundNo);}
function closeJetXHistory(){const modal=$('#jetxHistoryModal');if(modal&&!modal.hidden){modal.hidden=true;document.body.classList.remove('jetx-modal-open');}}
async function showJetXProof(roundNo){
 const r=(jetxLive?.history||[]).find(x=>String(x.no)===String(roundNo));if(!r)return;
 const panel=$('#jetxProofDetail');$('#jetxFullHistory').hidden=true;panel.hidden=false;
 panel.innerHTML=`<button type="button" id="jetxProofBack" class="jetx-proof-back">← Retour à l’historique</button>`+`<div class="jetx-proof-title"><span>PREUVE DU TOUR #${r.no}</span><b class="${jetxColor(Number(r.crashAt))}">${Number(r.crashAt).toFixed(2)}x</b></div><div class="jetx-proof-grid"><div><small>COEFFICIENT FINAL</small><strong>${Number(r.crashAt).toFixed(2)}x</strong></div><div><small>DATE & HEURE</small><strong>${new Date(r.startAt).toLocaleString('fr-FR',{hour12:false})}</strong></div><div class="wide"><small>SERVER SEED RÉVÉLÉ</small><code>${escapeHtml(String(r.serverSeed||'Non disponible'))}</code></div><div class="wide"><small>HASH SHA-256 PUBLIÉ AVANT LE TOUR</small><code>${escapeHtml(String(r.serverSeedHash||'Non disponible'))}</code></div></div><button type="button" class="jetx-verify-proof" id="jetxVerifyProof">Vérifier le SHA-256</button><p class="jetx-proof-result" id="jetxProofResult" aria-live="polite">La vérification compare le seed révélé au hash enregistré avant le tour.</p>`;
 $('#jetxVerifyProof')?.addEventListener('click',async()=>{const out=$('#jetxProofResult');try{if(!crypto?.subtle)throw new Error('Web Crypto non disponible sur ce navigateur.');const bytes=new TextEncoder().encode(String(r.serverSeed||''));const digest=await crypto.subtle.digest('SHA-256',bytes);const hex=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');const ok=hex.toLowerCase()===String(r.serverSeedHash||'').toLowerCase();out.textContent=ok?'✓ Preuve valide : le seed correspond au hash SHA-256.':'✕ Échec : le seed ne correspond pas au hash publié.';out.classList.toggle('valid',ok);out.classList.toggle('invalid',!ok);}catch(e){out.textContent=e.message;}});
}
async function placeJetXBet(){
 const stake=Number($('#jetxStake').value);
 if(!Number.isSafeInteger(stake)||stake<1000||stake>100000){showNotice('La mise doit être comprise entre 1 000 et 100 000 MGA.','error');return;}
 try{const result=await jetxRequest('bet',{method:'POST',body:JSON.stringify({stake})});jetxMyBet={id:result.betId,stake,round:result.roundNo};$('#jetxBet').textContent='CASHOUT';$('#jetxBalance').textContent=Number(result.balance).toLocaleString('fr-FR')+' MGA';showNotice(`Mise de ${stake.toLocaleString('fr-FR')} MGA enregistrée. Solde : ${Number(result.balance).toLocaleString('fr-FR')} MGA`);await refreshJetXBets();}
 catch(e){showNotice(e.message,'error');}
}
async function cashoutJetX(target=null){
 if(!jetxMyBet||jetxCashoutBusy)return;
 jetxCashoutBusy=true;
 try{const result=await jetxRequest('cashout',{method:'POST',body:JSON.stringify({betId:jetxMyBet.id,target})});const paid=Number(result.payout||0);const payoutRound=jetxSnapshot?.roundId||jetxLive?.current?.id||jetxLive?.current?.no||'current';if(!result.lost){if(jetxOwnPayoutRound!==payoutRound){jetxOwnPayoutRound=payoutRound;jetxOwnRoundPayout=0;}jetxOwnRoundPayout+=paid;klsbetAnimateMoney($('#jetxTotal'),jetxOwnRoundPayout);}jetxMyBet=null;$('#jetxBalance').textContent=Number(result.balance).toLocaleString('fr-FR')+' MGA';if(result.lost){showNotice(result.message||'Tour terminé : mise perdue.','error');}else{showNotice(result.payout_capped?`Plafond de gains de 25 000 000 MGA atteint pour ce tour · Versement ${Number(result.payout).toLocaleString('fr-FR')} MGA.`:`Cashout ${Number(result.multiplier).toFixed(2)}x · Gain ${Number(result.payout).toLocaleString('fr-FR')} MGA · Solde ${Number(result.balance).toLocaleString('fr-FR')} MGA`);}await refreshJetXBets();}
 catch(e){if(target===null)showNotice(e.message,'error');}
 finally{jetxCashoutBusy=false;$('#jetxBet').disabled=false;await restoreJetXBet();}
}
async function refreshJetXBets(){
 try{jetxActivityStats=await jetxRequest('activity')||jetxActivityStats;
  const current=jetxSnapshot?.roundId||jetxLive?.current?.id||jetxLive?.current?.no||'current';
  if(jetxOwnPayoutRound!==current){jetxOwnPayoutRound=current;jetxOwnRoundPayout=0;}
  if($('#jetxPlayers'))$('#jetxPlayers').textContent=klsbetSimulatedPlayerCount('jetx',jetxLive?.current?.id||jetxLive?.current?.no||jetxLive?.round_no||'current',jetxLive?.current?.status||jetxLive?.status);$('#jetxPlayers').title='Compteur de joueurs simulé';$('#jetxPlayers').setAttribute('aria-label','Compteur de joueurs simulé');
  klsbetAnimateMoney($('#jetxTotal'),jetxOwnRoundPayout);
 }catch(e){console.warn('JetX statistiques:',e.message||e);}
}
async function restoreJetXBet(){
 try{const active=await jetxRequest('my-bet');jetxMyBet=active?{id:active.id,stake:Number(active.stake),round:Number(active.round)}:null;}catch{}
}
window.addEventListener('online',()=>{if(jetxTimer)refreshJetX();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&jetxTimer)refreshJetX();});
async function refreshJetXBalance(){
 try{const {data,error}=await sb.auth.getSession();if(error||!data.session)return;const {data:wallet,error:walletError}=await sb.from('cash_wallets').select('balance').eq('user_id',data.session.user.id).maybeSingle();if(!walletError&&wallet)$('#jetxBalance').textContent=Number(wallet.balance||0).toLocaleString('fr-FR')+' MGA';}catch{}
}


// Premium game tools: data is read-only; settings are local to this browser.
const KLSBET_GAME_PREFS_KEY='klsbet_game_preferences_v1';
function readGamePrefs(){try{return JSON.parse(localStorage.getItem(KLSBET_GAME_PREFS_KEY)||'{}')}catch{return {}}}
function writeGamePrefs(p){localStorage.setItem(KLSBET_GAME_PREFS_KEY,JSON.stringify({...readGamePrefs(),...p}));}
function gameHistoryRows(game){
 const selector=game==='jetx'?'#jetxHistoryStrip .jetx-chip':'#aviatorHistoryStrip .aviator-history-item';
 return [...document.querySelectorAll(selector)].map((el,i)=>({value:Number((el.textContent.match(/[0-9]+(?:[.,][0-9]+)?/)||[])[0]?.replace(',','.')||0),label:el.textContent.trim(),round:el.dataset.jetxDetail||el.dataset.aviatorProofRound||`#${i+1}`})).filter(x=>x.value>0);
}
async function renderGameTool(game,tab){
 const panel=document.querySelector(`[data-view="${game==='jetx'?'jetx':'game'}"] [data-crash-tool-panel]`);if(!panel)return;
 const title=panel.querySelector('[data-crash-tool-title]'),content=panel.querySelector('[data-crash-tool-content]');
 if(tab==='settings'){const saved=readGamePrefs();document.body.classList.toggle('klsbet-reduced-motion',saved.motion===false);if(saved.sound===false&&typeof KLSBET_AUDIO!=='undefined')KLSBET_AUDIO.setEnabled(false);}
 panel.dataset.game=game;panel.dataset.tab=tab;panel.hidden=false;
 document.querySelectorAll(`[data-view="${game==='jetx'?'jetx':'game'}"] [data-game-tool]`).forEach(b=>b.classList.toggle('active',b.dataset.gameTool===tab));
 const rows=gameHistoryRows(game),values=rows.map(x=>x.value),max=values.length?Math.max(...values):0,avg=values.length?values.reduce((a,b)=>a+b,0)/values.length:0;
 if(tab==='stats'){
  title.textContent='Statistiques';
  content.innerHTML=`<div class="crash-tool-metrics"><article><small>TOURS DISPONIBLES</small><strong>${values.length}</strong></article><article><small>COEFFICIENT MAX.</small><strong>${max?max.toFixed(2)+'x':'—'}</strong></article><article><small>MOYENNE</small><strong>${avg?avg.toFixed(2)+'x':'—'}</strong></article></div><p class="crash-tool-note">Calcul effectué à partir des ${game==='jetx'?'coefficients JetAv MG':'résultats AviaD MG'} réellement chargés dans l’historique récent. Ces chiffres ne prédisent pas les prochains tours.</p><button type="button" class="crash-tool-action" data-refresh-game-tool>Actualiser les données</button>`;
 }else if(tab==='ranking'){
  title.textContent='Classement des tours';
  const top=[...rows].sort((a,b)=>b.value-a.value).slice(0,5);
  content.innerHTML=top.length?`<ol class="crash-tool-ranking">${top.map((r,i)=>`<li><span class="rank-position">${i+1}</span><span><b>Tour ${escapeHtml(String(r.round))}</b><small>Coefficient enregistré</small></span><strong>${r.value.toFixed(2)}x</strong></li>`).join('')}</ol><p class="crash-tool-note">Classement des meilleurs coefficients des tours récents, pas un classement de joueurs ni une garantie de gain.</p>`:'<p class="crash-tool-note">Aucun résultat disponible pour le moment. Les tours clôturés apparaîtront ici.</p>';
  if(game==='jetx'){
   content.insertAdjacentHTML('beforeend','<button type="button" class="crash-tool-action" data-refresh-game-tool>Actualiser le classement</button>');
   try{const result=await jetxRequest('bets?filter=top');const bets=result.bets||[];if(bets.length){const list=bets.slice(0,5).map((b,i)=>`<li><span class="rank-position">${i+1}</span><span><b>${escapeHtml(b.player||'Joueur')}</b><small>Mise · ${Number(b.stake||0).toLocaleString('fr-FR')} MGA</small></span><strong>${Number(b.stake||0).toLocaleString('fr-FR')} MGA</strong></li>`).join('');content.insertAdjacentHTML('afterbegin',`<small class="crash-tool-kicker">TOP 5 DES MISES DU TOUR EN COURS</small><ol class="crash-tool-ranking">${list}</ol>`);}}
   catch(e){content.insertAdjacentHTML('beforeend',`<p class="crash-tool-note">Classement des mises indisponible : ${escapeHtml(e.message||'connexion requise')}.</p>`);}
  }
 }else{
  title.textContent='Paramètres';const prefs=readGamePrefs();
  content.innerHTML=`<div class="crash-tool-settings"><label><span><b>Effets sonores</b><small>Activer ou couper les sons du jeu</small></span><input type="checkbox" data-game-pref="sound" ${prefs.sound===false?'':'checked'}></label><label><span><b>Animations</b><small>Réduire les animations visuelles</small></span><input type="checkbox" data-game-pref="motion" ${prefs.motion===false?'':'checked'}></label><label><span><b>Confirmation avant de quitter</b><small>Demander confirmation lors du retour au casino</small></span><input type="checkbox" data-game-pref="confirmExit" ${prefs.confirmExit?'checked':''}></label></div><p class="crash-tool-note">Ces préférences sont enregistrées sur cet appareil. Elles ne modifient ni votre compte, ni vos mises, ni les résultats des jeux.</p>`;
 }
}
function closeGameTool(view){const p=document.querySelector(`[data-view="${view}"] [data-crash-tool-panel]`);if(p)p.hidden=true;document.querySelectorAll(`[data-view="${view}"] [data-game-tool]`).forEach(b=>b.classList.remove('active'));}
document.addEventListener('click',async event=>{
 const back=event.target.closest('#backGames,#jetxBack');if(!back)return;
 if(back.dataset.confirmedExit==='1'){delete back.dataset.confirmedExit;return;}
 if(!readGamePrefs().confirmExit)return;
 event.preventDefault();event.stopImmediatePropagation();
 const confirmed=await madbetDialog({title:'Quitter la partie ?',message:'Voulez-vous revenir au casino ? Vérifiez que votre partie est terminée avant de quitter.',confirmLabel:'Quitter le jeu'});
 if(confirmed){back.dataset.confirmedExit='1';back.click();}
},true);
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-game-tool]');
 if(button){event.preventDefault();const view=button.closest('[data-view]')?.dataset.view;const game=view==='jetx'?'jetx':'aviator';await renderGameTool(game,button.dataset.gameTool);return;}
 const close=event.target.closest('[data-close-game-tool]');if(close){closeGameTool(close.closest('[data-view]')?.dataset.view||'game');return;}
 const refresh=event.target.closest('[data-refresh-game-tool]');if(refresh){const panel=refresh.closest('[data-crash-tool-panel]');const game=panel?.dataset.game,tab=panel?.dataset.tab;if(game==='jetx'){try{jetxLive=await jetxRequest('live');renderJetXHistory(jetxLive.history||[]);}catch{}}else{window.dispatchEvent(new Event('online'));await new Promise(resolve=>setTimeout(resolve,450));}await renderGameTool(game,tab);return;}
 const pref=event.target.closest('[data-game-pref]');if(pref){const key=pref.dataset.gamePref;writeGamePrefs({[key]:pref.checked});document.body.classList.toggle('klsbet-reduced-motion',readGamePrefs().motion===false);if(key==='sound'&&typeof KLSBET_AUDIO!=='undefined')KLSBET_AUDIO.setEnabled(pref.checked);return;}
});
(function applySavedGamePreferences(){const p=readGamePrefs();document.body.classList.toggle('klsbet-reduced-motion',p.motion===false);if(p.sound===false&&typeof KLSBET_AUDIO!=='undefined')KLSBET_AUDIO.setEnabled(false);})();



// MadBet v2.5.0 — tours partagés, animation fluide et historique premium.
(()=>{
 const $v=id=>document.getElementById(id);
 const configs={
  skyme:{title:'SkyMe MG',orb:'✈',desc:'Flight deck : suivez altitude, vitesse de montée et trajectoire du vol partagé.',status:'FLIGHT DECK · READY',mark:'✈',kicker:'FLIGHT DECK / 01',identity:'ALTITUDE CONTROL',identityDesc:'Panneau de vol · trajectoire, altitude et fenêtre de cashout.',presets:[1600,4000,8000,40000],betTitle:'FLIGHT TICKETS',metric:'ALTITUDE',metricUnit:'m'},
  oriz:{title:'OriZ MG',orb:'◎',desc:'Orbital station : suivez les secteurs, les anneaux et la progression orbitale commune.',status:'ORBITAL STATION · READY',mark:'◎',kicker:'ORBITAL STATION / 02',identity:'DEEP SPACE LIVE',identityDesc:'Console orbitale · secteurs, orbites et multiplicateur partagé.',presets:[1600,4000,8000,40000],betTitle:'ORBITAL ENTRY',metric:'SECTEUR',metricUnit:''},
  protex:{title:'ProteX',orb:'🚀',desc:'Mission control : surveillance de la poussée et de la température pendant le lancement.',status:'MISSION CONTROL · READY',mark:'🚀',kicker:'PROPULSION LAB / 03',identity:'MISSION CONTROL',identityDesc:'Console de lancement · poussée, température et télémétrie.',presets:[1600,4000,8000,40000],betTitle:'MISSION PAYLOAD',metric:'CORE TEMP',metricUnit:'°'},
  splix:{title:'SpliX MG',orb:'⟷',desc:'Dual lane arena : deux emplacements de mise indépendants sur une trajectoire commune.',status:'DUAL PATH · READY',mark:'⟷',kicker:'SPLIT ROUTE ARENA / 04',identity:'DUAL PATH SYSTEM',identityDesc:'Arène double voie · deux mises, un seul tour partagé.',presets:[1600,4000,8000,40000],betTitle:'DUAL LANE ENTRY',metric:'GATE',metricUnit:''}
 };
 let game=null,round=null,ownBets=[],busy=false,pollTimer=null,polling=false,serverOffset=0,lastHistoryAt=0,visualTimer=null,visualMultiplier=1,historyPage=0;
 const fmt=n=>Number(n||0).toLocaleString('fr-FR')+' MGA';
 const rpc=async(name,args)=>{if(!sb)throw new Error('Connexion Supabase indisponible.');const {data,error}=await sb.rpc(name,args);if(error)throw error;return data;};
 async function balance(){try{const {data:{session:s}}=await sb.auth.getSession();if(!s)return;const {data,error}=await sb.from('cash_wallets').select('balance').eq('user_id',s.user.id).single();if(error)throw error;$v('v29Balance').textContent=fmt(data.balance);}catch(e){$v('v29Balance').textContent='Indisponible';}}
 function message(t){$v('v29Message').textContent=t;}
 const rates={skyme:0.105,oriz:0.095,protex:0.115,splix:0.125};
 function smoothMultiplier(){
  if(!round||round.phase!=='running'||!round.started_at)return Number(round?.multiplier||1);
  const elapsed=Math.max(0,(Date.now()+serverOffset-new Date(round.started_at).getTime())/1000);
  return Math.min(1000,Math.floor(Math.exp(elapsed*(rates[game]||0.1))*100)/100);
 }
 function startVisualTicker(){
  if(visualTimer)clearInterval(visualTimer);
  visualTimer=setInterval(()=>{
   if(!game||!round)return;
   const target=smoothMultiplier();
   visualMultiplier+=(target-visualMultiplier)*0.38;
   if(Math.abs(target-visualMultiplier)<0.008)visualMultiplier=target;
   if(round.phase==='running')paint(visualMultiplier,phaseLabel(round.phase));
   else paint(Number(round.multiplier||1),phaseLabel(round.phase));
   if(round.phase==='running')renderControls();
  },50);
 }
 function closePremiumHistory(){
  const modal=$v('v37HistoryModal');if(modal){modal.hidden=true;document.body.classList.remove('v37-history-open');}
 }
 function showPremiumProof(rows,index){
  const r=rows[index],proof=$v('v37HistoryProof');if(!r||!proof)return;
  proof.innerHTML=`<div class="v37-proof-heading"><small>PROVABLY FAIR · ROUND PROOF</small><b>TOUR #${r.round_no}</b></div><div class="v37-proof-multiplier">${Number(r.crash_multiplier||1).toFixed(2)}×</div><dl><dt>SHA-256 du seed</dt><dd><code>${escapeHtml(r.seed_hash||'—')}</code></dd><dt>Server seed révélé</dt><dd><code>${escapeHtml(r.seed||'Révélation indisponible')}</code></dd><dt>Heure de clôture</dt><dd>${r.finished_at?new Date(r.finished_at).toLocaleString('fr-FR'):'—'}</dd></dl>`;
  $v('v37HistoryList')?.querySelectorAll('[data-v37-history-row]').forEach(b=>b.classList.toggle('is-selected',Number(b.dataset.v37HistoryRow)===index));
 }
 function openPremiumHistory(rows,selectedIndex=0){
  const modal=$v('v37HistoryModal'),list=$v('v37HistoryList'),proof=$v('v37HistoryProof');if(!modal||!list||!proof)return;
  const data=(rows||[]).slice(0,30);
  list.innerHTML=data.length?data.map((r,i)=>`<button type="button" class="v37-history-row" data-v37-history-row="${i}"><span><b>TOUR #${r.round_no}</b><small>${r.finished_at?new Date(r.finished_at).toLocaleString('fr-FR'):'Clôturé'}</small></span><strong>${Number(r.crash_multiplier||1).toFixed(2)}×</strong><i>Voir la preuve</i></button>`).join(''):'<p class="v37-history-empty">Aucun tour clôturé pour le moment.</p>';
  modal._rows=data;modal.hidden=false;document.body.classList.add('v37-history-open');
  if(data.length)showPremiumProof(data,Math.min(Math.max(0,selectedIndex),data.length-1));else proof.innerHTML='<p>Les preuves apparaîtront après la clôture des premiers tours.</p>';
 }
 function paint(mult,status){$v('v29Multiplier').textContent=Number(mult||1).toFixed(2)+'×';$v('v29Status').textContent=status;$v('v29Stage').dataset.game=game||'';
  if(game==='skyme'){$v('skymeAltitude').textContent=Math.round(Math.max(0,(Number(mult||1)-1)*8200)).toLocaleString('fr-FR')+' m';}
  if(game==='oriz')$v('orizStep').textContent=round?'TOUR '+round.round_no:'EN ATTENTE';
  if(game==='splix')$v('splixGate').textContent=round?String(round.round_no).padStart(2,'0'):'01';
  const metric=$v('v32GameMetric'),m=Number(mult||1);
  if(metric){
   if(game==='skyme'){const altitude=Math.round(Math.max(0,m-1)*1850);metric.textContent=altitude.toLocaleString('fr-FR');$v('skymeAltitude').textContent=String(altitude).padStart(4,'0')+' m';}
   else if(game==='oriz'){const sector=Math.max(1,Math.floor((m-1)*3)+1);metric.textContent=String(sector).padStart(2,'0');$v('orizStep').textContent='SECTEUR '+String(sector).padStart(2,'0');}
   else if(game==='protex'){const heat=Math.min(980,Math.round(24+(m-1)*115));metric.textContent=String(heat);$v('protexHeat').textContent=heat+'°';$v('protexHeatBar').style.width=Math.min(100,heat/10)+'%';$v('protexThrust').textContent=m>1?'ACTIVE':'STANDBY';$v('protexThrustBar').style.width=Math.min(100,(m-1)*22)+'%';}
   else if(game==='splix'){const gate=Math.max(1,Math.floor((m-1)*2)+1);metric.textContent=String(gate).padStart(2,'0');$v('splixGate').textContent=String(gate).padStart(2,'0');}
  }
 }
 function phaseLabel(s){return s==='betting'?'PLACEZ VOS MISES':s==='running'?'TOUR EN COURS':s==='crashed'?'TOUR TERMINÉ':'NOUVEAU TOUR';}
 function renderControls(){
  const host=$v('v29Actions');host.hidden=false;
  const signature=String(round?.phase||'')+'|'+ownBets.map(b=>`${b.slot}:${b.id}:${b.status}`).join('|');
  if(host.dataset.signature!==signature){
   const cfg=configs[game],presetLabels=cfg.presets.map(v=>`<button type="button" data-v30-preset="SLOT" data-value="${v}">${v>=1000?(v/1000)+'K':v}</button>`).join('');
   const feature=`<div class="v32-console"><div class="v32-console-title"><small>${cfg.kicker}</small><b>${cfg.betTitle}</b><span>${cfg.identityDesc}</span></div><div class="v32-console-metric"><small>${cfg.metric}</small><b id="v32GameMetric">—</b><span>${cfg.metricUnit}</span></div></div>`;
   host.innerHTML=feature+[1,2].map(slot=>{const b=ownBets.find(x=>Number(x.slot)===slot);const stakeId=`v29Stake${slot}`;
    if(!b){const saved=localStorage.getItem(`madbet_${game}_stake_${slot}`)||'1000';return `<article class="v30-bet-slot"><header><b>${cfg.betTitle} · ${slot}</b><small>POSITION ${slot}/2</small></header><label for="${stakeId}">STAKE (MGA)</label><input id="${stakeId}" type="number" min="1000" max="100000" step="1000" value="${Number(saved)>=1000&&Number(saved)<=100000?saved:1000}"><div class="v30-presets">${presetLabels.replaceAll('SLOT',String(slot))}</div><button type="button" class="v30-place" data-v30-place="${slot}">CONFIRMER POSITION ${slot}</button></article>`;}
    const done=b.status!=='pending';return `<article class="v30-bet-slot ${done?'is-done':'is-active'}"><header><b>${cfg.betTitle} · ${slot}</b><small>${done?(b.status==='cashed_out'?'ENCAISSÉE':'PERDUE'):'ACTIVE'}</small></header><strong class="v30-bet-amount">${fmt(b.stake)}</strong><p data-v30-estimate>${b.status==='cashed_out'?`Cashout ${Number(b.cashout_multiplier||1).toFixed(2)}× · ${fmt(b.payout)}`:b.status==='lost'?'Cette position est terminée.':'Gain actuel estimé'}</p><button type="button" class="v30-cashout" data-v30-cashout="${b.id}">ENCAISSER</button></article>`;
   }).join('');host.dataset.signature=signature;
  }
  host.querySelectorAll('[data-v30-place]').forEach(b=>b.disabled=round?.phase!=='betting');
  ownBets.filter(b=>b.status==='pending').forEach(b=>{const card=host.querySelector(`[data-v30-cashout="${b.id}"]`);if(card){const amount=Math.floor(Number(b.stake)*Number(round?.multiplier||1));card.textContent='ENCAISSER '+fmt(amount);card.disabled=round?.phase!=='running';const estimate=card.parentElement.querySelector('[data-v30-estimate]');if(estimate)estimate.textContent='Gain actuel estimé : '+fmt(amount);}});
  host.querySelectorAll('[data-v30-cashout]').forEach(b=>{const bet=ownBets.find(x=>x.id===b.dataset.v30Cashout);if(bet&&bet.status!=='pending')b.disabled=true;});
 }
 function renderRoundHistory(rows){const host=$v('v30RoundHistory');if(!host)return;host._roundRows=(rows||[]).slice(0,30);host.innerHTML=host._roundRows.length?host._roundRows.slice(0,10).map((r,i)=>`<button type="button" class="v30-coef-chip ${Number(r.crash_multiplier)>=2?'hot':''}" data-v30-round-proof="${i}" aria-label="Voir la preuve du tour ${r.round_no}" title="Ouvrir l'historique complet"><small>#${r.round_no}</small><b>${Number(r.crash_multiplier).toFixed(2)}×</b></button>`).join(''):'<span class="v30-empty">En attente des résultats…</span>';}
 function renderLive(){const host=$v('v30LiveBets');if(!host)return;const rows=round?.live_bets||[];host.innerHTML=rows.length?rows.slice(0,24).map(b=>`<div class="v30-live-row"><span>Joueur · Mise ${b.slot}</span><b>${fmt(b.stake)}</b><small>${b.status==='cashed_out'?'encaissée':b.status==='lost'?'perdue':'en jeu'}</small></div>`).join(''):'<p class="v30-empty">Les mises du tour apparaîtront ici.</p>';}
 function renderHistory(rows){const host=$v('v29History');host.innerHTML=rows?.length?rows.map((r,i)=>`<article class="v29-history-row"><div><b>TOUR ${r.round_no} · MISE ${r.slot}</b><small>${new Date(r.placed_at).toLocaleString('fr-FR')} · ${r.status==='cashed_out'?'ENCAISSÉE':r.status==='lost'?'PERDUE':'EN COURS'} · ${fmt(r.stake)}</small></div><strong>${Number(r.multiplier||1).toFixed(2)}×</strong><button type="button" data-v30-proof="${i}">PREUVE</button></article>`).join(''):'Aucune mise enregistrée sur cette page.';host._rows=rows||[];const prev=$v('v30HistoryPrev'),next=$v('v30HistoryNext'),page=$v('v30HistoryPage');if(prev)prev.disabled=historyPage===0;if(next)next.disabled=(rows||[]).length<10;if(page)page.textContent=String(historyPage+1);host.querySelectorAll('[data-v30-proof]').forEach(btn=>btn.addEventListener('click',()=>{const r=host._rows[Number(btn.dataset.v30Proof)];const proof=$v('v29Proof');proof.hidden=false;proof.innerHTML=`<b>Preuve du tour partagé ${r.round_no}</b><p>SHA-256 : <code>${r.seed_hash||'—'}</code></p><p>Server seed : <code>${r.server_seed||'Non révélé avant la clôture du tour'}</code></p><p>Nonce / numéro : ${r.seed_nonce}</p>`;}));}
 function renderState(data){round=data;ownBets=data.own_bets||[];serverOffset=new Date(data.server_now).getTime()-Date.now();const mult=Number(data.multiplier||1);visualMultiplier=round.phase==='running'?Math.max(visualMultiplier||1,mult):mult;paint(mult,phaseLabel(data.phase));$v('v29RoundNo').textContent=`TOUR #${data.round_no}`;$v('v29RoundPhase').textContent=phaseLabel(data.phase);$v('v29Countdown').textContent=data.phase==='betting'?Math.max(0,Math.ceil((new Date(data.betting_ends_at).getTime()-(Date.now()+serverOffset))/1000))+'s':data.phase==='running'?'LIVE':data.phase==='crashed'?'FIN': '—';
  const hash=$v('v29RoundHash');if(hash)hash.textContent='HASH '+String(data.seed_hash||'').slice(0,16)+'…';
  $v('v29Actions').hidden=false;renderControls();renderLive();renderRoundHistory(data.history||[]);
  if(data.phase==='crashed')message(`Tour #${data.round_no} terminé à ${Number(data.crash_multiplier||1).toFixed(2)}×. Nouveau tour imminent.`);
  else if(data.phase==='running')message(`Tour #${data.round_no} en direct · même coefficient pour tous les joueurs.`);
  else message(`Tour #${data.round_no} · ouverture des paris pendant le compte à rebours.`);
 }
 async function loadHistoryPage(){if(!game)return;const hist=await rpc('madbet_v30_my_history_page',{p_game:game,p_limit:10,p_offset:historyPage*10});renderHistory(hist);lastHistoryAt=Date.now();}
 async function refresh(){if(!game||polling)return;polling=true;try{const state=await rpc('madbet_v30_state',{p_game:game});renderState(state);if(Date.now()-lastHistoryAt>4000)await loadHistoryPage();}catch(e){message(e.message||'Synchronisation du tour impossible.');}finally{polling=false;}}
 async function place(slot){if(busy||!round||round.phase!=='betting')return;const stake=Number($v(`v29Stake${slot}`)?.value);if(!Number.isSafeInteger(stake)||stake<1000||stake>100000){message('La mise doit être comprise entre 1 000 et 100 000 MGA.');return;}localStorage.setItem(`madbet_${game}_stake_${slot}`,String(stake));busy=true;try{const result=await rpc('madbet_v30_place_bet',{p_game:game,p_slot:slot,p_stake:stake});message(`Mise ${slot} acceptée pour le tour #${result.round_no} · ${fmt(stake)}.`);await balance();await refresh();}catch(e){message(e.message||'Mise refusée.');}finally{busy=false;}}
 async function cashout(id){if(busy)return;busy=true;try{const result=await rpc('madbet_v33_cashout',{p_bet_id:id});if(result.lost)message('Trop tard : le tour est terminé, cette mise est perdue.');else message(`Encaissement confirmé à ${Number(result.multiplier).toFixed(2)}× · ${fmt(result.payout)}.`);await balance();await refresh();}catch(e){message(e.message||'Encaissement impossible.');}finally{busy=false;}}
 document.addEventListener('click',e=>{
  const chip=e.target.closest('[data-v30-round-proof]');
  if(chip){e.preventDefault();e.stopPropagation();const host=$v('v30RoundHistory');openPremiumHistory(host?._roundRows||[],Number(chip.dataset.v30RoundProof));return;}
  const row=e.target.closest('[data-v37-history-row]');
  if(row){const modal=$v('v37HistoryModal');showPremiumProof(modal?._rows||[],Number(row.dataset.v37HistoryRow));}
 },true);
 $v('v37HistoryClose')?.addEventListener('click',closePremiumHistory);
 $v('v37HistoryModal')?.addEventListener('click',e=>{if(e.target.matches('[data-v37-history-backdrop]'))closePremiumHistory();});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closePremiumHistory();});
 document.addEventListener('input',e=>{const input=e.target.closest('[id^="v29Stake"]');if(input&&game){const slot=input.id.slice(-1);localStorage.setItem(`madbet_${game}_stake_${slot}`,input.value);}});
 document.addEventListener('click',e=>{const p=e.target.closest('[data-v30-preset]');if(p){const input=$v(`v29Stake${p.dataset.v30Preset}`);if(input){input.value=p.dataset.value;if(game)localStorage.setItem(`madbet_${game}_stake_${p.dataset.v30Preset}`,p.dataset.value);}return;}const placeBtn=e.target.closest('[data-v30-place]');if(placeBtn){place(Number(placeBtn.dataset.v30Place));return;}const cash=e.target.closest('[data-v30-cashout]');if(cash)cashout(cash.dataset.v30Cashout);});
 $v('v29Back')?.addEventListener('click',()=>{stop();showView('games');});
 $v('v30HistoryPrev')?.addEventListener('click',async()=>{if(historyPage>0){historyPage--;try{await loadHistoryPage();}catch(e){message(e.message||'Chargement de l’historique impossible.');}}});
 $v('v30HistoryNext')?.addEventListener('click',async()=>{historyPage++;try{await loadHistoryPage();}catch(e){historyPage=Math.max(0,historyPage-1);message(e.message||'Chargement de l’historique impossible.');}});
 function stop(){if(pollTimer){clearInterval(pollTimer);pollTimer=null;}if(visualTimer){clearInterval(visualTimer);visualTimer=null;}closePremiumHistory();game=null;round=null;ownBets=[];delete document.body.dataset.madbetV31Game;}
 window.MADBET_V30_OPEN=async key=>{if(!configs[key])return;try{const {data,error}=await sb.rpc('madbet_game_is_enabled',{p_game:key});if(error)throw error;if(data?.active===false){showGameMaintenance(key==='aviator'?'AviaD MG':key==='jetx'?'JetAv MG':key, data.message||'Jeu en cours de mise à jour.');return;}}catch(e){showNotice(e.message||'État du jeu indisponible.','error');return;}stop();lastHistoryAt=0;historyPage=0;game=key;$v('v29Stage').dataset.game=key;$v('v29Actions').dataset.signature='';const gamePage=document.querySelector('[data-view="v29-game"]');if(gamePage)gamePage.dataset.game=key;document.body.dataset.madbetV31Game=key;$v('v31IdentityMark').textContent=configs[key].mark;$v('v31IdentityKicker').textContent=configs[key].kicker;$v('v31IdentityTitle').textContent=configs[key].identity;$v('v31IdentityDesc').textContent=configs[key].identityDesc;$v('v29Title').textContent=configs[key].title;$v('v29Orb').textContent=configs[key].orb;$v('v29Description').textContent=configs[key].desc;$v('v29Status').textContent=configs[key].status;$v('v29Multiplier').textContent='1.00×';$v('v29Proof').hidden=true;$v('v29Actions').hidden=false;$v('v29RoundNo').textContent='TOUR —';$v('v29RoundPhase').textContent='SYNCHRONISATION';$v('v29Countdown').textContent='—';showView('v29-game');message('Connexion au tour commun du serveur…');await balance();await refresh();pollTimer=setInterval(refresh,500);startVisualTicker();};
 window.MADBET_V30_CLOSE=stop;
})();

// MadBet 2.7.2 — separated luxury native casino experiences in Découvrir.
(()=>{
 const room=document.getElementById('nativeGameRoom');if(!room)return;
 const rootGrid=document.getElementById('nativeGamesGrid');
 const grids={tables:document.getElementById('nativeTablesGrid'),instant:document.getElementById('nativeInstantGrid'),slots:document.getElementById('nativeSlotsGrid'),chance:document.getElementById('nativeChanceGrid'),live:document.getElementById('nativeLiveGrid')};
 if(!rootGrid&&!Object.values(grids).some(Boolean))return;
 const games=[['roulette','Roulette Royale','🎡','/v1/roulette','rng','tables','Table européenne · 0–36'],['blackjack','Blackjack 21','♠','/v1/blackjack','rng','tables','Cartes · stratégie'],['baccarat','Baccarat Privé','♛','/v1/baccarat','rng','tables','Player · Banker · Tie'],['plinko','Plinko Drop','🔴','/v1/instant','rng','instant','Chute · multiplicateurs'],['dice','Dice Precision','🎲','/v1/instant','rng','instant','Dés · seuil de gain'],['777','777 Grand Slots','7️⃣','/v1/slots','rng','slots','Machine classique'],['fruit','Fruit Palace','🍒','/v1/slots','rng','slots','Fruits · rouleaux'],['gems','Diamond Vault','💎','/v1/slots','rng','slots','Gemmes · rouleaux'],['lucky-wheel','Lucky Wheel','☸','/v1/lucky-wheel','rng','chance','Roue · secteurs'],['live-roulette','Live Roulette','📹','','live','live','Croupier en direct'],['live-baccarat','Live Baccarat','🎥','','live','live','Table en direct']];
 const money=n=>`${Number(n||0).toLocaleString('fr-FR')} MGA`,
 ref=()=>`mb-${Date.now()}-${Math.random().toString(36).slice(2,10)}`,
 esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 // Shared stake control was missing in v3.0.0; its ReferenceError prevented
 // every native game room from rendering when the user opened a tile.
 const stake='<label class="native-stake-field">Mise (MGA)<input name="stake" type="number" inputmode="numeric" min="400" max="500000" step="1" value="400" required></label>';
 let active='',bjRef='';
 const card=g=>`<button class="native-game-tile native-tile-${g[0]} ${g[4]==='live'?'is-locked':''}" type="button" data-native-game="${g[0]}"><span>${g[2]}</span><b>${g[1]}</b><small>${g[6]}</small><i>${g[4]==='live'?'FOURNISSEUR LIVE REQUIS':'OUVRIR LE JEU ↗'}</i></button>`;
 const categoryMeta={tables:['01','TABLES DE CASINO','Roulette, cartes et stratégie','Jeux de table'],instant:['02','JEUX INSTANTANÉS','Des manches rapides et animées','Instant'],slots:['03','MACHINES À SOUS','Rouleaux, symboles et jackpots','Slots'],chance:['04','JEUX DE CHANCE','La roue et ses secteurs','Chance'],live:['05','LIVE CASINO','Tables avec croupier en direct','Live']};
 if(rootGrid&&!Object.values(grids).some(Boolean)){
   rootGrid.classList.add('native-games-catalogue');
   rootGrid.innerHTML=Object.entries(categoryMeta).map(([key,meta])=>{const list=games.filter(g=>g[5]===key);return `<section class="discover-category discover-category-${key}" data-discover-category="${key}"><header class="discover-category-head"><span>${meta[0]}</span><div><small>UNIVERS MADBET</small><h3>${meta[1]}</h3><p>${meta[2]}</p></div><b>${String(list.length).padStart(2,'0')}</b></header><div class="discover-category-grid">${list.map(card).join('')}</div></section>`;}).join('');
   const toolbar=document.createElement('section');
   toolbar.className='discover-catalogue-tools';
   toolbar.setAttribute('aria-label','Recherche et filtres des jeux');
   toolbar.innerHTML=`<label class="discover-search"><span aria-hidden="true">⌕</span><input type="search" id="discoverGameSearch" placeholder="Rechercher un jeu…" autocomplete="off" aria-label="Rechercher un jeu"><kbd>⌕</kbd></label><div class="discover-filter-row" role="group" aria-label="Filtrer par catégorie"><button type="button" class="is-active" data-discover-filter="all" aria-pressed="true">Tous les jeux <b>11</b></button><button type="button" data-discover-filter="tables" aria-pressed="false">Tables <b>3</b></button><button type="button" data-discover-filter="instant" aria-pressed="false">Instantanés <b>2</b></button><button type="button" data-discover-filter="slots" aria-pressed="false">Slots <b>3</b></button><button type="button" data-discover-filter="chance" aria-pressed="false">Chance <b>1</b></button><button type="button" data-discover-filter="live" aria-pressed="false">Live <b>2</b></button></div><p class="discover-results-count" id="discoverResultsCount" aria-live="polite">11 expériences disponibles</p>`;
   rootGrid.parentNode.insertBefore(toolbar,rootGrid);
   const search=toolbar.querySelector('#discoverGameSearch');
   const count=toolbar.querySelector('#discoverResultsCount');
   let selectedCategory='all';
   const applyCatalogueFilter=()=>{
     const query=(search.value||'').trim().toLocaleLowerCase('fr');
     let visible=0;
     rootGrid.querySelectorAll('[data-discover-category]').forEach(section=>{
       const category=section.dataset.discoverCategory;
       const categoryMatches=selectedCategory==='all'||selectedCategory===category;
       let categoryVisible=0;
       section.querySelectorAll('[data-native-game]').forEach(tile=>{
         const matches=categoryMatches&&(!query||tile.textContent.toLocaleLowerCase('fr').includes(query));
         tile.hidden=!matches;
         if(matches){visible++;categoryVisible++;}
       });
       section.hidden=categoryVisible===0;
     });
     count.textContent=visible===1?'1 expérience disponible':`${visible} expériences disponibles`;
     count.dataset.empty=String(visible===0);
   };
   search.addEventListener('input',applyCatalogueFilter);
   toolbar.querySelectorAll('[data-discover-filter]').forEach(button=>button.addEventListener('click',()=>{
     selectedCategory=button.dataset.discoverFilter;
     toolbar.querySelectorAll('[data-discover-filter]').forEach(item=>{
       const active=item===button;item.classList.toggle('is-active',active);item.setAttribute('aria-pressed',String(active));
     });
     applyCatalogueFilter();
   }));
 } else {
   games.forEach(g=>{const host=grids[g[5]];if(host)host.insertAdjacentHTML('beforeend',card(g));});
 }
 const catalogueHost=rootGrid||Object.values(grids).find(Boolean);
 if(catalogueHost)catalogueHost.addEventListener('click',e=>{const b=e.target.closest('[data-native-game]');if(b)open(b.dataset.nativeGame);});
 function fields(id){if(id==='roulette')return `${stake}<label>Type<select name="betType"><option value="color">Couleur</option><option value="number">Numéro</option><option value="parity">Parité</option><option value="half">Moitié</option><option value="dozen">Douzaine</option><option value="column">Colonne</option></select></label><label>Sélection<select name="selection"><option value="red">Rouge</option><option value="black">Noir</option><option value="0">Numéro 0</option><option value="1">Numéro 1</option><option value="2">Numéro 2</option><option value="3">Numéro 3</option><option value="4">Numéro 4</option><option value="5">Numéro 5</option><option value="6">Numéro 6</option><option value="7">Numéro 7</option><option value="8">Numéro 8</option><option value="9">Numéro 9</option><option value="10">Numéro 10</option><option value="11">Numéro 11</option><option value="12">Numéro 12</option><option value="13">Numéro 13</option><option value="14">Numéro 14</option><option value="15">Numéro 15</option><option value="16">Numéro 16</option><option value="17">Numéro 17</option><option value="18">Numéro 18</option><option value="19">Numéro 19</option><option value="20">Numéro 20</option><option value="21">Numéro 21</option><option value="22">Numéro 22</option><option value="23">Numéro 23</option><option value="24">Numéro 24</option><option value="25">Numéro 25</option><option value="26">Numéro 26</option><option value="27">Numéro 27</option><option value="28">Numéro 28</option><option value="29">Numéro 29</option><option value="30">Numéro 30</option><option value="31">Numéro 31</option><option value="32">Numéro 32</option><option value="33">Numéro 33</option><option value="34">Numéro 34</option><option value="35">Numéro 35</option><option value="36">Numéro 36</option></select></label>`;if(id==='blackjack')return `${stake}<p>Blackjack classique · distribuer, tirer ou rester.</p>`;if(id==='baccarat')return `${stake}<label>Pari<select name="bet"><option value="player">Player</option><option value="banker">Banker</option><option value="tie">Tie</option></select></label>`;if(id==='plinko')return `${stake}<label>Risque<select name="risk"><option>low</option><option selected>medium</option><option>high</option></select></label>`;if(id==='dice')return `${stake}<label>Seuil<input name="target" type="number" min="2" max="98" value="50"></label><label>Direction<select name="direction"><option value="under">Under</option><option value="over">Over</option></select></label>`;if(['777','fruit','gems'].includes(id))return `${stake}<p>3 rouleaux · une ligne de paiement.</p>`;return `${stake}<p>Roue à 12 secteurs · multiplicateur affiché au résultat.</p>`;}
 async function open(id){
  const g=games.find(x=>x[0]===id);if(!g)return;
  // The catalogue remains usable if Supabase's optional browser client is not
  // initialized; the authenticated server API remains the authority for bets.
  if(g[4]==='live'){
    active=id;room.hidden=false;room.dataset.game=id;
    room.className=`native-game-room native-room-${id} native-room-fullscreen`;
    document.body.classList.add('native-game-open');
    room.innerHTML=`<header class="native-room-head"><button type="button" data-native-close>‹ Découvrir</button><div><small>LIVE CASINO · MADBET</small><h2>${g[2]} ${g[1]}</h2></div><span>ESPACE LIVE</span></header><section class="native-live-unavailable"><div class="native-live-unavailable-icon">${g[2]}</div><span class="native-live-status">FOURNISSEUR REQUIS</span><h3>Fournisseur Live Dealer non connecté</h3><p>Ce jeu ne peut pas être activé sans fournisseur officiel, flux vidéo réel, événements de table et règlement sécurisé. Aucun faux jeu ni faux résultat ne sera présenté comme du direct.</p><button type="button" class="native-secondary" data-native-close>Retour aux 11 jeux</button></section>`;
    room.scrollIntoView({behavior:'smooth'});return;
  }
  if(sb?.rpc){
    try{
      const {data,error}=await sb.rpc('madbet_game_is_enabled',{p_game:id});
      if(error)throw error;
      if(data?.active===false){showGameMaintenance(g[1],data.message||'Jeu temporairement désactivé par l’administration.');return;}
    }catch(e){
      showNotice(e.message||'Vérification de disponibilité impossible.','error');return;
    }
  }
  active=id;bjRef='';room.hidden=false;room.dataset.game=id;room.className=`native-game-room native-room-${id} native-room-fullscreen`;document.body.classList.add('native-game-open');if(g[4]==='live'){room.innerHTML=`<header class="native-room-head"><button type="button" data-native-close>‹ Découvrir</button><div><small>LIVE CASINO · MADBET</small><h2>${g[2]} ${g[1]}</h2></div><span>ESPACE LIVE</span></header><section class="native-live-unavailable"><div class="native-live-unavailable-icon">${g[2]}</div><span class="native-live-status">FOURNISSEUR REQUIS</span><h3>Préparation de la table en direct</h3><p>Cette expérience nécessite la connexion d’un fournisseur Live Dealer officiel, son flux vidéo et ses services de jeu sécurisés.</p><div class="native-live-checklist"><span>✓ Interface de la table préparée</span><span>✓ Accès catalogue disponible</span><span>◷ Connexion fournisseur en attente</span></div><button type="button" class="native-secondary" data-native-close>Retour aux 11 jeux</button></section>`;room.scrollIntoView({behavior:'smooth'});return;}const descriptors={roulette:['TABLE EUROPÉENNE','Faites vos jeux.','🎡','Rouge · Noir · Pair · Impair'],blackjack:['21 · TABLE DE CARTES','Battez le croupier sans dépasser 21.','♠','Distribuer · Tirer · Rester'],baccarat:['SALON PRIVÉ','Player contre Banker.','♛','Player · Banker · Tie'],plinko:['DROP ARENA','Laissez tomber la bille et découvrez son multiplicateur.','🔴','Risque faible · moyen · élevé'],dice:['DICE LAB','Choisissez votre seuil et votre direction.','🎲','Précision · probabilité'],777:['ROYAL REELS','La machine classique aux trois rouleaux.','7️⃣','Trois rouleaux · ligne de paiement'],fruit:['FRUIT PALACE','Un univers fruité et coloré.','🍒','Cerises · citrons · raisins'],gems:['DIAMOND VAULT','Un écrin de gemmes et de diamants.','💎','Gemmes · éclat · rouleaux'], 'lucky-wheel':['FORTUNE SPIN','La roue tourne, le résultat s’affiche.','☸','12 secteurs · multiplicateur']};const d=descriptors[id];
  const scenes={
   roulette:`<div class="mb-scene roulette-scene"><div class="roulette-wheel-art"><div class="roulette-wheel-inner">♛<b>0 · 00 · 36</b></div></div><div class="scene-side"><b>EUROPEAN TABLE</b><span>RED / BLACK / ZERO</span><i>FAITES VOS JEUX</i></div></div>`,
   blackjack:`<div class="mb-scene blackjack-scene"><div class="playing-card red-card">♥<strong>A</strong></div><div class="playing-card black-card">♠<strong>K</strong></div><div class="scene-side"><b>BLACKJACK 21</b><span>PLAYER VS DEALER</span><i>HIT · STAND</i></div></div>`,
   baccarat:`<div class="mb-scene baccarat-scene"><div class="baccarat-hand"><span>PLAYER</span><b>♠　♥</b></div><div class="baccarat-vs">VS</div><div class="baccarat-hand"><span>BANKER</span><b>♦　♣</b></div></div>`,
   plinko:`<div class="mb-scene plinko-scene"><div class="plinko-board">${Array.from({length:7},(_,r)=>`<div>${Array.from({length:r+3},()=>'<i></i>').join('')}</div>`).join('')}</div><div class="scene-side"><b>DROP ARENA</b><span>LOW · MEDIUM · HIGH</span><i>LET IT DROP</i></div></div>`,
   dice:`<div class="mb-scene dice-scene"><div class="dice-cube">⚄</div><div class="dice-cube second">⚂</div><div class="scene-side"><b>DICE LAB</b><span>PRECISION ENGINE</span><i>OVER / UNDER</i></div></div>`,
   '777':`<div class="mb-scene slots-scene slot-seven"><div class="slot-reel">7</div><div class="slot-reel">7</div><div class="slot-reel">7</div><div class="scene-side"><b>ROYAL REELS</b><span>JACKPOT MACHINE</span><i>SPIN TO WIN</i></div></div>`,
   fruit:`<div class="mb-scene slots-scene slot-fruit"><div class="slot-reel">🍒</div><div class="slot-reel">🍋</div><div class="slot-reel">🍇</div><div class="scene-side"><b>FRUIT PALACE</b><span>FRUIT COLLECTION</span><i>FRESH SPIN</i></div></div>`,
   gems:`<div class="mb-scene slots-scene slot-gems"><div class="slot-reel">💎</div><div class="slot-reel">🔷</div><div class="slot-reel">💠</div><div class="scene-side"><b>DIAMOND VAULT</b><span>PRECIOUS REELS</span><i>GEM SPIN</i></div></div>`,
   'lucky-wheel':`<div class="mb-scene fortune-scene"><div class="fortune-wheel">✦<b>FORTUNE</b></div><div class="scene-side"><b>FORTUNE SPIN</b><span>9 REWARD SECTORS</span><i>SPIN THE WHEEL</i></div></div>`
  };
  room.innerHTML=`<header class="native-room-head"><button data-native-close>‹ Découvrir</button><div><small>${d[0]}</small><h2>${g[2]} ${g[1]}</h2></div><span>COMPTE MGA · MISE 400–500 000</span></header><div class="native-game-showcase"><div class="native-showcase-mark">${d[2]}</div><div><small> MADBET EXCLUSIVE EXPERIENCE </small><h3>${d[1]}</h3><p>${d[3]}</p></div><span class="native-showcase-live"><i></i> SERVEUR ACTIF</span></div><section class="native-live-stage mb-stage-${id}" data-stage="${id}" aria-label="Zone de jeu animée">${scenes[id]}<div class="native-stage-status">PRÊT À JOUER</div><div class="native-stage-caption">Résultat vérifié par le serveur MadBet · MGA</div></section><form id="nativeGameForm" class="native-game-form">${fields(id)}<div class="native-game-actions"><button class="native-primary">${id==='blackjack'?'DISTRIBUER':id==='lucky-wheel'?'FAIRE TOURNER':id==='plinko'?'LANCER LA BILLE':id==='dice'?'LANCER LES DÉS':id.includes('777')||id==='fruit'||id==='gems'?'LANCER LES ROULEAUX':'JOUER'}</button><button type="button" class="native-secondary" data-native-history>Historique</button></div></form><div class="native-game-output" id="nativeGameOutput"><div class="native-output-idle"><span>${d[2]}</span><b>Votre table est prête.</b><small>Configurez votre partie puis lancez le jeu.</small></div></div><div id="nativeHistory" class="native-history" hidden></div>`;room.scrollIntoView({behavior:'smooth'});}
 Object.values(grids).filter(host=>host&&host!==catalogueHost).forEach(host=>host.addEventListener('click',e=>{const b=e.target.closest('[data-native-game]');if(b)open(b.dataset.nativeGame);}));
 function show(d){const el=document.getElementById('nativeGameOutput');if(!el)return;let extra='';if(d.reels)extra=`<div class="native-reels">${d.reels.map(x=>`<b>${esc(({CHERRY:'🍒',LEMON:'🍋',ORANGE:'🍊',GRAPE:'🍇',GEM:'💎',SEVEN:'7️⃣'})[x]||x)}</b>`).join('')}</div>`;if(d.resultNumber!==undefined||d.number!==undefined)extra+=`<div class="native-big-result">${esc(d.resultNumber??d.number)} ${esc(d.resultColor??d.color??'')}</div>`;if(d.slot!==undefined)extra+=`<div class="native-big-result">Case ${esc(d.slot)} · ${esc(d.multiplier)}×</div>`;if(d.roll!==undefined)extra+=`<div class="native-big-result">${esc(d.roll)} · ${d.won?'GAGNÉ':'PERDU'}</div>`;if(d.segmentLabel)extra+=`<div class="native-big-result">${esc(d.segmentLabel)} · ${esc(d.multiplier)}×</div>`;if(d.playerCards)extra+=`<p>Joueur : ${esc(d.playerCards.join(' · '))} (${esc(d.playerTotal??'—')})</p><p>${d.bankerCards?'Banquier':'Croupier'} : ${esc((d.dealerCards||d.bankerCards||[]).join(' · '))} (${esc(d.dealerTotal??d.bankerTotal??'—')})</p>`;const payout=Number(d.payout??d.grossPayout??0),net=Number(d.netResult??payout-Number(d.stake||0));el.innerHTML=`${extra}<p>Gain : <b>${money(payout)}</b> · Net : <b class="${net>=0?'positive':'negative'}">${net>=0?'+':''}${money(net)}</b></p><small>Solde après partie : ${money(d.balanceAfter??d.balance)}</small>${active==='blackjack'&&d.status==='active'?'<div class="native-game-actions"><button type="button" class="native-primary" data-bj="hit">TIRER</button><button type="button" class="native-secondary" data-bj="stand">RESTER</button></div>':''}`;}
 async function bj(action){if(!bjRef)return;try{show(await api('/v1/blackjack/action',{method:'POST',body:JSON.stringify({action,reference:bjRef,actionId:ref()})}));}catch(e){showNotice(e.message,'error');}}
 async function animateGame(id){
  const stage=room.querySelector('.native-live-stage');if(!stage)return;
  stage.classList.remove('is-running','is-result');void stage.offsetWidth;
  stage.classList.add('is-running');
  const status=stage.querySelector('.native-stage-status');
  const labels={roulette:'LA ROULETTE TOURNE…',blackjack:'DISTRIBUTION DES CARTES…',baccarat:'DISTRIBUTION PLAYER / BANKER…',plinko:'LA BILLE EST EN CHUTE…',dice:'LANCEMENT DES DÉS…', '777':'LES ROULEAUX TOURNENT…',fruit:'LES FRUITS TOURNENT…',gems:'LES GEMMES TOURNENT…','lucky-wheel':'LA ROUE TOURNE…'};
  if(status)status.textContent=labels[id]||'PARTIE EN COURS…';
  await new Promise(resolve=>setTimeout(resolve,id==='roulette'||id==='lucky-wheel'?1850:1150));
 }
 function finishStage(data){
  const stage=room.querySelector('.native-live-stage');if(!stage)return;
  stage.classList.remove('is-running');stage.classList.add('is-result');
  const status=stage.querySelector('.native-stage-status');
  const result=data.resultNumber??data.number??data.segmentLabel??(data.roll!==undefined?data.roll:(data.reels?data.reels.map(x=>({CHERRY:'🍒',LEMON:'🍋',ORANGE:'🍊',GRAPE:'🍇',GEM:'💎',SEVEN:'7️⃣'})[x]||x).join(' '):data.status??'RÉSULTAT CONFIRMÉ'));
  if(status)status.textContent=String(result);
  const core=stage.querySelector('.native-stage-core');if(core)core.textContent=data.resultNumber??data.number??(data.reels?'🎰':data.segmentLabel?'☸':data.slot!==undefined?'●':data.roll!==undefined?'🎲':data.playerCards?'♠':'✦');
 }
 async function play(form){const f=new FormData(form),stake=Number(f.get('stake'));if(!Number.isSafeInteger(stake)||stake<400||stake>500000)throw Error('Mise autorisée : 400 à 500 000 MGA.');let path,body={stake,reference:ref()};if(active==='roulette'){path='/v1/roulette/spin';Object.assign(body,{betType:f.get('betType'),selection:f.get('selection')});}else if(active==='blackjack'){path='/v1/blackjack/action';bjRef=body.reference;Object.assign(body,{action:'deal',actionId:ref()});}else if(active==='baccarat'){path='/v1/baccarat/bet';body.bet=f.get('bet');}else if(active==='plinko'){path='/v1/instant/plinko/drop';body.risk=f.get('risk');}else if(active==='dice'){path='/v1/instant/dice/roll';Object.assign(body,{target:Number(f.get('target')),direction:f.get('direction')});}else if(['777','fruit','gems'].includes(active)){path='/v1/slots/spin';body.game=active;}else path='/v1/lucky-wheel/spin';const pending=animateGame(active);const result=await api(path,{method:'POST',body:JSON.stringify(body)});await pending;if(!result||typeof result!=='object')throw Error('Le serveur a retourné un résultat invalide.');finishStage(result);show(result);}
 async function history(){let path=active==='plinko'||active==='dice'?`/v1/instant/${active}/history?limit=30`:['777','fruit','gems'].includes(active)?`/v1/slots/${active}/history?limit=30`:active==='roulette'?'/v1/roulette/history?limit=30':active==='blackjack'?'/v1/blackjack/history?limit=30':active==='baccarat'?'/v1/baccarat/history?limit=30':'/v1/lucky-wheel/history?limit=30';try{const rows=await api(path),el=document.getElementById('nativeHistory');el.hidden=false;el.innerHTML=rows.length?`<h3>30 dernières parties</h3>${rows.map(r=>`<article><span>${esc(new Date(r.created_at).toLocaleString('fr-FR'))}</span><b>${esc(r.multiplier??r.result_number??r.status??r.segment_label??(r.won?'Gagné':'Perdu'))}</b><strong>${money(r.payout??r.gross_payout??0)}</strong></article>`).join('')}`:'<p>Aucune partie enregistrée.</p>';}catch(e){showNotice(e.message,'error');}}
 room.addEventListener('click',e=>{if(e.target.closest('[data-native-close]')){room.hidden=true;document.body.classList.remove('native-game-open');}const b=e.target.closest('[data-bj]');if(b)bj(b.dataset.bj);if(e.target.closest('[data-native-history]'))history();});room.addEventListener('submit',async e=>{if(e.target.id!=='nativeGameForm')return;e.preventDefault();const b=e.target.querySelector('.native-primary'),label=b.textContent;b.disabled=true;b.textContent='TRAITEMENT…';try{await play(e.target);}catch(err){showNotice(err.message||'Jeu indisponible.','error');}finally{b.disabled=false;b.textContent=label;}});
})();
