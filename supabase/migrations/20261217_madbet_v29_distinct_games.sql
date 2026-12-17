-- MadBet v2.4.29 — moteurs dédiés SkyMe MG, OriZ MG, ProteX et SpliX MG.
-- Migration additive. Ne modifie ni Auth, ni dépôts/retraits, ni les moteurs AviaD/JetAv.
-- Les mises et paiements sont atomiques dans des RPC SECURITY DEFINER.

begin;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.madbet_v29_game_sessions (
  id uuid primary key default gen_random_uuid(),
  game text not null check (game in ('skyme','oriz','protex','splix')),
  user_id uuid not null references auth.users(id) on delete cascade,
  stake bigint not null check (stake between 1000 and 100000),
  status text not null default 'active' check (status in ('active','cashed_out','lost')),
  server_seed text not null,
  server_seed_hash text not null,
  nonce bigint not null,
  step integer not null default 0 check (step >= 0),
  multiplier numeric(12,4) not null default 1.0 check (multiplier >= 1),
  started_at timestamptz not null default now(),
  settled_at timestamptz,
  payout bigint not null default 0 check (payout >= 0),
  choice text,
  result jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists madbet_v29_sessions_user_recent_idx
  on public.madbet_v29_game_sessions(user_id, game, created_at desc);
create unique index if not exists madbet_v29_one_active_game_idx
  on public.madbet_v29_game_sessions(user_id, game) where status='active';
alter table public.madbet_v29_game_sessions enable row level security;
revoke all on public.madbet_v29_game_sessions from anon, authenticated;

create or replace function public.madbet_v29_start(p_game text, p_stake bigint)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  v_uid uuid := auth.uid(); v_seed text; v_hash text; v_nonce bigint;
  v_id uuid; v_balance bigint; v_result jsonb := '{}'::jsonb;
  v_digest bytea; v_crash numeric(10,2);
begin
  if v_uid is null then raise exception 'Authentification requise.'; end if;
  if p_game not in ('skyme','oriz','protex','splix') then raise exception 'Jeu invalide.'; end if;
  if p_stake is null or p_stake < 1000 or p_stake > 100000 then raise exception 'Mise autorisée : 1 000 à 100 000 MGA.'; end if;
  if not exists(select 1 from public.profiles p where p.user_id=v_uid and coalesce(p.is_suspended,false)=false) then
    raise exception 'Compte introuvable ou suspendu.';
  end if;
  if exists(select 1 from public.madbet_v29_game_sessions s where s.user_id=v_uid and s.game=p_game and s.status='active') then
    raise exception 'Terminez votre partie en cours avant de recommencer.';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('madbet-v29:'||p_game,0));
  insert into public.cash_wallets(user_id,balance) values(v_uid,0) on conflict(user_id) do nothing;
  select balance into v_balance from public.cash_wallets where user_id=v_uid for update;
  if v_balance < p_stake then raise exception 'Solde MGA insuffisant.'; end if;
  update public.cash_wallets set balance=balance-p_stake,updated_at=now() where user_id=v_uid;
  v_seed := encode(extensions.gen_random_bytes(32),'hex');
  v_hash := encode(extensions.digest(convert_to(v_seed,'UTF8'),'sha256'),'hex');
  select coalesce(max(nonce),0)+1 into v_nonce from public.madbet_v29_game_sessions where game=p_game;
  if p_game='skyme' then
    v_crash := public.klsbet_game_crash_from_seed(v_seed,'MADBET-SKYME-MG',v_nonce);
    v_result := jsonb_build_object('crash_at',v_crash);
  end if;
  insert into public.madbet_v29_game_sessions(game,user_id,stake,server_seed,server_seed_hash,nonce,result)
  values(p_game,v_uid,p_stake,v_seed,v_hash,v_nonce,v_result) returning id into v_id;
  select balance into v_balance from public.cash_wallets where user_id=v_uid;
  return jsonb_build_object('success',true,'session_id',v_id,'game',p_game,'stake',p_stake,
    'server_seed_hash',v_hash,'nonce',v_nonce,'started_at',now(),'balance',v_balance,'step',0,'multiplier',1.0);
