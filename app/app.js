const $ = (selector) => document.querySelector(selector);
const API = window.KLSBET_API_URL || `${location.origin}/api`;
const sb = window.supabase?.createClient ? window.supabase.createClient(window.KLSBET_SUPABASE_URL, window.KLSBET_SUPABASE_KEY, {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'klsbet-auth-session'}}) : null;
let token = localStorage.getItem('klsbet_token') || null;
let refreshToken = localStorage.getItem('klsbet_refresh_token') || null;
let cachedUser = null;
try { cachedUser = JSON.parse(localStorage.getItem('klsbet_user') || 'null'); } catch {}
let currentUser = null;
let adminAccessVerified = false;
let livePoll = null;
let presenceClient = null;
let presenceChannel = null;
let authMode = 'login';
let accountDb = null;
let demoBalance = 0;
let cashBalance = 0;
function canOpenAdmin() {
  // L'accès admin n'est accordé qu'après confirmation explicite par le RPC Supabase.
  // Le rôle/email en cache côté navigateur ne suffit jamais.
  return Boolean(adminAccessVerified && currentUser && !currentUser.isSuspended && currentUser.role === 'admin');
}

const fmtTime = value => value ? new Date(value).toLocaleTimeString('fr-FR', {hour12:false}) : '--:--:--';
function showNotice(message, kind='info') {
  const box = $('#notice');
  if (!box) return;
  box.replaceChildren();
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
  box.append(text, close);
  box.dataset.kind = kind;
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
  catch { throw new Error(`Serveur inaccessible (${API}). Votre session est conservée ; réessayez lorsque le serveur sera disponible.`); }
  if (result.response.status === 401 && path !== '/auth/refresh' && refreshToken) {
    const renewed = await renewSession();
    if (renewed === true) {
      try { result = await rawRequest(path, options); }
      catch { throw new Error('Serveur temporairement inaccessible. Votre session reste enregistrée.'); }
    }
  }
  if (!result.response.ok) throw new Error(result.data.error || `Erreur serveur (${result.response.status}).`);
  return result.data;
}
function showView(view) {
  if (view === 'admin' && !canOpenAdmin()) {
    showNotice('Accès réservé aux administrateurs.', 'error');
    view = 'profile';
  }
  if (view !== 'splash' && view !== 'auth' && view !== 'category') localStorage.setItem('klsbet_last_view', view);
  document.querySelectorAll('[data-view]').forEach(section => { section.hidden = section.dataset.view !== view; });
  if (view === 'profile') { document.querySelectorAll('[data-view=\"profile\"] .profile-card').forEach(card => { if (card.id !== 'profilePanel' && card.id !== 'profileAdminCard') card.hidden = false; }); const adminCard = $('#profileAdminCard'); if (adminCard) { adminCard.hidden = !canOpenAdmin(); adminCard.setAttribute('aria-hidden', String(!canOpenAdmin())); } returnToProfileHome(); }
  document.body.classList.toggle('casino-view', view === 'games');
  if ($('#appHeader')) $('#appHeader').hidden = view === 'auth';
  if ($('#globalBack')) $('#globalBack').hidden = !['games','category','crash-more'].includes(view);
  const footer = document.querySelector('.app-footer');
  if (footer) footer.hidden = false;
  if ($('#bottomNav')) $('#bottomNav').hidden = view === 'auth';
  document.querySelectorAll('[data-bottom]').forEach(button => button.classList.toggle('active', button.dataset.bottom === view || (view === 'category' && button.dataset.bottom === 'games') || ((view === 'game' && button.textContent.includes('AviaD MG')) || (view === 'jetx' && button.textContent.includes('Casino')))));
  if (view === 'game') startLive();
  if (view === 'jetx') startJetX();
  window.scrollTo({top:0, behavior:'smooth'});
}
function numericAccountId(value) {
  const source=String(value||'klsbet-user'); let hash=2166136261;
  for(let i=0;i<source.length;i++){hash^=source.charCodeAt(i);hash=Math.imul(hash,16777619);}
  return String(Math.abs(hash>>>0)).padStart(10,'0').slice(0,10);
}
function setUserUI() {
  if (currentUser) localStorage.setItem('klsbet_user', JSON.stringify(currentUser));
  const name = currentUser?.fullName || 'Joueur';
  $('#profileName').textContent = name;
  $('#profileEmail').textContent = currentUser?.email || '—';
  $('#profileNumericId')?.replaceChildren(document.createTextNode(numericAccountId(currentUser?.id))); 
  $('#profileAvatar').textContent = name.trim().charAt(0).toUpperCase() || '♙';
  const adminCard = $('#profileAdminCard');
  if (adminCard) { adminCard.hidden = !canOpenAdmin(); adminCard.setAttribute('aria-hidden', String(!canOpenAdmin())); }
}
async function startPresence() {
  if (!currentUser?.id || !window.supabase?.createClient) return;
  try {
    if (presenceChannel) await presenceClient.removeChannel(presenceChannel);
    presenceClient = window.supabase.createClient(window.KLSBET_SUPABASE_URL, window.KLSBET_SUPABASE_KEY, {auth:{persistSession:false,autoRefreshToken:false}});
    if (token) presenceClient.realtime.setAuth(token);
    presenceChannel = presenceClient.channel('klsbet-online-presence', {config:{presence:{key:currentUser.id}}});
    presenceChannel.on('presence', {event:'sync'}, () => { const count=Object.keys(presenceChannel.presenceState()).length; $('#onlineCount').textContent=String(count); if($('#jetxOnline')) $('#jetxOnline').textContent=count.toLocaleString('fr-FR'); });
    await presenceChannel.subscribe(async status => { if (status === 'SUBSCRIBED') await presenceChannel.track({user_id:currentUser.id, online_at:new Date().toISOString()}); });
  } catch (error) { console.warn('Presence indisponible', error); }
}
async function stopPresence() {
  if (presenceChannel && presenceClient) { try { await presenceClient.removeChannel(presenceChannel); } catch {} }
  presenceChannel = null; presenceClient = null;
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
      const {data,error}=await sb.from('profiles').select('full_name,role,is_suspended').eq('user_id',user.id).maybeSingle();
      if (!error) profile=data;
    } catch {}
    const isSuspended=Boolean(access?.is_suspended ?? profile?.is_suspended);
    if (isSuspended) { await sb.auth.signOut(); token=null; refreshToken=null; localStorage.removeItem('klsbet_token'); localStorage.removeItem('klsbet_refresh_token'); localStorage.removeItem('klsbet_user'); throw new Error('Ce compte est temporairement suspendu. Contactez le service client.'); }
    const role=access?.role || profile?.role || 'user';
    adminAccessVerified = access?.role === 'admin';
    currentUser={id:user.id,email:user.email,fullName:profile?.full_name || user.user_metadata?.full_name || user.email?.split('@')[0] || 'Joueur',role,isSuspended};
    setUserUI();
    await loadDemoWallet();
    startPresence();
    return true;
  } catch (error) {
    // A network/database outage must not erase a valid Supabase session.
    console.warn('Session/profil indisponible:',error.message);
    adminAccessVerified = false;
    const {data:{session}}=await sb.auth.getSession().catch(()=>({data:{session:null}}));
    if (session) {
      token=session.access_token; refreshToken=session.refresh_token;
      if (!currentUser) { try { const {data:{user}}=await sb.auth.getUser(); currentUser=user?{id:user.id,email:user.email,fullName:user.user_metadata?.full_name||user.email?.split('@')[0]||'Joueur',role:'user',isSuspended:false}:null; } catch {} }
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
    $('#profileBalance').textContent = `${cashBalance.toLocaleString('fr-FR')} MGA`;
    if (document.body.classList.contains('profile-balance-hidden')) $('#profileBalance').textContent = '•••••• MGA';
  } catch (error) {
    console.warn('Portefeuille MadBet indisponible :', error.message);
    $('#profileBalance').textContent = 'Indisponible';
  }
}
let mesParisRows = [];
let mesParisPage = 1;
const MES_PARIS_PAGE_SIZE = 5;
function renderMesParisPage() {
  const panel = $('#profilePanel');
  if (!panel) return;
  const totalPages = Math.max(1, Math.ceil(mesParisRows.length / MES_PARIS_PAGE_SIZE));
  mesParisPage = Math.min(Math.max(1, mesParisPage), totalPages);
  const pageRows = mesParisRows.slice((mesParisPage - 1) * MES_PARIS_PAGE_SIZE, mesParisPage * MES_PARIS_PAGE_SIZE);
  const money = value => `${Number(value || 0).toLocaleString('fr-FR')} MGA`;
  const label = status => ({cashed_out:'Gagné',won:'Gagné',paid:'Gagné',lost:'Perdu',active:'En cours',pending:'En cours',open:'En cours',settled:'Terminé'})[String(status||'').toLowerCase()] || 'En cours';
  const rowsHtml = pageRows.map(row => {
    const state = label(row.status);
    const positive = ['cashed_out','won','paid'].includes(String(row.status||'').toLowerCase());
    const negative = String(row.status||'').toLowerCase()==='lost';
    const amount = positive ? `+${money(row.payout)}` : negative ? `-${money(row.stake)}` : 'En attente';
    const date = row.created_at ? new Date(row.created_at).toLocaleString('fr-FR') : 'Date indisponible';
    let detail = row.detail || '';
    if (row.game === 'Aviator GM' || row.game === 'AviALL MG') detail = `Tour #${row.round_no ?? row.round ?? '—'} · Mise ${money(row.stake)}` + (row.cashout_multiplier ? ` · Cashout ${Number(row.cashout_multiplier).toFixed(2)}x` : '');
    if (row.game === 'JetX') detail = `Tour #${row.round_no ?? '—'} · Mise ${money(row.stake)}` + (row.cashout_multiplier ? ` · Cashout ${Number(row.cashout_multiplier).toFixed(2)}x` : '');
    if (row.game === 'Foot Virtuel') detail = `${row.home_team || 'Équipe'} – ${row.away_team || 'Équipe'}${Number.isFinite(Number(row.home_score)) && Number.isFinite(Number(row.away_score)) ? ` · ${row.home_score}-${row.away_score}` : ''} · ${row.selection || row.market || 'Pari'} · Mise ${money(row.stake)}`;
    return `<article class="profile-bet-row"><div class="profile-bet-title"><strong>${row.game === 'Aviator GM' || row.game === 'AviALL MG' ? '✈' : row.game === 'JetX' ? '🚀' : '⚽'} ${escapeHtml(row.game==='Aviator GM' || row.game==='AviALL MG'?'AviaD MG':row.game==='JetX'?'JetAv MG':row.game)}</strong><small>${escapeHtml(detail)} · ${escapeHtml(date)}</small></div><span class="profile-bet-status ${escapeHtml(row.status)}">${state}</span><b>${amount}</b></article>`;
  }).join('');
  panel.innerHTML = `<button type="button" class="profile-panel-back" data-profile-back>‹ Profil</button><div class="profile-subpage-heading"><span class="profile-subpage-icon">♜</span><div><h2>Historiques</h2><p>Historique réel de vos jeux, parties terminées et en cours</p></div></div><section class="profile-game-history"><h3>Activités de jeu</h3>${rowsHtml || '<div class="empty-state">Aucun historique de jeu enregistré pour le moment.</div>'}${mesParisRows.length > MES_PARIS_PAGE_SIZE ? `<nav class="profile-history-pagination" aria-label="Pagination des historiques"><button type="button" data-mes-paris-page="-1" ${mesParisPage===1?'disabled':''}>‹ Précédent</button><span>Page ${mesParisPage} / ${totalPages} · ${mesParisRows.length} paris</span><button type="button" data-mes-paris-page="1" ${mesParisPage===totalPages?'disabled':''}>Suivant ›</button></nav>` : ''}</section>`;
  panel.querySelector('[data-profile-back]')?.addEventListener('click', () => { panel.hidden=true; document.querySelectorAll('.profile-card').forEach(card=>{if(card!==panel)card.hidden=false;}); });
}
async function loadDemoBets() {
  const panel = $('#profilePanel');
  panel.innerHTML = '<button type="button" class="profile-panel-back" data-profile-back>‹ Profil</button><h2>Historiques</h2><p class="muted">Chargement de votre historique…</p>'; panel.querySelector('[data-profile-back]')?.addEventListener('click',()=>{panel.hidden=true;document.querySelectorAll('.profile-card').forEach(card=>{if(card!==panel)card.hidden=false;});});
  try {
    const db = await getAccountDb();
    if (!db) throw new Error('Connexion requise.');
    const calls = await Promise.all([
      db.rpc('klsbet_aviator_my_bets', {p_limit:100}),
      db.rpc('klsbet_jetx_my_bets', {p_limit:100}),
      db.rpc('klsbet_virtual_my_bets_with_results', {p_limit:100})
    ]);
    const [aviatorResult, jetxResult, virtualResult] = calls;
    for (const result of calls) if (result.error) throw result.error;
    const aviator = Array.isArray(aviatorResult.data) ? aviatorResult.data : (aviatorResult.data?.items || []);
    const jetx = Array.isArray(jetxResult.data) ? jetxResult.data : (jetxResult.data?.items || []);
    const virtual = Array.isArray(virtualResult.data) ? virtualResult.data : (virtualResult.data?.items || []);
    const combined = [
      ...aviator.map(x=>({...x,game:'Aviator GM'})),
      ...jetx.map(x=>({...x,game:'JetX'})),
      ...virtual.map(x=>({...x,game:'Foot Virtuel'}))
    ];
    // A game bet is identified by its persistent row id; fallback keys only cover
    // older RPC payloads that do not expose an id. Never merge different games.
    const seen = new Set();
    mesParisRows = combined.filter(row => {
      const identity = row.id || row.bet_id || row.ticket_id ||
        `${row.round_id||row.match_id||row.round_no||row.match_no||'unknown'}:${row.created_at||''}:${row.stake||0}:${row.selection||row.market||''}`;
      const key = `${row.game}:${identity}`;
      if (seen.has(key)) return false;
      seen.add(key); return true;
    }).sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));
    mesParisPage = 1;
    renderMesParisPage();
  } catch (error) {
    panel.innerHTML = `<button type="button" class="profile-panel-back" data-profile-back>‹ Profil</button><h2>Historiques</h2><div class="empty-state">Historique indisponible : ${escapeHtml(error.message)}</div>`; panel.querySelector('[data-profile-back]')?.addEventListener('click',()=>{panel.hidden=true;document.querySelectorAll('.profile-card').forEach(card=>{if(card!==panel)card.hidden=false;});});
  }
}
document.addEventListener('click', event => {
  const pageButton = event.target.closest('[data-mes-paris-page]');
  if (pageButton && !pageButton.disabled) { mesParisPage += Number(pageButton.dataset.mesParisPage || 0); renderMesParisPage(); }
});