end;
$fn$;

create or replace function public.madbet_v29_action(p_session_id uuid,p_action text,p_choice text default null)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  v_uid uuid := auth.uid(); v_s public.madbet_v29_game_sessions%rowtype;
  v_digest bytea; v_safe integer; v_risk integer; v_mult numeric(12,4);
  v_payout bigint; v_balance bigint; v_elapsed numeric; v_crash numeric;
begin
  if v_uid is null then raise exception 'Authentification requise.'; end if;
  select * into v_s from public.madbet_v29_game_sessions where id=p_session_id and user_id=v_uid for update;
  if not found then raise exception 'Partie introuvable.'; end if;
  if v_s.status <> 'active' then raise exception 'Cette partie est déjà terminée.'; end if;

  if p_action='cashout' then
    if v_s.game='skyme' then
      v_crash := (v_s.result->>'crash_at')::numeric;
      v_elapsed := extract(epoch from (now()-v_s.started_at));
      if v_elapsed >= ln(v_crash::double precision)/0.12 then
        update public.madbet_v29_game_sessions set status='lost',settled_at=now(),server_seed=server_seed where id=v_s.id;
        select balance into v_balance from public.cash_wallets where user_id=v_uid;
        return jsonb_build_object('success',true,'lost',true,'payout',0,'balance',v_balance,'message','Le vol est terminé.');
      end if;
      v_mult := least(v_crash,exp(greatest(0,v_elapsed)*0.12)::numeric);
    else
      if v_s.step < 1 then raise exception 'Effectuez au moins une action avant le retrait.'; end if;
      v_mult := v_s.multiplier;
    end if;
    v_payout := least(10000000::bigint,floor(v_s.stake*v_mult)::bigint);
    update public.madbet_v29_game_sessions set status='cashed_out',payout=v_payout,multiplier=v_mult,settled_at=now() where id=v_s.id;
    update public.cash_wallets set balance=balance+v_payout,updated_at=now() where user_id=v_uid;
    select balance into v_balance from public.cash_wallets where user_id=v_uid;
    return jsonb_build_object('success',true,'lost',false,'payout',v_payout,'multiplier',round(v_mult,2),'balance',v_balance,'server_seed',v_s.server_seed,'nonce',v_s.nonce);
  end if;

  if v_s.game='skyme' then raise exception 'SkyMe MG : utilisez CASH OUT avant la fin du vol.'; end if;
  v_digest := extensions.hmac(convert_to(v_s.game||':'||v_s.nonce::text||':'||(v_s.step+1)::text,'UTF8'),decode(v_s.server_seed,'hex'),'sha256');

  if v_s.game='oriz' then
    if p_action<>'orbit' or p_choice not in ('1','2','3') then raise exception 'Choisissez une orbite de 1 à 3.'; end if;
    v_safe := mod(get_byte(v_digest,0),3)+1;
    if p_choice::integer <> v_safe then
      update public.madbet_v29_game_sessions set status='lost',settled_at=now(),choice=p_choice where id=v_s.id;
      select balance into v_balance from public.cash_wallets where user_id=v_uid;
      return jsonb_build_object('success',true,'lost',true,'step',v_s.step,'balance',v_balance,'message','Orbite instable.');
    end if;
    v_mult := power(1.42::numeric,v_s.step+1);
  elsif v_s.game='protex' then
    if p_action<>'thrust' or p_choice not in ('eco','boost','turbo') then raise exception 'Sélectionnez ECO, BOOST ou TURBO.'; end if;
    v_risk := case p_choice when 'eco' then 42 when 'boost' then 75 else 110 end;
    if get_byte(v_digest,0)<v_risk then
      update public.madbet_v29_game_sessions set status='lost',settled_at=now(),choice=p_choice where id=v_s.id;
      select balance into v_balance from public.cash_wallets where user_id=v_uid;
      return jsonb_build_object('success',true,'lost',true,'step',v_s.step,'balance',v_balance,'message','Surcharge moteur.');
    end if;
    v_mult := v_s.multiplier * case p_choice when 'eco' then 1.16 when 'boost' then 1.32 else 1.55 end;
    if v_s.step>=4 then
      v_payout := least(10000000::bigint,floor(v_s.stake*v_mult)::bigint);
      update public.madbet_v29_game_sessions set status='cashed_out',step=step+1,multiplier=v_mult,payout=v_payout,settled_at=now(),choice=p_choice where id=v_s.id;
      update public.cash_wallets set balance=balance+v_payout,updated_at=now() where user_id=v_uid;
      select balance into v_balance from public.cash_wallets where user_id=v_uid;
      return jsonb_build_object('success',true,'won',true,'payout',v_payout,'multiplier',round(v_mult,2),'balance',v_balance,'server_seed',v_s.server_seed,'nonce',v_s.nonce);
    end if;
  elsif v_s.game='splix' then
    if p_action<>'split' or p_choice not in ('left','right') then raise exception 'Choisissez LEFT ou RIGHT.'; end if;
    v_safe := mod(get_byte(v_digest,0),2);
    if (p_choice='right' and v_safe=0) or (p_choice='left' and v_safe=1) then
      update public.madbet_v29_game_sessions set status='lost',settled_at=now(),choice=p_choice where id=v_s.id;
      select balance into v_balance from public.cash_wallets where user_id=v_uid;
      return jsonb_build_object('success',true,'lost',true,'step',v_s.step,'balance',v_balance,'message','Mauvaise branche.');
    end if;
    v_mult := power(1.85::numeric,v_s.step+1);
  else raise exception 'Action non prise en charge.';
  end if;

  update public.madbet_v29_game_sessions set step=step+1,multiplier=v_mult,choice=p_choice where id=v_s.id;
  return jsonb_build_object('success',true,'lost',false,'step',v_s.step+1,'multiplier',round(v_mult,2),'potential_payout',floor(v_s.stake*v_mult)::bigint,'message','Étape réussie. Vous pouvez continuer ou encaisser.');
end;
$fn$;

create or replace function public.madbet_v29_active(p_game text)
returns jsonb language sql stable security definer set search_path = '' as $fn$
  select case when s.id is null then null else jsonb_build_object(
    'session_id',s.id,'game',s.game,'stake',s.stake,'started_at',s.started_at,
    'server_seed_hash',s.server_seed_hash,'nonce',s.nonce,'step',s.step,'multiplier',s.multiplier)
  end
  from (select * from public.madbet_v29_game_sessions where user_id=auth.uid()
    and game=p_game and status='active' order by created_at desc limit 1) s
  right join (select 1) anchor on true;
$fn$;

create or replace function public.madbet_v29_history(p_game text,p_limit integer default 30)
returns jsonb language sql stable security definer set search_path = '' as $fn$
  select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'game',s.game,'stake',s.stake,'status',s.status,
    'step',s.step,'multiplier',round(s.multiplier,2),'payout',s.payout,'created_at',s.created_at,
    'settled_at',s.settled_at,'server_seed_hash',s.server_seed_hash,
    'server_seed',case when s.status<>'active' then s.server_seed else null end,'nonce',s.nonce)
    order by s.created_at desc),'[]'::jsonb)
  from (select * from public.madbet_v29_game_sessions where user_id=auth.uid() and game=p_game
    order by created_at desc limit greatest(1,least(coalesce(p_limit,30),30))) s;
$fn$;

revoke all on function public.madbet_v29_start(text,bigint) from public,anon;
revoke all on function public.madbet_v29_action(uuid,text,text) from public,anon;
revoke all on function public.madbet_v29_history(text,integer) from public,anon;
revoke all on function public.madbet_v29_active(text) from public,anon;
grant execute on function public.madbet_v29_start(text,bigint) to authenticated;
grant execute on function public.madbet_v29_action(uuid,text,text) to authenticated;
grant execute on function public.madbet_v29_history(text,integer) to authenticated;
grant execute on function public.madbet_v29_active(text) to authenticated;
commit;