function openAuth(mode='login') {
  authMode = mode;
  $('#authTitle').textContent = mode === 'register' ? 'Créer un compte' : mode === 'verify' ? 'Vérification de l’e-mail' : 'Connexion';
  $('#authSubtitle').textContent = mode === 'register' ? 'Créez votre espace.' : mode === 'verify' ? 'Saisissez le code envoyé à votre adresse e-mail.' : 'Accédez à votre espace.';
  $('#fullNameField').hidden = mode !== 'register';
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
      const fullName=$('#authFullName').value.trim(), password=$('#authPassword').value;
      if (!fullName) throw new Error('Veuillez saisir votre nom complet.');
      if (password.length<10) throw new Error('Le mot de passe doit contenir au moins 10 caractères.');
      if (!$('#ageConfirmed').checked) throw new Error('Veuillez confirmer que vous avez 18 ans ou plus.');
      result=await sb.auth.signUp({email,password,options:{data:{full_name:fullName},emailRedirectTo:`${location.origin}/`}});
      if (result.error) throw result.error;
      // Registration never logs the user in automatically: return to the login form.
      if (result.data?.session) await sb.auth.signOut();
      token=null; refreshToken=null; currentUser=null; adminAccessVerified=false;
      localStorage.removeItem('klsbet_token'); localStorage.removeItem('klsbet_refresh_token');
      localStorage.removeItem('klsbet_user'); localStorage.removeItem('klsbet_last_view');
      $('#authEmail').value=email;
      $('#authPassword').value='';
      openAuth('login');
      const registerFeedback=$('#authFeedback');
      registerFeedback.textContent='Compte créé. Vérifiez votre e-mail si une confirmation est demandée, puis connectez-vous avec votre adresse et votre mot de passe.';
      registerFeedback.hidden=false;
      showView('auth');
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
    if (!result?.data?.session) throw new Error('Connexion impossible : vérifiez votre adresse e-mail et votre mot de passe.');
    token=result.data.session.access_token; refreshToken=result.data.session.refresh_token;
    localStorage.setItem('klsbet_token',token); localStorage.setItem('klsbet_refresh_token',refreshToken);
    $('#authDialog').close();
    const ok=await refreshAccount();
    if (ok===false) throw new Error('Connexion non confirmée. Vérifiez votre adresse e-mail et réessayez.');
    showView(localStorage.getItem('klsbet_last_view') || 'home');
    showNotice(modeAtSubmit==='register'?'Votre compte a été créé avec succès.':'Connexion réussie.','success');
  } catch(error) {
    const message=error?.message||'Une erreur est survenue.';
    feedback.textContent=/already registered|already been registered/i.test(message)?'Cette adresse e-mail possède déjà un compte. Connectez-vous.':message;
    feedback.hidden=false;
  } finally {
    submit.disabled=false;
    submit.textContent=authMode==='register'?'Créer mon compte':authMode==='verify'?'Vérifier le code':'Se connecter';
  }
});

// Catalogue unique des 17 crash games : seul AviALL MG est activé.
const crashCatalogue = [
  {name:'JetX',provider:'SmartSoft',art:'jetx',mark:'✈'},
  {name:'AviALL MG',provider:'Spribe',key:'aviator',art:'aviator',mark:'➤'},
  {name:'SplitX',provider:'SmartSoft',art:'splitx',mark:'✂'},
  {name:'Skydot',provider:'Casino game',art:'skydot',mark:'✈'},
  {name:'Orizon',provider:'Casino game',art:'orizon',mark:'☁'},
  {name:'PropelX',provider:'Casino game',art:'propel',mark:'🚀'},
  {name:'Infinity Crash',provider:'Casino game',art:'infinity',mark:'∞'},
  {name:'AviaShow',provider:'Casino game',art:'aviashow',mark:'✈'},
  {name:'Nebula Crash',provider:'Casino game',art:'nebula',mark:'✦'},
  {name:'BalloonX',provider:'SmartSoft',art:'balloon',mark:'●'},
  {name:'Air Boss',provider:'Casino game',art:'airboss',mark:'✈'},
  {name:'Rocketon',provider:'Galaxsys',art:'rocketon',mark:'🚀'},
  {name:"Don't Crash",provider:'Casino game',art:'dontcrash',mark:'🎮'},
  {name:'HelicopterX',provider:'SmartSoft',art:'helicopter',mark:'🚁'},
  {name:'Spaceman',provider:'Pragmatic Play',art:'spaceman',mark:'♙'},
  {name:'CricketX',provider:'SmartSoft',art:'cricket',mark:'🏏'},
  {name:'Limbo Rider',provider:'Casino game',art:'limbo',mark:'🏎'}
];
const crashGrid = $('#crashGameGrid');
const crashMoreToggle = $('#crashMoreToggle');
let showRemainingCrashGames = false;
function renderCrashGames() {
  if (!crashGrid) return;
  const start = 0;
  const visibleGames = crashCatalogue.slice(0, 6);
  crashGrid.innerHTML = visibleGames.map((game,localIndex)=>{
    const index = start + localIndex;
    const active = game.key === 'aviator' || game.name === 'JetX';
    const displayName = game.name === 'JetX' ? 'JetAv MG' : game.key === 'aviator' ? 'AviaD MG' : game.name;
    return `<button type="button" class="crash-game-card art-${game.art} ${active?'is-active':'is-pending'}" data-crash-game="${index}" aria-label="${active?'Ouvrir':'Jeu en attente'} ${displayName}"><span class="crash-art-symbol" aria-hidden="true">${game.mark}</span><span class="crash-art-title">${displayName}</span><span class="crash-game-state">${active?'ACTIF':'EN ATTENTE'}</span></button>`;
  }).join('');
  if (crashMoreToggle) {
    crashMoreToggle.hidden = false;
    crashMoreToggle.setAttribute('aria-expanded', String(showRemainingCrashGames));
    crashMoreToggle.textContent = 'Découvrir les 11 autres jeux →';
  }
}
renderCrashGames();
if(crashGrid&&!crashGrid.querySelector('[data-open-keno]'))crashGrid.insertAdjacentHTML('beforeend','<button type="button" class="crash-game-card art-keno is-active" data-open-keno><span class="crash-art-symbol">🎱</span><span class="crash-art-title"><img class="casino-game-logo" src="assets/kenod-mg-logo.svg" alt="KenoD MG"></span><span class="crash-game-state">KENOD MG · ACTIF</span></button>');
if(crashGrid&&!crashGrid.querySelector('[data-open-minos]'))crashGrid.insertAdjacentHTML('beforeend','<button type="button" class="crash-game-card art-minos is-active" data-open-minos><span class="crash-art-symbol">💎</span><span class="crash-art-title"><img class="casino-game-logo" src="assets/minos-mg-logo.svg" alt="MinoS MG"></span><span class="crash-game-state">ACTIF</span></button>');
// KENOD MG — Supabase RPC wallet + draw + history.
(()=>{
 const grid=$('#kenoGrid');if(!grid)return;let selected=new Set(),page=0,rows=[];const fmt=n=>Number(n||0).toLocaleString('fr-FR')+' MGA';
 const balance=async()=>{try{const {data:{session}}=await sb.auth.getSession();if(!session)return;const {data,error}=await sb.from('cash_wallets').select('balance').eq('user_id',session.user.id).single();if(error)throw error;$('#kenoBalance').textContent=fmt(data.balance);}catch{$('#kenoBalance').textContent='Indisponible';}};
 const paint=()=>{grid.innerHTML=Array.from({length:40},(_,i)=>i+1).map(n=>`<button type="button" data-keno-number="${n}" class="${selected.has(n)?'selected':''}">${n}</button>`).join('');$('#kenoSelectedCount').textContent=`${selected.size} / 10 sélectionnés`;};
 grid.addEventListener('click',e=>{const b=e.target.closest('[data-keno-number]');if(!b)return;const n=+b.dataset.kenoNumber;if(selected.has(n))selected.delete(n);else if(selected.size<10)selected.add(n);paint();});
 $('#kenoAuto')?.addEventListener('click',()=>{selected=new Set();const nums=Array.from({length:40},(_,i)=>i+1);for(let i=nums.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[nums[i],nums[j]]=[nums[j],nums[i]];}selected=new Set(nums.slice(0,5));paint();});$('#kenoClear')?.addEventListener('click',()=>{selected.clear();paint();});
 async function history(){try{const {data,error}=await sb.rpc('klsbet_keno_history',{p_limit:10,p_offset:page*10});if(error)throw error;rows=data||[];$('#kenoHistory').innerHTML=rows.length?rows.map((r,i)=>`<article class="history-row"><b>${new Date(r.created_at).toLocaleString('fr-FR')}</b><p>Choisis : ${(r.selected_numbers||[]).join(', ')}</p><p>Tirage : ${(r.drawn_numbers||[]).join(', ')}</p><small>${r.matches} correspondance(s) · Mise ${fmt(r.stake)} · ×${Number(r.multiplier||0).toFixed(2)} · Gain ${fmt(r.payout)}</small><button type="button" data-keno-detail="${i}">Détails & preuve</button></article>`).join(''):'Aucun tirage.';$('#kenoPage').textContent=String(page+1);$('#kenoPrev').disabled=page===0;$('#kenoNext').disabled=rows.length<10;$('#kenoHistory').querySelectorAll('[data-keno-detail]').forEach(b=>b.addEventListener('click',()=>{const r=rows[Number(b.dataset.kenoDetail)],d=$('#kenoHistoryDetail');d.hidden=false;d.innerHTML=`<b>Détail du tirage</b><p>ID : <code>${r.id}</code></p><p>Solde après : ${fmt(r.balance_after)}</p><p>Client seed : <code>${r.client_seed||''}</code></p><p>Server seed : <code>${r.server_seed||''}</code></p><p>SHA-256 : <code>${r.server_seed_hash||''}</code></p><p>Nonce : ${r.nonce} · ${r.algorithm||''}</p>`;}));}catch{$('#kenoHistory').textContent='Historique indisponible : appliquez la migration Supabase.';}}
 $('#kenoPrev')?.addEventListener('click',()=>{if(page){page--;history();}});$('#kenoNext')?.addEventListener('click',()=>{if(rows.length===10){page++;history();}});$('#kenoBack')?.addEventListener('click',()=>showView('games'));
 $('#kenoStart')?.addEventListener('click',async()=>{const stake=Number($('#kenoStake').value);if(!selected.size||!Number.isSafeInteger(stake)||stake<100){showNotice('Choisissez 1 à 10 numéros et une mise d’au moins 100 MGA.','error');return;}const btn=$('#kenoStart');btn.disabled=true;try{const {data,error}=await sb.rpc('klsbet_keno_play',{p_selected_numbers:[...selected].sort((a,b)=>a-b),p_stake:stake,p_client_seed:crypto.randomUUID()});if(error)throw error;const d=Array.isArray(data)?data[0]:data;$('#kenoResult').innerHTML=`<b>${d.matches} correspondance(s)</b><p>Tirage : ${(d.drawn_numbers||[]).join(' · ')}</p><p>Gain : ${fmt(d.payout)} · Solde : ${fmt(d.balance)}</p><small>Hash SHA-256 : ${d.server_seed_hash}</small><details><summary>Preuve du tirage</summary><p>Server seed : <code>${d.server_seed}</code></p><p>Client seed : <code>${d.client_seed}</code> · Nonce : ${d.nonce}</p></details>`;await balance();page=0;await history();selected.clear();paint();}catch(e){showNotice(e.message||'Erreur KENOD MG.','error');}finally{btn.disabled=false;}});
 async function loadKenoAnalytics(){try{const {data,error}=await sb.rpc('klsbet_keno_analytics',{p_days:30});if(error)throw error;const d=data||{};$('#kenoStatGames').textContent=Number(d.total_games||0).toLocaleString('fr-FR');$('#kenoStatStake').textContent=fmt(d.total_stake);$('#kenoStatPayout').textContent=fmt(d.total_payout);const net=Number(d.net_result||0);$('#kenoStatNet').textContent=(net>0?'+':'')+fmt(net);$('#kenoStatNet').classList.toggle('is-positive',net>0);$('#kenoStatNet').classList.toggle('is-negative',net<0);const freq=d.frequencies||[];const max=Math.max(1,...freq.map(x=>Number(x.appearances||0)));$('#kenoNumberStats').innerHTML=freq.map(x=>`<div class="frequency-item"><span>${x.number}</span><i><em style="width:${Math.min(100,Number(x.appearances||0)/max*100)}%"></em></i><b>${x.appearances}</b></div>`).join('');}catch(e){const el=$('#kenoNumberStats');if(el)el.textContent='Statistiques indisponibles. Exécutez la migration 2.4.11.';}}
 function exportKenoCsv(){const data=[['Date','Choisis','Tirés','Correspondances','Mise MGA','Multiplicateur','Gain MGA','Solde après','Hash'],...rows.map(r=>[r.created_at,(r.selected_numbers||[]).join(' '),(r.drawn_numbers||[]).join(' '),r.matches,r.stake,r.multiplier,r.payout,r.balance_after,r.server_seed_hash])];const csv=data.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download='kenod-mg-historique.csv';a.click();URL.revokeObjectURL(a.href);}
 $('#kenoExport')?.addEventListener('click',exportKenoCsv);
 paint();balance();window.KLSBET_KENO_OPEN=()=>{showView('keno');balance();history();loadKenoAnalytics();};
})();
document.addEventListener('click',event=>{
  const keno=event.target.closest('[data-open-keno]');if(keno){window.KLSBET_KENO_OPEN?.();return;}const minos=event.target.closest('[data-open-minos]');if(minos){window.KLSBET_MINOS_OPEN?.();return;}
  const button=event.target.closest('[data-crash-game]'); if(!button)return;
  const game=crashCatalogue[Number(button.dataset.crashGame)]; if(!game)return;
  if(game.key==='aviator'){showView('game');return;} if(game.name==='JetX'){showView('jetx');return;}
  showUnavailableCrash(game.name);
});
$('#casinoWalletShortcut')?.addEventListener('click',()=>{showView('profile');loadDemoWallet();setProfileTab('deposit');});
document.querySelector('[data-menu-home]')?.addEventListener('click',()=>showView('menu'));
$('#menuSearch')?.addEventListener('input',event=>{
 const q=event.target.value.trim().toLocaleLowerCase('fr');
 document.querySelectorAll('.menu-directory .casino-directory-row,.menu-directory .competition-list>div,.menu-directory .casino-help-list button').forEach(row=>{row.hidden=!!q&&!row.textContent.toLocaleLowerCase('fr').includes(q);});
});
// Menu principal : chaque univers ouvre son propre écran.
const menuCategoryContent = {
  sports: {icon:'⚽',title:'Sports',subtitle:'Univers des paris sportifs',cards:[['Football','Compétitions et rencontres'],['Tennis','Rencontres et tournois'],['Basketball','Championnats et matchs'],['Sports supplémentaires','Autres disciplines']]},
  virtual: {icon:'Ⓥ',title:'Virtuel',subtitle:'Compétitions et rencontres virtuelles',cards:[['Football virtuel','Rencontres et résultats'],['Courses virtuelles','Compétitions et résultats'],['Calendrier','Prochains événements']]},
  hippique: {icon:'♞',title:'Hippique',subtitle:'Univers des courses hippiques',cards:[['Courses du jour','Programme des courses'],['Réunions','Calendrier hippique'],['Résultats','Résultats disponibles']]},
  loterie: {icon:'◎',title:'Loterie',subtitle:'Rubrique des tirages',cards:[['Tirages','Informations sur les tirages'],['Résultats','Consulter les résultats'],['Règles','Règles de participation']]},
  betcode: {icon:'▤',title:'Betcode / Ticket',subtitle:'Gestion des codes et tickets',cards:[['Saisir un code','Accès au formulaire de code'],['Mes tickets','Suivi des tickets'],['Aide','Comprendre les tickets']]}
};
document.querySelectorAll('.menu-sport-tabs button').forEach(button=>button.addEventListener('click',()=>{
  document.querySelectorAll('.menu-sport-tabs button').forEach(item=>item.classList.toggle('active',item===button));
  const label=button.textContent.trim().replace(/^[^\p{L}]+/u,'').trim();
  if(label && label!=='À la une'){
    const content=$('#categoryDetailContent');
    content.innerHTML=`<div class="category-detail-hero"><span>⚽</span><p class="eyebrow">SPORTS</p><h1>${label}</h1><p>Rencontres, compétitions et événements de ${label.toLowerCase()}.</p></div><div class="category-provider-note">Les événements et résultats seront affichés après activation du fournisseur sportif officiel.</div>`;
    showView('category');
  }
}));
document.querySelectorAll('[data-menu-category]').forEach(button => button.addEventListener('click', () => {
  const oldBack=document.querySelector('.category-detail-page > [data-back-menu]'); if(oldBack) oldBack.hidden=false;
  const key=button.dataset.menuCategory;
  if (key==='casino') { showView('games'); return; }
  const data=menuCategoryContent[key]; if (!data) return;
  const content=$('#categoryDetailContent');
  content.innerHTML=`<div class="category-detail-hero"><span>${data.icon}</span><p class="eyebrow">RUBRIQUE</p><h1>${data.title}</h1><p>${data.subtitle}</p></div><div class="category-detail-list">${data.cards.map((card,i)=>`<article class="category-detail-card"><span>${data.icon}</span><div><b>${card[0]}</b><small>${card[1]}</small></div><strong>→</strong></article>`).join('')}</div><div class="category-provider-note">Cette rubrique est accessible. Les événements, résultats et services en direct seront affichés après connexion des fournisseurs officiels correspondants.</div>`;
  showView('category');
}));
document.querySelectorAll('[data-back-menu]').forEach(button=>button.addEventListener('click',()=>showView('menu')));
const casinoInfoCopy={
 countries:['Tous les pays','La liste des pays et des compétitions sera alimentée par le fournisseur sportif.'],
 funbets:['Funbets','Retrouvez ici les sélections et contenus Funbets lorsqu’ils seront disponibles.'],
 faq:['FAQ','Les réponses aux questions fréquentes seront publiées dans cette rubrique.'],
 responsible:['Jeu responsable','Jouez de manière responsable. Fixez des limites et ne misez jamais de l’argent nécessaire à vos dépenses essentielles.'],
 sportsrules:['Règles paris sportifs','Les règles détaillées seront publiées avant l’activation des paris sportifs.'],
 horserules:['Règles hippiques','Les règles détaillées seront publiées avant l’activation des jeux hippiques.'],
 lotteryrules:['Règles loterie','Les règles détaillées seront publiées avant l’activation des tirages.'],
 virtualrules:['Règles virtuel','Les règles détaillées seront publiées avant l’activation des événements virtuels.'],
 promotions:['Promotions','Aucune promotion monétaire n’est activée actuellement. Consultez les annonces officielles.'],
 download:['Application Android','L’application Android sera proposée ici dès que le paquet officiel sera prêt.']
};
document.querySelectorAll('[data-casino-info]').forEach(button=>button.addEventListener('click',()=>{
 const item=casinoInfoCopy[button.dataset.casinoInfo];const panel=$('#casinoInfoPanel');if(!item||!panel)return;
 panel.innerHTML=`<button type="button" class="category-back" id="closeCasinoInfo">← Retour</button><h3>${item[0]}</h3><p>${item[1]}</p>`;panel.hidden=false;
 $('#closeCasinoInfo').addEventListener('click',()=>{panel.hidden=true;});
 panel.scrollIntoView({behavior:'smooth',block:'nearest'});
}));

// Navigation principale et accès rapides.
document.querySelectorAll('[data-bottom]').forEach(button => button.addEventListener('click', () => {
  const target = button.dataset.bottom;
  if (target === 'game') { showView('game'); return; }
  showView(target);
  if (target === 'profile') { loadDemoWallet(); }
}));
$('#walletShortcut').addEventListener('click', () => { showView('profile'); loadDemoWallet(); setProfileTab('deposit'); });

$('#profileLogout').addEventListener('click', logout);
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
  if(!window.confirm(`Confirmer : ${action} ?`)) return;
  try {
    const {error}=await sb.rpc('klsbet_admin_update_user',{p_user_id:user.user_id,p_role:role,p_suspended:suspended});
    if(error) throw error;
    showNotice('Compte mis à jour.','success');
    await loadAdminOverview();
  } catch(error) { showNotice(`Modification impossible : ${error.message}`,'error'); }
}
async function loadAdminCashRequests(){
  const box=$('#adminCashRequests');if(!box||!canOpenAdmin())return;
  box.replaceChildren(adminNode('p','empty','Chargement des demandes…'));
  const {data,error}=await sb.rpc('klsbet_admin_cash_requests');
  if(error){box.replaceChildren(adminNode('p','empty',`Demandes indisponibles : ${error.message}`));return;}
  if(!Array.isArray(data)||!data.length){box.replaceChildren(adminNode('p','empty','Aucune demande en attente.'));return;}
  box.replaceChildren();
  data.forEach(tx=>{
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
async function reviewCashRequest(tx,decision){
  if(!canOpenAdmin())return;
  const note=window.prompt(decision==='approved'?'Note de validation (facultatif). Vérifiez le paiement ou confirmez que le transfert est envoyé.':'Motif du refus (facultatif).', '') ;
  if(note===null)return;
  const confirmText=tx.kind==='deposit'&&decision==='approved'?'Confirmer le paiement reçu et créditer le portefeuille ?':tx.kind==='withdrawal'&&decision==='approved'?'Confirmer que le transfert de retrait a bien été effectué ?':decision==='rejected'?'Refuser la demande ? Le montant d’un retrait sera recrédité automatiquement.':'Confirmer ?';
  if(!window.confirm(confirmText))return;
  const {error}=await sb.rpc('klsbet_admin_review_cash_request',{p_transaction_id:tx.id,p_decision:decision,p_note:note||null});
  if(error){showNotice(`Action impossible : ${error.message}`,'error');return;}
  showNotice('Demande traitée.','success');await loadAdminOverview();
}

async function loadAdminOverview(searchValue) {
  if(!canOpenAdmin()) return showNotice('Accès réservé aux administrateurs.','error');
  const feedback=$('#adminFeedback'), stats=$('#adminStats'), users=$('#adminUsers'), audit=$('#adminAudit');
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
  } catch(error) {
    feedback.textContent=`Administration indisponible : ${error.message}. Exécutez la migration SQL Admin Console et vérifiez le rôle admin.`;
    users.replaceChildren(adminNode('p','empty','Les comptes ne peuvent pas être chargés.'));
    audit.replaceChildren(adminNode('p','empty','Le journal ne peut pas être chargé.'));
  }
}
$('#adminRefresh').addEventListener('click',()=>loadAdminOverview());
$('#adminCashRefresh')?.addEventListener('click',()=>loadAdminCashRequests());
$('#adminSearchForm').addEventListener('submit',event=>{event.preventDefault();loadAdminOverview($('#adminSearch').value);});

// Publicité défilante et accès aux catégories/jeux.
document.querySelectorAll('[data-category-open]').forEach(button=>button.addEventListener('click',()=>{
  const panel=$('#gamesCategoryPanel'); const key=button.dataset.categoryOpen;
  const labels={live:['Casino en direct','Les tables et jeux en direct seront affichés ici après activation du fournisseur.'],slots:['Machines à sous','Le catalogue des machines à sous sera disponible après activation des fournisseurs.'],sports:['Sports','La rubrique sports est prévue pour présenter les disciplines, compétitions et actualités.'],tournaments:['Tournois','Les tournois apparaîtront ici lorsqu’ils seront programmés.'],favorites:['Favoris','Ajoutez vos jeux favoris pour les retrouver rapidement.'],coming:['Nouveautés','Retrouvez ici les prochaines nouveautés.']};
  const [title,description]=labels[key]||labels.coming; panel.innerHTML=`<h2>${title}</h2><p>${description}</p>`; panel.hidden=false; panel.scrollIntoView({behavior:'smooth',block:'nearest'});
}));
document.querySelectorAll('[data-open-games]').forEach(button => button.addEventListener('click', () => showView('games')));
document.querySelectorAll('[data-open-aviator]').forEach(button => button.addEventListener('click', () => showView('game')));
document.querySelectorAll('[data-menu-open-jetx]').forEach(button => button.addEventListener('click', () => showView('jetx')));

// Téléchargement APK : entrée accessible uniquement depuis la page Menu.
document.querySelectorAll('[data-open-apk]').forEach(button => button.addEventListener('click', () => showView('apk-download')));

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
document.querySelectorAll('[data-game]').forEach(button => button.addEventListener('click', () => showUnavailableCrash(button.dataset.game)));
document.querySelectorAll('[data-category="favorites"]').forEach(button => button.addEventListener('click', () => showNotice('Vos jeux favoris apparaîtront ici lorsque vous les aurez ajoutés.')));
document.querySelectorAll('[data-category="tournaments"]').forEach(button => button.addEventListener('click', () => showNotice('Aucun tournoi actif pour le moment.')));

// Dépôts et retraits : les écritures de solde sont effectuées exclusivement par les fonctions SQL sécurisées.
const cashFormat = value => `${Number(value || 0).toLocaleString('fr-FR')} Ar`;
const cashMethodLabel = method => method === 'mvola' ? 'MVola' : 'Orange Money';
const cashStatusLabel = status => status === 'approved' ? 'Validée' : status === 'rejected' ? 'Refusée' : 'En cours de traitement';
function setProfileTab(tab) {
  if (tab === 'bets') {
    document.querySelectorAll('[data-profile-tab]').forEach(button => button.classList.toggle('active', button.dataset.profileTab === tab));
    const panel = $('#profilePanel');
    document.querySelectorAll('.profile-card').forEach(card => { if (card !== panel) card.hidden = true; });
    if (panel) panel.hidden = false;
    loadDemoBets();
    return;
  }
  document.querySelectorAll('[data-profile-tab]').forEach(button => button.classList.toggle('active', button.dataset.profileTab === tab));
  const panel = $('#profilePanel');
  const templates = {
    bets: '<button type="button" class="profile-panel-back" data-profile-back>‹ Profil</button><div class="profile-subpage-heading"><span class="profile-subpage-icon">♜</span><div><h2>Historiques</h2><p>Historique réel de vos activités de jeu</p></div></div><div class="empty-state">Aucun historique enregistré.</div>',
    transactions: '<button type="button" class="profile-panel-back" data-profile-back>‹ Profil</button><div class="profile-subpage-heading"><span class="profile-subpage-icon">⇄</span><div><h2>Mes transactions</h2><p>Historique de votre portefeuille MadBet</p></div></div><div id="cashTransactionHistory" class="cash-transaction-list"><p class="muted">Chargement…</p></div>',
    account: `<button type="button" class="profile-panel-back" data-profile-back>‹ Profil</button><div class="profile-subpage-heading"><span class="profile-subpage-icon">♙</span><div><h2>Informations du compte</h2><p>Vos informations personnelles</p></div></div><div class="profile-detail"><span>Nom complet</span><strong>${escapeHtml(currentUser?.fullName || 'Joueur')}</strong></div><div class="profile-detail"><span>Adresse e-mail</span><strong>${escapeHtml(currentUser?.email || '—')}</strong></div><div class="profile-detail"><span>Identifiant du compte</span><strong id="profileNumericId">${numericAccountId(currentUser?.id)}</strong></div><div class="profile-detail"><span>Solde disponible</span><strong>${cashFormat(cashBalance)}</strong></div><div class="profile-detail"><span>Statut</span><strong class="status-active">Compte connecté</strong></div>`,
    deposit: `<button type="button" class="profile-panel-back" data-profile-back>‹ Profil</button><div class="profile-subpage-heading"><span class="profile-subpage-icon">＋</span><div><h2>Dépôt</h2><p>De 1 000 à 100 000 Ar · sans limite quotidienne</p></div></div>
      <form id="cashDepositForm" class="cash-form"><label>Moyen de dépôt<select id="depositMethod"><option value="mvola">MVola</option><option value="orange">Orange Money</option></select></label><label>Numéro ayant effectué le dépôt</label><div class="cash-phone-field"><select id="depositPhonePrefix" aria-label="Préfixe du numéro"><option value="034">034</option><option value="036">036</option><option value="038">038</option><option value="032" hidden>032</option><option value="037" hidden>037</option></select><input id="depositPhoneDigits" type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="7" pattern="[0-9]{7}" placeholder="7 chiffres" aria-label="Les sept chiffres restants" required></div><small class="cash-field-help">Choisissez le préfixe correspondant à MVola ou Orange Money, puis saisissez les 7 chiffres restants.</small><label>Montant (Ar)<input id="depositAmount" type="number" min="1000" max="100000" step="1" inputmode="numeric" placeholder="Ex. 10 000" required></label><p class="cash-hint" id="depositHint">Code USSD : <b id="depositCodePreview">#111*1*2*0383955105*1000*1*21#</b></p><button class="primary-btn full" type="submit">Continuer vers le paiement</button></form><div id="depositInstructions"></div><p class="cash-warning">Après le paiement, revenez ici et appuyez sur « Valider le dépôt » pour préparer le SMS de confirmation. Votre dépôt sera crédité uniquement après vérification par l'administrateur. Ne communiquez jamais votre code secret ou OTP.</p>`, 
    withdraw: `<button type="button" class="profile-panel-back" data-profile-back>‹ Profil</button><div class="profile-subpage-heading"><span class="profile-subpage-icon">↗</span><div><h2>Retrait</h2><p>De 10 000 à 500 000 Ar · maximum 2 demandes sur 24 h</p></div></div><div class="cash-balance-line">Solde disponible <strong>${cashFormat(cashBalance)}</strong></div>
      <form id="cashWithdrawForm" class="cash-form"><label>Moyen de retrait<select id="withdrawMethod"><option value="mvola">MVola</option><option value="orange">Orange Money</option></select></label><label>Nom du titulaire du compte mobile<input id="withdrawName" type="text" maxlength="90" autocomplete="name" placeholder="Nom et prénom" required></label><label>Numéro MVola / Orange Money<input id="withdrawPhone" type="tel" maxlength="20" inputmode="tel" placeholder="Ex. 0381234567" required></label><label>Montant à retirer (Ar)<input id="withdrawAmount" type="number" min="10000" max="500000" step="1" inputmode="numeric" placeholder="Ex. 10 000" required></label><button class="primary-btn full" type="submit">Créer la demande et préparer le SMS</button></form><div id="withdrawInstructions"></div><p class="cash-warning">Le montant est réservé dès la création de la demande. Il sera définitivement débité après validation et paiement par l'administrateur. En cas de refus, le montant réservé est recrédité automatiquement.</p>`,
    promotions: '<button type="button" class="profile-panel-back" data-profile-back>‹ Profil</button><div class="profile-subpage-heading"><span class="profile-subpage-icon">🎁</span><div><h2>Cadeaux et promotions</h2><p>Offres et actualités MadBet</p></div></div><div class="payment-pending">Aucun cadeau ou bonus actif pour le moment.</div>',
    preferences: `<button type="button" class="profile-panel-back" data-profile-back>‹ Profil</button><div class="profile-subpage-heading"><span class="profile-subpage-icon">⚙</span><div><h2>Préférences du compte</h2><p>Personnalisez l’affichage de votre espace personnel.</p></div></div><div class="profile-preference-row"><div><strong>Masquer mon solde</strong><small>Cache le montant de votre portefeuille sur cet appareil.</small></div><label class="profile-switch"><input id="profilePrivacyToggle" type="checkbox"><span></span></label></div><div class="profile-preference-note">Ce réglage est enregistré sur cet appareil uniquement. Il ne modifie pas votre solde ni vos opérations.</div>`
  };
  panel.innerHTML = templates[tab] || templates.bets;
  panel.querySelector('[data-profile-back]')?.addEventListener('click',()=>{panel.hidden=true;document.querySelectorAll('.profile-card').forEach(card=>{if(card!==panel)card.hidden=false;});});
  document.querySelectorAll('.profile-card').forEach(card=>{if(card!==panel)card.hidden=true;});
  panel.hidden=false;
  if (tab === 'preferences') { const privacy=$('#profilePrivacyToggle'); const saved=localStorage.getItem('klsbet-profile-hide-balance')==='true'; privacy.checked=saved; document.body.classList.toggle('profile-balance-hidden',saved); $('#toggleProfileBalance').setAttribute('aria-pressed',String(saved)); $('#toggleProfileBalance').textContent=saved?'◉ Afficher le solde':'◉ Masquer le solde'; $('#profileBalance').textContent=saved?'•••••• MGA':cashFormat(cashBalance); privacy.addEventListener('change',()=>{localStorage.setItem('klsbet-profile-hide-balance',String(privacy.checked));document.body.classList.toggle('profile-balance-hidden',privacy.checked);$('#toggleProfileBalance').setAttribute('aria-pressed',String(privacy.checked));$('#toggleProfileBalance').textContent=privacy.checked?'◉ Afficher le solde':'◉ Masquer le solde';$('#profileBalance').textContent=privacy.checked?'•••••• MGA':cashFormat(cashBalance);}); }
  if (tab === 'transactions') loadCashTransactionHistory();
  if (tab === 'deposit') bindDepositForm();
  if (tab === 'withdraw') bindWithdrawForm();
}
async function loadCashTransactionHistory() {
  const box=$('#cashTransactionHistory'); if(!box || !sb || !currentUser) return;
  const {data,error}=await sb.from('cash_transactions').select('reference,kind,method,amount,status,created_at,admin_note').eq('user_id',currentUser.id).order('created_at',{ascending:false}).limit(50);
  if(error){box.textContent=`Historique indisponible : ${error.message}`;return;}
  if(!data?.length){box.innerHTML='<div class="empty-state">Aucune transaction pour le moment.</div>';return;}
  box.innerHTML=data.map(tx=>`<article class="cash-transaction"><div><strong>${tx.kind==='deposit'?'Dépôt':'Retrait'} · ${cashMethodLabel(tx.method)}</strong><small>${new Date(tx.created_at).toLocaleString('fr-FR')} · ${escapeHtml(tx.reference)}</small>${tx.admin_note?`<small>Note : ${escapeHtml(tx.admin_note)}</small>`:''}</div><div class="cash-transaction-side"><b>${cashFormat(tx.amount)}</b><span class="cash-status status-${tx.status}">${cashStatusLabel(tx.status)}</span></div></article>`).join('');
}
function bindDepositForm() {
  const form=$('#cashDepositForm'); if(!form)return;
  const methodSelect=$('#depositMethod'), prefixSelect=$('#depositPhonePrefix'), digitsInput=$('#depositPhoneDigits');
  const syncPrefixes=()=>{
    const prefixes=methodSelect.value==='mvola'?['034','036','038']:['032','037'];
    [...prefixSelect.options].forEach(option=>{option.hidden=!prefixes.includes(option.value);option.disabled=!prefixes.includes(option.value);});
    if(!prefixes.includes(prefixSelect.value))prefixSelect.value=prefixes[0];
    const amount=Number($('#depositAmount').value)||1000;
    $('#depositCodePreview').textContent=methodSelect.value==='mvola'?`#111*1*2*0383955105*${amount}*1*21#`:'#144#1#';
    $('#depositHint').firstChild.textContent=methodSelect.value==='mvola'?'Code USSD MVola : ':'Code USSD Orange Money : ';
  };
  methodSelect.addEventListener('change',syncPrefixes);$('#depositAmount').addEventListener('input',syncPrefixes);
  digitsInput.addEventListener('input',()=>{digitsInput.value=digitsInput.value.replace(/\D/g,'').slice(0,7);});syncPrefixes();
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const method=methodSelect.value, amount=Number($('#depositAmount').value), phone=prefixSelect.value+digitsInput.value, target=$('#depositInstructions');
    if(digitsInput.value.length!==7){showNotice('Entrez exactement les 7 chiffres après le préfixe.','error');digitsInput.focus();return;}
    if(!Number.isSafeInteger(amount)||amount<1000||amount>100000){showNotice('Le dépôt doit être compris entre 1 000 et 100 000 Ar.','error');return;}
    const button=form.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Préparation…';
    try{
      const {data,error}=await sb.rpc('klsbet_create_cash_request',{p_kind:'deposit',p_method:method,p_amount:amount,p_account_name:null,p_phone:phone});
      if(error)throw error;
      const ref=data.reference, created=new Date(data.created_at), date=created.toLocaleDateString('fr-FR'), time=created.toLocaleTimeString('fr-FR',{hour12:false});
      const ussd=method==='mvola'?`#111*1*2*0383955105*${amount}*1*21#`:'#144#1#';
      const smsRecipient=method==='mvola'?'+261383955105':'+261379594257';
      const smsBody=`MadBet – CONFIRMATION DÉPÔT\nRéférence : ${ref}\nOpérateur : ${cashMethodLabel(method)}\nNuméro ayant effectué le dépôt : ${phone}\nMontant : ${amount.toLocaleString('fr-FR')} Ar\nDate : ${date}\nHeure : ${time}\nMerci de vérifier mon paiement.`;
      const content=method==='mvola'
        ? `<div class="cash-instructions"><h3>1. Effectuez votre paiement MVola</h3><p>Référence : <b>${escapeHtml(ref)}</b> · Montant : <b>${cashFormat(amount)}</b></p><p>Numéro utilisé : <b>${escapeHtml(phone)}</b></p><p>Composez ce code USSD :</p><code id="depositUssdCode">${escapeHtml(ussd)}</code><button type="button" class="outline-btn full" id="copyDepositCode">Copier le code USSD</button><button type="button" class="primary-btn full" id="openDepositCode">Ouvrir le code USSD</button><p>Terminez et confirmez le paiement dans le menu officiel MVola. Revenez ensuite dans MadBet.</p><button type="button" class="primary-btn full" id="validateDeposit">Valider le dépôt et préparer le SMS</button></div>`
        : `<div class="cash-instructions"><h3>1. Effectuez votre paiement Orange Money</h3><p>Référence : <b>${escapeHtml(ref)}</b> · Montant : <b>${cashFormat(amount)}</b></p><p>Numéro utilisé : <b>${escapeHtml(phone)}</b></p><p>Envoyez le montant au numéro Orange Money MadBet :</p><code>0379594257</code><button type="button" class="outline-btn full" id="copyOrangeNumber">Copier le numéro bénéficiaire</button><p>Ouvrez le menu Orange Money :</p><code id="depositUssdCode">#144#1#</code><button type="button" class="outline-btn full" id="copyDepositCode">Copier le code USSD</button><button type="button" class="primary-btn full" id="openDepositCode">Ouvrir le code USSD</button><p>Terminez et confirmez le paiement dans le menu officiel Orange Money. Revenez ensuite dans MadBet.</p><button type="button" class="primary-btn full" id="validateDeposit">Valider le dépôt et préparer le SMS</button></div>`;
      target.innerHTML=content;
      $('#copyDepositCode')?.addEventListener('click',()=>copyCashText(ussd));
      $('#copyOrangeNumber')?.addEventListener('click',()=>copyCashText('0379594257'));
      $('#openDepositCode')?.addEventListener('click',()=>{window.location.href=`tel:${encodeURIComponent(ussd)}`;});
      $('#validateDeposit')?.addEventListener('click',()=>{
        target.insertAdjacentHTML('beforeend',`<div class="payment-pending deposit-processing"><h3>✓ En cours de traitement</h3><p>Votre demande <b>${escapeHtml(ref)}</b> est enregistrée. Envoyez le SMS de confirmation au service client MadBet, puis attendez la validation de l'administrateur.</p><p>Le SMS contient la référence, le numéro utilisé, le montant, la date et l'heure.</p><button type="button" class="outline-btn full" id="copyDepositSms">Copier le SMS</button><button type="button" class="primary-btn full" id="sendDepositSms">Envoyer le SMS de confirmation</button></div>`);
        $('#copyDepositSms')?.addEventListener('click',()=>copyCashText(smsBody));
        $('#sendDepositSms')?.addEventListener('click',()=>{window.location.href=`sms:${smsRecipient}?body=${encodeURIComponent(smsBody)}`;});
        $('#validateDeposit').disabled=true;$('#validateDeposit').textContent='Dépôt en cours de traitement';
        showNotice('Dépôt en cours de traitement. Envoyez le SMS puis attendez la validation.','success');
      });
      showNotice('Référence créée. Effectuez le paiement, puis revenez valider le dépôt.','success');
      await loadCashWalletOnly();
    }catch(error){showNotice(error.message||'Impossible de créer la demande.','error');}
    finally{button.disabled=false;button.textContent='Continuer vers le paiement';}
  });
}
async function bindWithdrawForm() {
  const form=$('#cashWithdrawForm'); if(!form)return;
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const method=$('#withdrawMethod').value, name=$('#withdrawName').value.trim(), phone=$('#withdrawPhone').value.trim(), amount=Number($('#withdrawAmount').value), target=$('#withdrawInstructions');
    if(!Number.isSafeInteger(amount)||amount<10000||amount>500000){showNotice('Le retrait doit être compris entre 10 000 et 500 000 Ar.','error');return;}
    const button=form.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Création…';
    try{
      const {data,error}=await sb.rpc('klsbet_create_cash_request',{p_kind:'withdrawal',p_method:method,p_amount:amount,p_account_name:name,p_phone:phone});
      if(error)throw error;
      const created=new Date(data.created_at), date=created.toLocaleDateString('fr-FR'), time=created.toLocaleTimeString('fr-FR',{hour12:false});
      const recipient=method==='mvola'?'+261383955105':'+261379594257';
      const body=`MadBet – FANGATAHANA RETRAIT\n\nMiarahaba tompoko,\n\nIzaho dia mangataka retrait amin'ny kaontiko MadBet.\n\nIreto avy ny mombamomba ny fangatahako:\n\n- Anaran'ny tompon'ny kaonty ${cashMethodLabel(method)} : ${name}\n- Numéro ${method==='mvola'?'Yas / MVola':'Orange Money'} : ${phone}\n- Vola angatahina alaina : ${amount.toLocaleString('fr-FR')} Ar\n- Référence : ${data.reference}\n- Daty nanaovana fangatahana : ${date}\n- Ora nanaovana fangatahana : ${time}\n\nEfa voarakitra ao amin'ny rafitra MadBet ny fangatahako ary miandry validation.\n\nMankasitraka tompoko.\n\nMpangataka retrait – MadBet`;
      target.innerHTML=`<div class="cash-instructions"><h3>Demande enregistrée · En attente</h3><p>Référence : <b>${escapeHtml(data.reference)}</b></p><p>Montant réservé : <b>${cashFormat(amount)}</b></p><p>Le SMS est préparé pour le service ${cashMethodLabel(method)} (${recipient}). Vérifiez le destinataire et envoyez le message depuis votre application SMS. Après envoi, la validation prend généralement 1 à 4 minutes. Si la demande reste sans validation après 8 minutes, elle expire et le montant est recrédité automatiquement.</p><textarea id="withdrawSmsBody" readonly rows="12">${escapeHtml(body)}</textarea><button type="button" class="outline-btn full" id="copyWithdrawSms">Copier le message</button><button type="button" class="primary-btn full" id="sendWithdrawSms">Ouvrir les SMS</button></div>`;
      $('#copyWithdrawSms')?.addEventListener('click',()=>copyCashText(body));
      $('#sendWithdrawSms')?.addEventListener('click',()=>{window.location.href=`sms:${recipient}?body=${encodeURIComponent(body)}`;});
      form.reset(); await loadCashWalletOnly();
      showNotice('Demande enregistrée. Envoyez le SMS préparé puis attendez la validation.','success');
    }catch(error){showNotice(error.message||'Impossible de créer la demande de retrait.','error');}
    finally{button.disabled=false;button.textContent='Créer la demande et préparer le SMS';}
  });
}
async function copyCashText(value){
  try{await navigator.clipboard.writeText(value);showNotice('Copié dans le presse-papiers.','success');}
  catch{showNotice('Copie impossible sur cet appareil. Sélectionnez le texte et copiez-le manuellement.','error');}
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
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char])); }


// Sons synthétiques locaux : aucune ressource externe. AviALL MG et JetX ont des signatures distinctes.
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
    stop();
    const token=generation;
    if(!unlocked||!ctx||ctx.state!=='running'){
      unlock().then(ok=>{if(ok&&token===generation)play(game,phase);});
      return;
    }
    if(phase==='WAITING'){
      if(game==='aviator'){
        // Aircraft engine starting and accelerating before take-off.
        tone(48,1.65,'sawtooth',0.055,105);
        delayedTone(token,520,105,0.72,'triangle',0.038,185);
        delayedTone(token,1280,185,0.52,'sawtooth',0.026,245);
      }else{
        // JetX's own five-second ignition/countdown signature.
        tone(185,0.22,'square',0.026,320);
        delayedTone(token,850,320,0.2,'square',0.028,465);
        delayedTone(token,1750,465,0.24,'triangle',0.03,680);
        delayedTone(token,3100,680,0.34,'sawtooth',0.028,920);
      }
    }else if(phase==='FLYING'){
      engineLoop(game);
    }else if(phase==='CRASHED'){
      if(game==='aviator'){
        tone(420,0.95,'sawtooth',0.045,62);
        delayedTone(token,180,155,0.55,'sine',0.032,48);
      }else{
        tone(1080,0.22,'square',0.03,510);
        delayedTone(token,180,510,0.58,'triangle',0.035,78);
      }
    }
  }
  // Unlock at the first real user interaction as well as when either game opens.
  document.addEventListener('pointerdown',()=>{if(!unlocked)unlock();},{once:true,capture:true});
  document.addEventListener('touchstart',()=>{if(!unlocked)unlock();},{once:true,capture:true,passive:true});
  function setEnabled(value){enabled=Boolean(value);if(!enabled)stop();}
  return {unlock,play,stop,setEnabled};
})();

// Aviator DEMO local : provably-fair vérifiable côté navigateur, crédits démo uniquement.
// Important : la seed secrète est générée côté client. Ce mécanisme est pédagogique
// et vérifiable, mais ne constitue PAS une preuve opérateur indépendante pour de l'argent réel.
const aviatorCashGame = (() => {
  const fmt=n=>Math.round(Number(n)||0).toLocaleString('fr-FR');
  const el=id=>document.getElementById(id);
  let round=null, bets={one:null,two:null}, placingBets={one:false,two:false}, phase='WAITING', currentMultiplier=1, pollTimer=null, tickTimer=null, busy=false, lastRoundId=null, publicActivity={current:[],previous:[],top:null,history:[],participants:0}, activityTab='current', lastActivityRoundId=null, lastActivityAt=0, autoBetRound={one:null,two:null}, autoCashoutBusy={one:false,two:false};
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
    const changed=lastRoundId!==data.round_id;
    if(changed){lastRoundId=data.round_id;resetPlane();}
    round=data;bets={one:null,two:null};(data.bets||[]).forEach(b=>{bets[b.slot]=b;});
    const now=Date.now(),starts=new Date(data.starts_at).getTime();
    if(data.status==='crashed'){
      phase='CRASHED';currentMultiplier=Number(data.crash_at||1);
      if(el('liveMultiplier'))el('liveMultiplier').textContent=`${currentMultiplier.toFixed(2)}x`;
      if(el('liveStatus'))el('liveStatus').textContent='CRASH';
      setMessage('Tour terminé. Le prochain tour va commencer automatiquement.');
      if(el('liveCommit'))el('liveCommit').textContent=`Tour #${data.round_no} · Résultat serveur : ${currentMultiplier.toFixed(2)}x · Horodatage : ${data.crashed_at||'—'}.`;
    }else if(now<starts){
      phase='WAITING';currentMultiplier=1;
      if(el('liveMultiplier'))el('liveMultiplier').textContent='1.00x';
      if(el('liveStatus'))el('liveStatus').textContent='MISES OUVERTES';
      setMessage(`Décollage dans ${Math.max(0,Math.ceil((starts-now)/1000))} seconde(s)…`);
      resetPlane();
    }else{
      phase='FLYING';currentMultiplier=Math.exp(((now-starts)/1000)*0.115);
      if(el('liveMultiplier'))el('liveMultiplier').textContent=`${currentMultiplier.toFixed(2)}x`;
      if(el('liveStatus'))el('liveStatus').textContent='EN VOL';
      setMessage('Le tour continue. Vous pouvez encaisser vos mises actives.');setPlane(currentMultiplier);
    }
    if(el('liveRound'))el('liveRound').textContent=`#${String(data.round_no).padStart(8,'0')}`;
    if(el('liveClock'))el('liveClock').textContent=new Date().toLocaleTimeString('fr-FR',{hour12:false});
    if(el('nextRound'))el('nextRound').textContent=`#${Number(data.round_no)+1}`;
    if(changed || previousPhase!==phase)KLSBET_AUDIO.play('aviator',phase);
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
    const realActive=Number(publicActivity.active_participants??publicActivity.participants??0);
    const realTotal=Number(publicActivity.participants||0);
    const count=el('aviatorScenePlayerCount');
    if(count){count.textContent=klsbetSimulatedPlayerCount('aviator',round?.round_id||round?.round_no,phase);count.title='Compteur de joueurs simulé';count.setAttribute('aria-label','Compteur de joueurs simulé');}
    const ownPayout=Object.values(bets||{}).filter(b=>b&&b.status==='cashed_out').reduce((sum,b)=>sum+Number(b.payout||0),0);
    if(el('roundTotalStake'))el('roundTotalStake').textContent=`${fmt(ownPayout)} MGA`;
  }
  async function refreshPublicActivity(){
    if(!sb||!currentUser?.id)return;
    loadAviatorHistory();
    if(!round?.round_id)return;
    const {data,error}=await sb.rpc('klsbet_aviator_public_history',{p_round_id:round.round_id});
    if(error){console.warn('Historique public Aviator:',error.message);return;}
    publicActivity=data||publicActivity;
    const {data:stats}=await sb.rpc('klsbet_aviator_round_stats',{p_round_id:round.round_id});
    if(stats){publicActivity.participants=Number(stats.participants||0);publicActivity.total_stake=Number(stats.total_stake||0);publicActivity.total_payout=Number(stats.total_payout||0);}
    renderActivity();
  }
  let aviatorHistoryRows=[];
  let aviatorHistorySignature='';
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
  async function loadAviatorHistory(){
    const list=el('aviatorHistoryStrip');if(!list||!sb)return;
    if(!list.dataset.rendered)list.innerHTML='<p class="aviator-history-empty">Chargement des tours clôturés…</p>';
    try{
      const {data,error}=await sb.rpc('klsbet_aviator_list_proofs',{p_limit:30});if(error)throw error;
      const rows=Array.isArray(data)?data:[];
      const signature=rows.map(x=>`${x.round_id}:${x.crash_at}:${x.round_no}`).join('|');
      if(signature!==aviatorHistorySignature){aviatorHistorySignature=signature;aviatorHistoryRows=rows;renderAviatorHistory();}
      else if(!list.dataset.rendered){renderAviatorHistory();}
    }catch(error){if(!list.dataset.rendered)list.innerHTML=`<p class="aviator-history-empty">Historique indisponible : ${escapeHtml(error.message||'erreur de chargement')}</p>`;}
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
  document.querySelectorAll('[data-aviator-list]').forEach(button=>button.addEventListener('click',()=>{
    activityTab=button.dataset.aviatorList;
    document.querySelectorAll('[data-aviator-list]').forEach(b=>b.classList.toggle('active',b===button));
    renderActivity();
  }));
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
      const {data,error}=await sb.rpc('klsbet_aviator_get_proof',{p_round_id:targetRoundId});if(error)throw error;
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
      const {data,error}=await sb.rpc('klsbet_aviator_list_proofs',{p_limit:50});
      if(error)throw error;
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
    try{const {data,error}=await sb.rpc('klsbet_aviator_state');if(error)throw error;applyState(data);const now=Date.now();const roundChanged=lastActivityRoundId!==data.round_id;if(roundChanged||now-lastActivityAt>3000){lastActivityRoundId=data.round_id;lastActivityAt=now;await refreshPublicActivity();if(roundChanged){cachedProof=null; if(el('proofRevealPanel'))el('proofRevealPanel').hidden=true; if(el('verifyAviatorProof'))el('verifyAviatorProof').disabled=true;} if(roundChanged || (data.status==='crashed' && !cachedProof?.revealed)){await loadAviatorProof();}}await refreshCashBalance();}
    catch(e){if(el('liveStatus'))el('liveStatus').textContent='CONNEXION';setMessage(e.message||'Connexion au serveur impossible.');}
    finally{busy=false;}
  }
  window.addEventListener('online',()=>{refreshState();loadAviatorHistory();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&document.querySelector('[data-view=\"game\"]:not([hidden])')){refreshState();loadAviatorHistory();}});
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
      const {data,error}=await sb.rpc('klsbet_aviator_place_bet',{p_slot:key,p_stake:stake});
      if(error)throw error;
      cashBalance=Number(data.balance);
      showNotice(data.queued?`Mise ${key==='one'?'1':'2'} enregistrée pour le prochain tour : ${fmt(stake)} MGA.`:`Mise ${key==='one'?'1':'2'} de ${fmt(stake)} MGA enregistrée.`,'success');
      await refreshState();
    }catch(e){showNotice(e.message||'Impossible d’enregistrer la mise.','error');await refreshCashBalance();}
    finally{placingBets[key]=false;updateCards();}
  }
  async function cashout(key){
    const bet=bets[key];if(phase!=='FLYING'||!bet||bet.status!=='active')return;
    try{
      const {data,error}=await sb.rpc('klsbet_aviator_cashout',{p_bet_id:bet.id});if(error)throw error;
      cashBalance=Number(data.balance);bet.status='cashed_out';bet.payout=Number(data.payout||0);bet.cashout_multiplier=Number(data.multiplier||0);
      updateWallet();updateCards();showNotice(`Cashout réussi : ${fmt(data.payout)} MGA à ${Number(data.multiplier).toFixed(2)}x.`,'success');
      // Rafraîchissement immédiat : le cashout enregistré par Supabase apparaît aussitôt dans Toutes les mises.
      await refreshPublicActivity();
      await refreshState();
      await refreshPublicActivity();
    }catch(e){showNotice(e.message||'Cashout refusé.','error');await refreshState();}
  }
  document.querySelectorAll('[data-demo-bet]').forEach(btn=>btn.addEventListener('click',()=>placeBet(btn.dataset.demoBet)));
  document.querySelectorAll('[data-demo-cashout]').forEach(btn=>btn.addEventListener('click',()=>cashout(btn.dataset.demoCashout)));
  ['demoStakeOne','demoStakeTwo'].forEach(id=>el(id)?.addEventListener('input',updateCards));
  function start(){if(pollTimer)return;KLSBET_AUDIO.unlock();updateWallet();loadAviatorHistory();refreshState();pollTimer=setInterval(refreshState,700);tickTimer=setInterval(()=>{if(phase==='FLYING'&&round){const elapsed=(Date.now()-new Date(round.starts_at).getTime())/1000;currentMultiplier=Math.exp(Math.max(0,elapsed)*0.115);if(el('liveMultiplier'))el('liveMultiplier').textContent=`${currentMultiplier.toFixed(2)}x`;setPlane(currentMultiplier);updateCards();
      ['one','two'].forEach(key=>{
        const target=Number(document.querySelector(`[data-auto-cashout="${key}"]`)?.value||0);
        const bet=bets[key];
        if(document.querySelector(`[data-auto-cashout-enabled="${key}"]`)?.checked&&target>=1.01&&bet?.status==='active'&&currentMultiplier>=target&&!autoCashoutBusy[key]){
          autoCashoutBusy[key]=true;cashout(key).finally(()=>{autoCashoutBusy[key]=false;});
        }
      });}},50);}
  return {start,stop(){clearInterval(pollTimer);clearInterval(tickTimer);pollTimer=tickTimer=null;}};
})();
function startLive() { aviatorCashGame.start(); }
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
      const authenticated=await refreshAccount();
      if (authenticated!==false) {
        const savedView=localStorage.getItem('klsbet_last_view');
        showView(['home','games','game','profile','menu','admin'].includes(savedView)?savedView:'menu');
        if (savedView==='admin' && canOpenAdmin()) loadAdminOverview();
      } else showView('auth');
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
  let matches=[], competitions=[], selected=new Map(), filter='all', refreshTimer=null, clockTimer=null, eventSyncTimer=null, couponStage='selection', walletBalance=null, realtimeChannel=null, refreshDebounce=null, pages={upcoming:1,live:1}, eventPages={};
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
    if(!sb) throw new Error('Connexion Supabase indisponible.');
    const {data,error}=await sb.rpc('klsbet_virtual_v1_get_matches',{p_status:status,p_limit:200});
    if(error) throw error;
    return (data||[]).map(normalize);
  }
  function renderFilters(){
    const el=$v('vfCompetitions');if(!el)return;
    const ids=[...new Map(matches.map(m=>[m.competition.id,m.competition])).entries()].map(x=>x[1]);
    el.innerHTML=`<button type="button" data-vf-filter="all" class="${filter==='all'?'active':''}">Tous</button>`+
      ids.map(c=>`<button type="button" data-vf-filter="${esc(c.id)}" class="${filter===c.id?'active':''}">${esc(c.name)}</button>`).join('');
  }
  function eventMarkup(m){
    const events=m.events.filter(e=>e.type==='goal'||e.type==='yellow_card'||e.type==='red_card');
    if(!events.length)return '<div class="vf-no-events">Aucun événement enregistré.</div>';
    return `<div class="vf-events">${events.map(e=>`<div class="vf-event"><b>${Number(e.minute)||0}'</b><span>${e.type==='goal'?'⚽':e.type==='yellow_card'?'🟨':'🟥'} ${esc(e.player||e.description||'Événement')}</span><small>${e.team==='home'?esc(m.home.name):e.team==='away'?esc(m.away.name):''}</small></div>`).join('')}</div>`;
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
    const page=Math.max(1,Number(eventPages[m.id]||1)),total=Math.max(1,Math.ceil(events.length/EVENT_PAGE_SIZE)),safePage=Math.min(page,total);eventPages[m.id]=safePage;
    const slice=events.slice((safePage-1)*EVENT_PAGE_SIZE,safePage*EVENT_PAGE_SIZE);
    const rows=slice.map(e=>{const type=e.type||e.event_type,side=e.team||e.team_side;return `<div class="vf-event"><b>${Number(e.minute??e.event_minute)||0}'</b><span>${type==='goal'?'⚽':type==='yellow_card'?'🟨':'🟥'} ${esc(e.player||e.player_name||e.description||'Événement')}</span><small>${side==='home'?esc(m.home.name):side==='away'?esc(m.away.name):''}</small></div>`;}).join('');
    const nav=events.length>EVENT_PAGE_SIZE?`<nav class="vf-pagination vf-event-pagination"><button type="button" data-vf-event-page="${esc(m.id)}" data-page-dir="-1" ${safePage===1?'disabled':''}>‹ Précédent</button><span>Page ${safePage} / ${total}</span><button type="button" data-vf-event-page="${esc(m.id)}" data-page-dir="1" ${safePage===total?'disabled':''}>Suivant ›</button></nav>`:'';
    return `<div class="vf-events">${rows}</div>${nav}`;
  }
  async function syncLiveEvents(){
    if(!sb)return;
    const live=matches.filter(m=>m.status==='live');
    for(const match of live){
      try{await sb.rpc('klsbet_virtual_v10_sync_live_events',{p_match_id:match.id});}
      catch(error){console.warn('Synchronisation événements Foot Virtuel:',error.message||error);}
    }
  }
  function formatKickoff(value){if(!value)return 'Horaire à confirmer';const d=new Date(value);return Number.isNaN(d.getTime())?'Horaire à confirmer':d.toLocaleString('fr-FR',{timeZone:'Indian/Antananarivo',hour12:false,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});}
  function renderCard(m,isLive){
    const status=isLive?`<b class="vf-match-live">${statusLabel(m)}</b>`:`<b class="vf-match-upcoming">${statusLabel(m)}</b>`;
    const score=isLive?`${m.score?.home??0} – ${m.score?.away??0}`:'VS';
    const marketHtml=!isLive?(m.markets||[]).map(market=>`<section class="vf-market"><b>${esc(market.name)}</b><div>${(market.selections||[]).map(sel=>{
      const key=`${m.id}:${market.id}:${sel.id}`,active=selected.has(m.id)&&selected.get(m.id).key===key;
      return `<button type="button" class="vf-odd ${active?'selected':''}" data-vf-pick="${esc(m.id)}" data-market="${esc(market.id)}" data-selection="${esc(sel.id)}"><span>${esc(sel.label)}</span><b>${esc(sel.odds)}</b></button>`;
    }).join('')}</div></section>`).join(''):'<div class="vf-live-events"><h4>Événements du match</h4>'+eventMarkup(m)+'</div>';
    return `<article class="vf-match-card"><div class="vf-match-meta"><span>${esc(m.competition.name)}</span>${status}</div>
      <div class="vf-teams"><div><b>${esc(m.home.name)}</b><small>${esc(m.home.short)}</small></div><strong class="${isLive?'vf-live-score':''}">${score}</strong><div><b>${esc(m.away.name)}</b><small>${esc(m.away.short)}</small></div></div>
      ${isLive?`<div class="vf-live-match-clock"><span>⏱ <b data-live-minute="${esc(m.id)}" data-started-at="${esc(m.startedAt||'')}">${Number(m.minute)||0}'</b> · <span data-live-clock="${esc(m.id)}" data-started-at="${esc(m.startedAt||'')}">00:00</span></span><span class="vf-local-clock">Heure Madagascar : <b data-local-clock>--:--:--</b></span></div>${matchStats(m)}<div class="vf-live-events"><h4>Événements du match</h4>${eventMarkup(m)}</div>`:`<div class="vf-kickoff">Coup d’envoi : <b>${formatKickoff(m.scheduledAt)}</b><span class="vf-countdown" data-kickoff="${esc(m.scheduledAt||'')}"></span></div><div class="vf-market-grid">${marketHtml}</div>`}
    </article>`;
  }
  function renderMatches(){
    const upcoming=$v('vfUpcoming'),live=$v('vfLive');if(!upcoming||!live)return;
    const filtered=matches.filter(m=>filter==='all'||m.competition.id===filter);
    const u=filtered.filter(m=>m.status==='upcoming').sort((a,b)=>String(a.scheduledAt||'').localeCompare(String(b.scheduledAt||'')));
    const l=filtered.filter(m=>m.status==='live').sort((a,b)=>String(a.startedAt||a.scheduledAt||'').localeCompare(String(b.startedAt||b.scheduledAt||'')));
    const renderPage=(rows,key,isLive)=>{const total=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));pages[key]=Math.min(Math.max(1,pages[key]),total);const start=(pages[key]-1)*PAGE_SIZE;const slice=rows.slice(start,start+PAGE_SIZE);const html=slice.length?slice.map(m=>renderCard(m,isLive)).join(''):`<div class="vf-loading">${isLive?'Tsy misy match mandeha amin’izao.':'Tsy misy match ho avy amin’izao.'}</div>`;const nav=rows.length>PAGE_SIZE?`<nav class="vf-pagination" aria-label="Pagination ${key}"><button type="button" data-vf-page="${key}" data-page-dir="-1" ${pages[key]===1?'disabled':''}>‹ Précédent</button><span>Page <b>${pages[key]}</b> / ${total} · ${rows.length} matchs</span><button type="button" data-vf-page="${key}" data-page-dir="1" ${pages[key]===total?'disabled':''}>Suivant ›</button></nav>`:'';return html+nav;};
    upcoming.innerHTML=renderPage(u,'upcoming',false);live.innerHTML=renderPage(l,'live',true);tickClocks();
  }
  function tickClocks(){
    const now=Date.now();document.querySelectorAll('[data-kickoff]').forEach(node=>{const t=Date.parse(node.dataset.kickoff||'');if(!Number.isFinite(t))return;const left=t-now;if(left>0){const sec=Math.floor(left/1000),h=Math.floor(sec/3600),m=Math.floor((sec%3600)/60),s=sec%60;node.textContent=` · Débute dans ${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;}else node.textContent=' · Début imminent';});
    const local=new Date(now).toLocaleTimeString('fr-FR',{timeZone:'Indian/Antananarivo',hour12:false});document.querySelectorAll('[data-local-clock]').forEach(n=>n.textContent=local);
    document.querySelectorAll('[data-live-clock]').forEach(node=>{const start=Date.parse(node.dataset.startedAt||'');if(!Number.isFinite(start))return;const sec=Math.max(0,Math.floor((now-start)/1000));node.textContent=`${String(Math.floor(sec/60)).padStart(2,'0')}:${String(sec%60).padStart(2,'0')}`;});
    // 90 minutes virtuelles en 60 secondes réelles, progression fluide chaque seconde.
    document.querySelectorAll('[data-live-minute]').forEach(node=>{const start=Date.parse(node.dataset.startedAt||'');if(!Number.isFinite(start))return;const elapsed=Math.max(0,now-start);const minute=Math.min(90,Math.floor(elapsed/1000*0.75));node.textContent=`${minute}'`;});
  }
  function combinedOdds(){return [...selected.values()].reduce((a,x)=>a*Number(x.odds||1),1);}
  function renderCoupon(){
    const items=$v('vfCouponItems');if(!items)return;const rows=[...selected.values()],total=combinedOdds();
    $v('vfSelectionCount').textContent=`${rows.length} sélection${rows.length>1?'s':''}`;
    $v('vfCouponLegCount').textContent=String(rows.length);
    items.innerHTML=rows.length?rows.map(x=>`<div class="vf-coupon-row"><span><b>${esc(x.home)} – ${esc(x.away)}</b><small>${esc(x.market)} · ${esc(x.label)}</small></span><b>${Number(x.odds).toFixed(2)}</b><button type="button" data-vf-remove="${esc(x.matchId)}" aria-label="Retirer cette sélection">×</button></div>`).join(''):'<p class="vf-empty-coupon">Choisissez une cote dans un match à venir.</p>';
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
    if(stake>walletBalance) throw new Error('Solde MGA insuffisant.');
    const selections=[...selected.values()].map(x=>({matchId:x.matchId,marketId:x.marketId,selectionId:x.selectionId,odds:Number(x.odds)}));
    if(!selections.length) throw new Error('Votre coupon est vide.');
    const button=$v('vfPlaceBetPreview');
    if(button?.dataset.busy==='1') return;
    if(button){button.dataset.busy='1';button.disabled=true;button.textContent='Validation sécurisée…';}
    try{
      const signature=JSON.stringify({stake,selections:selections.map(x=>({matchId:x.matchId,marketId:x.marketId,selectionId:x.selectionId,odds:x.odds}))});
      if(!pendingBetRequestId||pendingBetSignature!==signature){
        pendingBetSignature=signature;
        pendingBetRequestId=(globalThis.crypto?.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return(c==='x'?r:(r&3|8)).toString(16);}));
      }
      const {data,error}=await sb.rpc('klsbet_virtual_v4_place_bet',{p_request_id:pendingBetRequestId,p_stake:stake,p_selections:selections});
      if(error){
        const detail=[error.message,error.details,error.hint].filter(Boolean).join(' — ');
        const code=error.code?` [${error.code}]`:'';
        throw new Error((detail||'Le serveur Supabase a refusé le placement.')+code);
      }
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
    try{matches=await loadRows('all');competitions=[];renderFilters();renderMatches();$v('vfSyncStatus').textContent='Données synchronisées';syncLiveEvents();}
    catch(e){$v('vfUpcoming').innerHTML=`<div class="vf-loading">Chargement impossible : ${esc(e.message||e)}</div>`;$v('vfLive').innerHTML='';$v('vfSyncStatus').textContent='Connexion indisponible';}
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
  function open(){showView('virtual-football');filter='all';selected.clear();pages={upcoming:1,live:1};eventPages={};couponStage='selection';$v('vfStakeStage').hidden=true;$v('vfCouponItems').hidden=false;$v('vfValidateCoupon').hidden=false;renderCoupon();connectRealtime();refreshMatches();refreshWallet();if(refreshTimer)clearInterval(refreshTimer);if(clockTimer)clearInterval(clockTimer);refreshTimer=setInterval(()=>{refreshMatches();refreshWallet();},5000);eventSyncTimer=setInterval(syncLiveEvents,1500);clockTimer=setInterval(tickClocks,1000);}
  document.addEventListener('click',e=>{
    if(e.target.closest('[data-open-virtual]')){e.preventDefault();open();return;}
    if(e.target.closest('[data-back-menu]')){if(refreshTimer)clearInterval(refreshTimer);if(clockTimer)clearInterval(clockTimer);if(eventSyncTimer)clearInterval(eventSyncTimer);disconnectRealtime();showView('menu');return;}
    const pg=e.target.closest('[data-vf-page]');if(pg&&!pg.disabled){const key=pg.dataset.vfPage;pages[key]=Math.max(1,pages[key]+Number(pg.dataset.pageDir||0));renderMatches();return;}
    const ep=e.target.closest('[data-vf-event-page]');if(ep&&!ep.disabled){const key=ep.dataset.vfEventPage;eventPages[key]=Math.max(1,Number(eventPages[key]||1)+Number(ep.dataset.pageDir||0));renderMatches();return;}
    const f=e.target.closest('[data-vf-filter]');if(f){filter=f.dataset.vfFilter;pages={upcoming:1,live:1};renderFilters();renderMatches();return;}
    const odd=e.target.closest('[data-vf-pick]');if(odd){const m=matches.find(x=>x.id===odd.dataset.vfPick),market=m?.markets.find(x=>x.id===odd.dataset.market),sel=market?.selections.find(x=>x.id===odd.dataset.selection);
      if(couponStage!=='selection'){showNotice('Revenez aux choix pour modifier le coupon.','info');return;}
      if(m&&m.status==='upcoming'&&market&&sel){selected.set(m.id,{key:`${m.id}:${market.id}:${sel.id}`,matchId:m.id,marketId:market.id,selectionId:sel.id,home:m.home.name,away:m.away.name,market:market.name,label:sel.label,odds:Number(sel.odds)});pendingBetRequestId='';pendingBetSignature='';}
      renderMatches();renderCoupon();return;}
    const rem=e.target.closest('[data-vf-remove]');if(rem){selected.delete(rem.dataset.vfRemove);pendingBetRequestId='';pendingBetSignature='';renderMatches();renderCoupon();return;}
    if(e.target.closest('#vfValidateCoupon')){validateCoupon().catch(err=>showNotice(err.message||String(err),'error'));return;}
    if(e.target.closest('#vfBackToCoupon')){couponStage='selection';$v('vfStakeStage').hidden=true;$v('vfCouponItems').hidden=false;$v('vfValidateCoupon').hidden=false;return;}
    if(e.target.closest('#vfPlaceBetPreview')){placeBet().catch(err=>showNotice(err.message||String(err),'error'));return;}
    if(e.target.closest('#vfRefresh')){refreshMatches();refreshWallet();}
  });
  document.addEventListener('input',e=>{if(e.target.id==='vfStakeAmount'){pendingBetRequestId='';pendingBetSignature='';updateStakePreview();}});
  window.addEventListener('beforeunload',()=>{if(refreshTimer)clearInterval(refreshTimer);if(clockTimer)clearInterval(clockTimer);if(eventSyncTimer)clearInterval(eventSyncTimer);disconnectRealtime();});
  window.KLSBETVirtualAPI=Object.freeze({refresh:refreshMatches,getSelections:()=>[...selected.values()]});
})();

// JetX — tours partagés et mises MGA réglées côté Supabase.
let jetxTimer=null, jetxLive=null, jetxBets=[], jetxListMode='all', jetxMyBet=null, jetxCashoutBusy=false, jetxLastBetsRefresh=0, jetxFrame=null, jetxSnapshot=null, jetxSoundPhase=null, jetxRefreshSeq=0, jetxLastRoundNo=0, jetxLastRoundRank=-1;
async function jetxRequest(path, options={}){
 if(!sb) throw new Error('Connexion Supabase indisponible. Rechargez la page et reconnectez-vous.');
 const {data:sessionData,error:sessionError}=await sb.auth.getSession();
 if(sessionError) throw new Error(`Session Supabase : ${sessionError.message}`);
 if(!sessionData?.session) throw new Error('Connectez-vous pour jouer.');
 let rpc, args={};
 if(path==='live') rpc='klsbet_jetx_live';
 else if(path==='my-bet') rpc='klsbet_jetx_my_active_bet';
 else if(path.startsWith('bets')){rpc='klsbet_jetx_bets';const filter=new URLSearchParams(path.split('?')[1]||'').get('filter')||'all';args={p_filter:['all','previous','top'].includes(filter)?filter:'all'};}
 else if(path==='bet'){rpc='klsbet_jetx_place_bet';const body=options.body?JSON.parse(options.body):{};args={p_stake:Number(body.stake)};}
 else if(path==='cashout'){rpc='klsbet_jetx_cashout';const body=options.body?JSON.parse(options.body):{};args={p_bet_id:String(body.betId||''),p_target:body.target==null?null:Number(body.target)};}
 else throw new Error('Action JetX inconnue.');
 const {data,error}=await sb.rpc(rpc,args);
 if(error) throw new Error(`JetX / ${rpc} : ${error.message}`);
 if(path.startsWith('bets')) return {bets:data||[]};
 return data;
}
async function startJetX(){
 if(jetxTimer) return;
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
 await refreshJetX(); jetxTimer=setInterval(refreshJetX,750); if(!jetxFrame){const animate=()=>{paintJetXMultiplier();jetxFrame=requestAnimationFrame(animate);};jetxFrame=requestAnimationFrame(animate);}
}
async function refreshJetX(){
 const refreshSeq=++jetxRefreshSeq;
 try{
  const liveResponse=await jetxRequest('live');
  // Ignore out-of-order responses and stale reads: they must never rewind a shared round.
  if(refreshSeq!==jetxRefreshSeq)return;
  const c=liveResponse.current;
  const incomingRoundNo=Number(c.no||0);
  const incomingStatus=String(c.status||'').toUpperCase();
  const statusRank={WAITING:0,FLYING:1,CRASHED:2};
  const incomingRank=statusRank[incomingStatus]??-1;
  if(incomingRoundNo<jetxLastRoundNo)return;
  if(incomingRoundNo===jetxLastRoundNo && incomingRank<jetxLastRoundRank)return;
  if(incomingRoundNo>jetxLastRoundNo){jetxLastRoundNo=incomingRoundNo;jetxLastRoundRank=-1;}
  jetxLastRoundRank=Math.max(jetxLastRoundRank,incomingRank);
  jetxLive=liveResponse;
  const status=incomingStatus, mult=Number(c.multiplier||1);
  const roundId=String(c.id||c.no||'');
  const sameRound=jetxSnapshot && jetxSnapshot.roundId===roundId;
  let carried=mult;
  if(sameRound && jetxSnapshot.status==='FLYING'){
    const elapsed=Math.max(0,(performance.now()-jetxSnapshot.receivedAt)/1000);
    carried=Math.max(mult,Number(jetxSnapshot.baseMultiplier||1)*Math.exp(elapsed*0.06));
  }
  jetxSnapshot={roundId,status,baseMultiplier:status==='FLYING'?carried:mult,elapsedMs:Number(c.elapsedMs||0),receivedAt:performance.now(),crashAt:Number(c.crashAt||0)};
  if(jetxSoundPhase!==status){jetxSoundPhase=status;KLSBET_AUDIO.play('jetx',status==='WAITING'?'WAITING':status==='FLYING'?'FLYING':'CRASHED');}
  paintJetXMultiplier();
  $('#jetxMultiplier').className='jetx-multiplier '+(status==='CRASHED'?'crashed':'');
  const waitMs=Math.max(0,new Date(c.startAt).getTime()-new Date(jetxLive.serverTime).getTime());
  $('#jetxStatus').textContent=status==='WAITING'?`DÉPART DANS ${Math.ceil(waitMs/1000)}s`:status==='FLYING'?'JETX EN VOL':'TERMINÉ · '+Number(c.crashAt).toFixed(2)+'x';
  $('#jetxStage')?.classList.toggle('is-flying',status==='FLYING');
  $('#jetxStage')?.classList.toggle('is-waiting',status==='WAITING');
  $('#jetxStage')?.classList.toggle('is-crashed',status==='CRASHED');
  $('#jetxClock').textContent=new Date(jetxLive.serverTime).toLocaleTimeString('fr-FR',{hour12:false});
  $('#jetxRoundTime').textContent=status==='FLYING'?`${Math.floor(c.elapsedMs/1000)} s`:status==='WAITING'?`${Math.ceil(waitMs/1000)}s`:'—';
  const ownRound=String(c.id||c.no||'current');if(jetxOwnPayoutRound!==ownRound){jetxOwnPayoutRound=ownRound;jetxOwnRoundPayout=0;}
  $('#jetxPlayers').textContent=klsbetSimulatedPlayerCount('jetx',jetxLive?.current?.id||jetxLive?.current?.no||jetxLive?.round_no||'current',jetxLive?.current?.status||jetxLive?.status);$('#jetxPlayers').title='Compteur de joueurs simulé';$('#jetxPlayers').setAttribute('aria-label','Compteur de joueurs simulé');$('#jetxTotal').textContent=`${Number(jetxOwnRoundPayout).toLocaleString('fr-FR')} MGA`;
  renderJetXHistory(jetxLive.history||[]);
  if(jetxMyBet && Number(c.no)!==Number(jetxMyBet.round)){jetxMyBet=null;await restoreJetXBet();}
  if(jetxMyBet && status==='CRASHED'){jetxMyBet=null;showNotice('Tour terminé : mise réglée comme perdue.');await refreshJetXBalance();}
  if(jetxMyBet && $('#jetxAutoCash')?.checked && status==='FLYING' && mult>=Number($('#jetxAutoCashAt')?.value||0)) await cashoutJetX(Number($('#jetxAutoCashAt').value));
  const stake=Number($('#jetxStake')?.value||0);
  $('#jetxBet').disabled=jetxCashoutBusy || (jetxMyBet?false:(status!=='WAITING'||!Number.isSafeInteger(stake)||stake<1000||stake>100000));
  $('#jetxBet').textContent=jetxMyBet?'ENCAISSER':'PLACER MA MISE';
  updateJetXBetPreview(mult);
  $('#jetxBetFeedback').textContent=jetxMyBet?`Mise active : ${Number(jetxMyBet.stake).toLocaleString('fr-FR')} MGA · tour ${jetxMyBet.round}`:'Les mises sont enregistrées et débitées du portefeuille MGA.';
  if($('#jetxAutoBet')?.checked && status==='WAITING' && !jetxMyBet && !window.jetxAutoPlaced){window.jetxAutoPlaced=true;await placeJetXBet();}
  if(status!=='WAITING')window.jetxAutoPlaced=false;
  if(Date.now()-jetxLastBetsRefresh>3500){jetxLastBetsRefresh=Date.now();await refreshJetXBets();}
 }catch(e){$('#jetxStatus').textContent=e.message==='Failed to fetch'?'RECONNEXION…':e.message;$('#jetxBetFeedback').textContent=e.message;}
}
function paintJetXMultiplier(){
 if(!jetxSnapshot||!$('#jetxMultiplier'))return;
 const s=jetxSnapshot;
 let value=1;
 if(s.status==='FLYING'){
   // Continue smoothly from the server-authoritative multiplier snapshot.
   // The same 0.06 growth constant is used by the SQL live and cashout RPCs.
   const deltaSeconds=Math.max(0,(performance.now()-s.receivedAt)/1000);
   value=Number(s.baseMultiplier||1)*Math.exp(deltaSeconds*0.06);
   if(s.crashAt>0)value=Math.min(value,s.crashAt);
 }else if(s.status==='CRASHED'){
   value=Number(s.crashAt||s.baseMultiplier||1);
 }
 $('#jetxMultiplier').textContent=value.toFixed(2)+'x';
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
 try{const result=await jetxRequest('cashout',{method:'POST',body:JSON.stringify({betId:jetxMyBet.id,target})});const paid=Number(result.payout||0);const payoutRound=String(jetxSnapshot?.roundId||jetxLive?.current?.id||jetxLive?.current?.no||'current');if(!result.lost){if(jetxOwnPayoutRound!==payoutRound){jetxOwnPayoutRound=payoutRound;jetxOwnRoundPayout=0;}jetxOwnRoundPayout+=paid;if($('#jetxTotal'))$('#jetxTotal').textContent=`${jetxOwnRoundPayout.toLocaleString('fr-FR')} MGA`;}jetxMyBet=null;$('#jetxBalance').textContent=Number(result.balance).toLocaleString('fr-FR')+' MGA';if(result.lost){showNotice(result.message||'Tour terminé : mise perdue.','error');}else{showNotice(`Cashout ${Number(result.multiplier).toFixed(2)}x · Gain ${Number(result.payout).toLocaleString('fr-FR')} MGA · Solde ${Number(result.balance).toLocaleString('fr-FR')} MGA`);}await refreshJetXBets();}
 catch(e){if(target===null)showNotice(e.message,'error');}
 finally{jetxCashoutBusy=false;$('#jetxBet').disabled=false;await restoreJetXBet();}
}
async function refreshJetXBets(){
 try{jetxActivityStats=await jetxRequest('activity')||jetxActivityStats;const c=jetxLive?.current||{};const round=String(c.id||c.no||'current');if(jetxOwnPayoutRound!==round){jetxOwnPayoutRound=round;jetxOwnRoundPayout=0;}if($('#jetxPlayers'))$('#jetxPlayers').textContent=klsbetSimulatedPlayerCount('jetx',jetxLive?.current?.id||jetxLive?.current?.no||jetxLive?.round_no||'current',jetxLive?.current?.status||jetxLive?.status);$('#jetxPlayers').title='Compteur de joueurs simulé';$('#jetxPlayers').setAttribute('aria-label','Compteur de joueurs simulé');if($('#jetxTotal'))$('#jetxTotal').textContent=`${jetxOwnRoundPayout.toLocaleString('fr-FR')} MGA`;}catch(e){console.warn('JetX statistiques:',e.message||e);}
}
function renderJetXBets(){
 const list=$('#jetxBetList'), hint=$('#jetxBetListHint'); if(!list)return;
 let rows=[...jetxBets];
 if(jetxListMode==='all'){
   rows=rows.filter(x=>x.status==='active');
   if(hint)hint.textContent='Mises placées et encore actives pendant le tour en cours.';
 }else if(jetxListMode==='previous'){
   rows=rows.filter(x=>x.status!=='active');
   if(hint)hint.textContent='Mises du dernier tour terminé. Cette liste se met à jour au prochain résultat.';
 }else{
   rows=rows.sort((a,b)=>Number(b.stake||0)-Number(a.stake||0)).slice(0,5);
   if(hint)hint.textContent='Top 5 des mises les plus élevées du tour en cours.';
 }
 const money=v=>`${Number(v||0).toLocaleString('fr-FR')} MGA`;
 list.innerHTML=rows.length?rows.map((x,i)=>{
   const state=x.status==='cashed_out'?`Encaissé · ${Number(x.multiplier||0).toFixed(2)}x`:x.status==='lost'?'Perdu':'En cours';
   const payout=x.status==='cashed_out'?`<small class="jetx-bet-payout">${money(x.payout)}</small>`:'';
   const rank=jetxListMode==='top'?`<em class="jetx-bet-rank">#${i+1}</em>`:'';
   return `<article class="jetx-bet-row">${rank}<b>${escapeHtml(x.player||'Joueur')}<small>Tour #${escapeHtml(x.round??'—')}</small></b><span>${money(x.stake)}</span><strong class="${x.status==='lost'?'is-lost':''}">${state}${payout}</strong></article>`;
 }).join(''):`<div class="jetx-bet-empty">${jetxListMode==='all'?'Aucune mise active pour le moment.':jetxListMode==='previous'?'Aucune mise dans le tour précédent.':'Aucune mise classée pour le moment.'}</div>`;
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
 panel.dataset.game=game;panel.dataset.tab=tab;panel.hidden=false;
 document.querySelectorAll(`[data-view="${game==='jetx'?'jetx':'game'}"] [data-game-tool]`).forEach(b=>b.classList.toggle('active',b.dataset.gameTool===tab));
 const rows=gameHistoryRows(game),values=rows.map(x=>x.value),max=values.length?Math.max(...values):0,avg=values.length?values.reduce((a,b)=>a+b,0)/values.length:0;
 if(tab==='stats'){
  title.textContent='Statistiques';
  content.innerHTML=`<div class="crash-tool-metrics"><article><small>TOURS DISPONIBLES</small><strong>${values.length}</strong></article><article><small>COEFFICIENT MAX.</small><strong>${max?max.toFixed(2)+'x':'—'}</strong></article><article><small>MOYENNE</small><strong>${avg?avg.toFixed(2)+'x':'—'}</strong></article></div><p class="crash-tool-note">Calcul effectué à partir des ${game==='jetx'?'coefficients JetX':'résultats AviALL MG'} réellement chargés dans l’historique récent. Ces chiffres ne prédisent pas les prochains tours.</p><button type="button" class="crash-tool-action" data-refresh-game-tool>Actualiser les données</button>`;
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
document.addEventListener('click',event=>{
 const back=event.target.closest('#backGames,#jetxBack');if(!back)return;
 if(readGamePrefs().confirmExit&&!window.confirm('Voulez-vous vraiment quitter le jeu et revenir au Casino ?')){event.preventDefault();event.stopImmediatePropagation();}
},true);
document.addEventListener('click',async event=>{
 const button=event.target.closest('[data-game-tool]');
 if(button){event.preventDefault();const view=button.closest('[data-view]')?.dataset.view;const game=view==='jetx'?'jetx':'aviator';await renderGameTool(game,button.dataset.gameTool);return;}
 const close=event.target.closest('[data-close-game-tool]');if(close){closeGameTool(close.closest('[data-view]')?.dataset.view||'game');return;}
 const refresh=event.target.closest('[data-refresh-game-tool]');if(refresh){const panel=refresh.closest('[data-crash-tool-panel]');const game=panel?.dataset.game,tab=panel?.dataset.tab;if(game==='jetx'){try{jetxLive=await jetxRequest('live');renderJetXHistory(jetxLive.history||[]);}catch{}}else{window.dispatchEvent(new Event('online'));await new Promise(resolve=>setTimeout(resolve,450));}await renderGameTool(game,tab);return;}
 const pref=event.target.closest('[data-game-pref]');if(pref){const key=pref.dataset.gamePref;writeGamePrefs({[key]:pref.checked});document.body.classList.toggle('klsbet-reduced-motion',readGamePrefs().motion===false);if(key==='sound'&&typeof KLSBET_AUDIO!=='undefined')KLSBET_AUDIO.setEnabled(pref.checked);return;}
});
(function applySavedGamePreferences(){const p=readGamePrefs();document.body.classList.toggle('klsbet-reduced-motion',p.motion===false);if(p.sound===false&&typeof KLSBET_AUDIO!=='undefined')KLSBET_AUDIO.setEnabled(false);})();


// MINOS MG — serveur autoritaire Supabase, aucune position de mine côté client.
(()=>{
 const $m=id=>document.getElementById(id); const board=$m('minosBoard'); if(!board)return;
 let gameId=null,opened=new Set(),page=0,rows=[],active=false,currentMultiplier=1,stakeNow=0;
 const fmt=n=>Number(n||0).toLocaleString('fr-FR')+' MGA';
 const call=async(name,args)=>{const {data,error}=await sb.rpc(name,args);if(error)throw error;return Array.isArray(data)?data[0]:data;};
 const getBalance=async()=>{try{const {data:{session}}=await sb.auth.getSession();if(!session)return;const {data,error}=await sb.from('cash_wallets').select('balance').eq('user_id',session.user.id).single();if(error)throw error;$m('minosBalance').textContent=fmt(data.balance);}catch(e){$m('minosBalance').textContent='Indisponible';}};
 const render=()=>{board.innerHTML=Array.from({length:25},(_,i)=>{const n=i+1,done=opened.has(n);return `<button type="button" data-minos-cell="${n}" class="minos-cell ${done?'is-open':''}" ${!active||done?'disabled':''} aria-label="Case ${n}">${done?'✓':'?'}</button>`}).join('');$m('minosOpened').textContent=String(opened.size);$m('minosMultiplier').textContent=currentMultiplier.toFixed(2)+'×';$m('minosPotential').textContent=fmt(Math.floor(stakeNow*currentMultiplier));};
 async function history(){try{rows=await call('klsbet_minos_history',{p_limit:10,p_offset:page*10})||[];$m('minosHistory').innerHTML=rows.length?rows.map((r,i)=>`<article class="history-row"><b>${new Date(r.created_at).toLocaleString('fr-FR')}</b><p>${r.mine_count} mines · ${r.opened_count} cases ouvertes · ${r.status==='won'?'Gagné':r.status==='lost'?'Perdu':'En cours'}</p><small>Mise ${fmt(r.stake)} · ×${Number(r.multiplier).toFixed(2)} · Gain ${fmt(r.payout)}</small><button type="button" data-minos-detail="${i}">Détails & preuve</button></article>`).join(''):'Aucune partie pour le moment.';$m('minosPage').textContent=String(page+1);$m('minosPrev').disabled=page===0;$m('minosNext').disabled=rows.length<10;$m('minosHistory').querySelectorAll('[data-minos-detail]').forEach(b=>b.addEventListener('click',()=>{const r=rows[Number(b.dataset.minosDetail)],d=$m('minosHistoryDetail');d.hidden=false;d.innerHTML=`<b>Détail de la partie</b><p>ID : <code>${r.id}</code></p><p>Cases ouvertes : ${(r.opened_cells||[]).join(', ')||'—'}</p><p>Mines révélées : ${(r.mine_cells||[]).join(', ')||'—'}</p><p>Solde après : ${fmt(r.balance_after)}</p><p>Client seed : <code>${r.client_seed||''}</code></p><p>Server seed : <code>${r.server_seed||''}</code></p><p>Hash : <code>${r.server_seed_hash||''}</code> · Nonce : ${r.nonce}</p>`;}));}catch(e){$m('minosHistory').textContent='Historique indisponible. Appliquez la migration Supabase.';}}
 board.addEventListener('click',async e=>{const b=e.target.closest('[data-minos-cell]');if(!b||!active)return;const cell=Number(b.dataset.minosCell);b.disabled=true;try{const d=await call('klsbet_minos_pick',{p_game_id:gameId,p_cell:cell});if(d.hit_mine){active=false;opened=new Set(d.opened_cells||[]);$m('minosResult').textContent='💣 Mine ! Partie terminée, mise perdue.';$m('minosCashout').disabled=true;}else{opened=new Set(d.opened_cells||[]);currentMultiplier=Number(d.multiplier||1);$m('minosResult').textContent=`💎 Diamant trouvé ! Multiplicateur ${currentMultiplier.toFixed(2)}×`;$m('minosCashout').disabled=false;}render();if(!active){reveal(d);$m('minosMines').disabled=false;$m('minosStake').disabled=false;}await getBalance();if(!active){page=0;await history();await loadMinosAnalytics();}}catch(err){b.disabled=false;notice(err.message||'Erreur de jeu.');}});
 function reveal(d){const mines=new Set(d.mine_cells||[]);board.querySelectorAll('[data-minos-cell]').forEach(b=>{const n=Number(b.dataset.minosCell);if(mines.has(n)){b.textContent='💣';b.classList.add('is-mine');}else if((d.opened_cells||[]).includes(n)){b.textContent='💎';b.classList.add('is-gem');}b.disabled=true;});}
 function notice(msg){if(typeof showNotice==='function')showNotice(msg,'error');else $m('minosResult').textContent=msg;}
 $m('minosStart').addEventListener('click',async()=>{const amount=Number($m('minosStake').value),mines=Number($m('minosMines').value);if(!Number.isSafeInteger(amount)||amount<100){notice('Mise minimale : 100 MGA.');return;}const btn=$m('minosStart');btn.disabled=true;try{const d=await call('klsbet_minos_start',{p_stake:amount,p_mine_count:mines,p_client_seed:crypto.randomUUID()});gameId=d.game_id;opened=new Set();stakeNow=amount;currentMultiplier=1;active=true;$m('minosFair').innerHTML=`Hash avant partie : <code>${d.server_seed_hash}</code>`;$m('minosResult').textContent='Partie commencée. Ouvrez les cases !';$m('minosCashout').disabled=true;$m('minosMines').disabled=true;$m('minosStake').disabled=true;render();await getBalance();}catch(e){notice(e.message||'Impossible de démarrer MINOS MG.');}finally{btn.disabled=false;}});
 $m('minosCashout').addEventListener('click',async()=>{if(!active||!gameId)return;const b=$m('minosCashout');b.disabled=true;try{const d=await call('klsbet_minos_cashout',{p_game_id:gameId});active=false;$m('minosResult').textContent=`CASH OUT confirmé · Gain ${fmt(d.payout)} · Solde ${fmt(d.balance)}`;$m('minosFair').innerHTML+=`<br>Server seed révélé : <code>${d.server_seed}</code> · Client seed : <code>${d.client_seed}</code> · Nonce : ${d.nonce}`;$m('minosMines').disabled=false;$m('minosStake').disabled=false;await getBalance();page=0;await history();await loadMinosAnalytics();}catch(e){notice(e.message||'Cash out impossible.');b.disabled=false;}});
 $m('minosBack').addEventListener('click',()=>{if(active&&!confirm('Quitter cette partie ? La mise restera engagée.'))return;showView('games');});$m('minosPrev').addEventListener('click',()=>{if(page){page--;history();}});$m('minosNext').addEventListener('click',()=>{if(rows.length===10){page++;history();}});
 async function loadMinosAnalytics(){try{const d=await call('klsbet_minos_analytics',{p_days:30});$m('minosStatGames').textContent=Number(d.total_games||0).toLocaleString('fr-FR');$m('minosStatWinRate').textContent=Number(d.win_rate||0).toFixed(2)+' %';$m('minosStatStake').textContent=fmt(d.total_stake);$m('minosStatPayout').textContent=fmt(d.total_payout);const net=Number(d.net_result||0);$m('minosStatNet').textContent=(net>0?'+':'')+fmt(net);$m('minosStatMultiplier').textContent=Number(d.average_multiplier||0).toFixed(2)+'×';}catch(e){$m('minosStatGames').textContent='—';}}
 function exportMinosCsv(){const data=[['Date','Statut','Mines','Cases ouvertes','Mise MGA','Multiplicateur','Gain MGA','Hash'],...rows.map(r=>[r.created_at,r.status,r.mine_count,(r.opened_cells||[]).join(' '),r.stake,r.multiplier,r.payout,r.server_seed_hash])];const csv=data.map(r=>r.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(';')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}));a.download='minos-mg-historique.csv';a.click();URL.revokeObjectURL(a.href);}
 $m('minosExport')?.addEventListener('click',exportMinosCsv);
 board.innerHTML=Array.from({length:25},(_,i)=>`<button type="button" class="minos-cell" data-minos-cell="${i+1}" disabled>?</button>`).join('');
 window.KLSBET_MINOS_OPEN=()=>{showView('minos');getBalance();history();loadMinosAnalytics();};
})();
