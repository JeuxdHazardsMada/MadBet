-- KLSBET internal crash engine: Aviator GM + JetX.
-- Additive migration. Existing Auth, cash requests, deposits and withdrawals are untouched.
-- All real-money debits/credits are performed atomically in SECURITY DEFINER RPCs.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.klsbet_game_rounds (
  id uuid primary key default gen_random_uuid(),
  game text not null check (game in ('aviator','jetx')),
  round_no bigint not null,
  starts_at timestamptz not null,
  server_seed text not null,
  server_seed_hash text not null,
  client_seed text not null,
  nonce bigint not null,
  crash_at numeric(10,2) not null check (crash_at >= 1.01),
  created_at timestamptz not null default now(),
  unique (game, round_no)
);

create table if not exists public.klsbet_game_bets (
  id uuid primary key default gen_random_uuid(),
  game text not null check (game in ('aviator','jetx')),
  round_id uuid not null references public.klsbet_game_rounds(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  slot text not null default 'main',
  stake bigint not null check (stake > 0),
  status text not null default 'active' check (status in ('active','cashed_out','lost')),
  payout bigint not null default 0 check (payout >= 0),
  cashout_multiplier numeric(10,2),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique (game, round_id, user_id, slot)
);

create index if not exists klsbet_game_rounds_recent_idx on public.klsbet_game_rounds(game, round_no desc);
create index if not exists klsbet_game_bets_user_recent_idx on public.klsbet_game_bets(user_id, game, created_at desc);
create index if not exists klsbet_game_bets_round_idx on public.klsbet_game_bets(round_id, status);

alter table public.klsbet_game_rounds enable row level security;
alter table public.klsbet_game_bets enable row level security;
revoke all on public.klsbet_game_rounds from anon, authenticated;
revoke all on public.klsbet_game_bets from anon, authenticated;

-- Same HMAC/SHA-256 proof convention as the existing Aviator proof verifier.
create or replace function public.klsbet_game_crash_from_seed(
  p_server_seed text, p_client_seed text, p_nonce bigint
) returns numeric
language plpgsql immutable security definer set search_path = ''
as $function$
declare
  v_digest bytea;
  v_roll bigint := 0;
  v_i integer;
  v_bucket bigint;
  v_quotient bigint;
  v_cents bigint;
begin
  v_digest := extensions.hmac(
    convert_to(p_client_seed || ':' || p_nonce::text, 'UTF8'),
    decode(p_server_seed, 'hex'), 'sha256'
  );
  for v_i in 0..6 loop
    v_roll := v_roll * 256 + get_byte(v_digest, v_i);
  end loop;
  v_bucket := mod(v_roll, 1000000);
  v_quotient := v_roll / 1000000;
  if v_bucket < 650000 then v_cents := 101 + mod(v_quotient, 99);
  elsif v_bucket < 900000 then v_cents := 200 + mod(v_quotient, 300);
  elsif v_bucket < 990000 then v_cents := 500 + mod(v_quotient, 500);
  elsif v_bucket < 999000 then v_cents := 1000 + mod(v_quotient, 4000);
  else v_cents := 5000 + mod(v_quotient, 95001);
  end if;
  return (v_cents::numeric / 100)::numeric(10,2);
end;
$function$;

create or replace function public.klsbet_game_rate(p_game text)
returns numeric language sql immutable set search_path = ''
as $function$
  select case when p_game = 'aviator' then 0.115::numeric else 0.06::numeric end;
$function$;

create or replace function public.klsbet_game_ensure_round(p_game text)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare
  v_last public.klsbet_game_rounds%rowtype;
  v_id uuid;
  v_seed text;
  v_client text;
  v_no bigint;
  v_start timestamptz;
  v_crash numeric(10,2);
  v_crash_time timestamptz;
  v_rate numeric;
begin
  if p_game is null or p_game not in ('aviator','jetx') then raise exception 'Jeu invalide.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('klsbet-round:' || p_game, 0));
  v_rate := public.klsbet_game_rate(p_game);
  select * into v_last from public.klsbet_game_rounds
   where game = p_game order by round_no desc limit 1;

  if found then
    v_crash_time := v_last.starts_at + (ln(v_last.crash_at::double precision) / v_rate::double precision) * interval '1 second';
    if now() < v_crash_time then return v_last.id; end if;
    update public.klsbet_game_bets set status='lost',settled_at=v_crash_time
      where round_id=v_last.id and status='active';
    v_start := greatest(v_crash_time + interval '5 seconds', now() + interval '5 seconds');
    v_no := v_last.round_no + 1;
  else
    v_start := now() + interval '5 seconds';
    v_no := 1;
  end if;

  v_seed := encode(extensions.gen_random_bytes(32), 'hex');
  v_client := case when p_game = 'aviator' then 'KLSBET-AVIATOR-GM' else 'KLSBET-JETX' end;
  v_crash := public.klsbet_game_crash_from_seed(v_seed, v_client, v_no);
  insert into public.klsbet_game_rounds(game, round_no, starts_at, server_seed,
    server_seed_hash, client_seed, nonce, crash_at)
  values(p_game, v_no, v_start, v_seed,
    encode(extensions.digest(convert_to(v_seed, 'UTF8'), 'sha256'), 'hex'),
    v_client, v_no, v_crash)
  returning id into v_id;
  return v_id;
end;
$function$;

create or replace function public.klsbet_game_place_bet(p_game text, p_slot text, p_stake bigint)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_round_id uuid;
  v_round public.klsbet_game_rounds%rowtype;
  v_bet public.klsbet_game_bets%rowtype;
  v_balance bigint;
  v_min bigint;
  v_max bigint;
begin
  if v_uid is null then raise exception 'Authentification requise.'; end if;
  if not exists (select 1 from public.profiles p where p.user_id=v_uid and coalesce(p.is_suspended,false)=false) then
    raise exception 'Compte introuvable ou suspendu.';
  end if;
  if p_game is null or p_game not in ('aviator','jetx') then raise exception 'Jeu invalide.'; end if;
  v_min := case when p_game='aviator' then 400 else 1000 end;
  v_max := case when p_game='aviator' then 500000 else 100000 end;
  if p_stake is null or p_stake < v_min or p_stake > v_max then
    raise exception 'Mise invalide : % à % MGA.', v_min, v_max;
  end if;
  if p_game='aviator' and (p_slot is null or p_slot not in ('one','two')) then raise exception 'Emplacement de mise invalide.'; end if;
  if p_game='jetx' then p_slot := 'main'; end if;

  v_round_id := public.klsbet_game_ensure_round(p_game);
  select * into v_round from public.klsbet_game_rounds where id=v_round_id for update;
  if now() >= v_round.starts_at then raise exception 'Les mises de ce tour sont fermées.'; end if;

  insert into public.cash_wallets(user_id,balance) values(v_uid,0) on conflict(user_id) do nothing;
  select balance into v_balance from public.cash_wallets where user_id=v_uid for update;
  if v_balance < p_stake then raise exception 'Solde MGA insuffisant.'; end if;
  update public.cash_wallets set balance=balance-p_stake,updated_at=now() where user_id=v_uid;
  insert into public.klsbet_game_bets(game,round_id,user_id,slot,stake)
  values(p_game,v_round_id,v_uid,p_slot,p_stake) returning * into v_bet;
  select balance into v_balance from public.cash_wallets where user_id=v_uid;
  return jsonb_build_object('success',true,'betId',v_bet.id,'id',v_bet.id,
    'stake',v_bet.stake,'roundNo',v_round.round_no,'round',v_round.round_no,
    'balance',v_balance,'queued',false,'status','active');
end;
$function$;

create or replace function public.klsbet_game_cashout(p_game text, p_bet_id uuid, p_target numeric default null)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_bet public.klsbet_game_bets%rowtype;
  v_round public.klsbet_game_rounds%rowtype;
  v_mult numeric(10,2);
  v_payout bigint;
  v_balance bigint;
  v_rate numeric;
  v_crash_time timestamptz;
begin
  if v_uid is null then raise exception 'Authentification requise.'; end if;
  if p_target is not null and (p_target < 1.01 or p_target > 1000) then raise exception 'Coefficient cible invalide.'; end if;
  select * into v_bet from public.klsbet_game_bets
   where id=p_bet_id and game=p_game and user_id=v_uid for update;
  if not found then raise exception 'Mise introuvable.'; end if;
  if v_bet.status <> 'active' then raise exception 'Cette mise est déjà réglée.'; end if;
  select * into v_round from public.klsbet_game_rounds where id=v_bet.round_id;
  v_rate := public.klsbet_game_rate(p_game);
  v_crash_time := v_round.starts_at + (ln(v_round.crash_at::double precision) / v_rate::double precision) * interval '1 second';
  if now() < v_round.starts_at then raise exception 'Le tour n’a pas encore commencé.'; end if;
  if now() >= v_crash_time then
    update public.klsbet_game_bets set status='lost',settled_at=now() where id=v_bet.id;
    select balance into v_balance from public.cash_wallets where user_id=v_uid;
    return jsonb_build_object('success',true,'lost',true,'payout',0,'balance',coalesce(v_balance,0),'message','Tour terminé : mise perdue.');
  end if;
  v_mult := greatest(1.00, least(v_round.crash_at, exp((extract(epoch from (now()-v_round.starts_at)) * v_rate)::double precision)::numeric))::numeric(10,2);
  if p_target is not null and v_mult < p_target then raise exception 'Le coefficient cible n’est pas encore atteint.'; end if;
  v_payout := least(25000000::bigint, floor(v_bet.stake * v_mult)::bigint);
  update public.klsbet_game_bets set status='cashed_out',payout=v_payout,
    cashout_multiplier=v_mult,settled_at=now() where id=v_bet.id and status='active';
  if not found then raise exception 'Mise déjà réglée.'; end if;
  update public.cash_wallets set balance=balance+v_payout,updated_at=now() where user_id=v_uid;
  if not found then raise exception 'Portefeuille MGA introuvable.'; end if;
  select balance into v_balance from public.cash_wallets where user_id=v_uid;
  return jsonb_build_object('success',true,'lost',false,'payout',v_payout,'balance',v_balance,
    'multiplier',v_mult,'payout_capped',(v_payout=25000000 and floor(v_bet.stake*v_mult)>25000000));
end;
$function$;

create or replace function public.klsbet_game_live(p_game text)
returns jsonb language plpgsql security definer set search_path = ''
as $function$
declare
  v_id uuid;
  v_round public.klsbet_game_rounds%rowtype;
  v_rate numeric;
  v_crash_time timestamptz;
  v_status text;
  v_mult numeric;
  v_history jsonb;
  v_current jsonb;
  v_bets jsonb;
begin
  v_id := public.klsbet_game_ensure_round(p_game);
  select * into v_round from public.klsbet_game_rounds where id=v_id;
  v_rate := public.klsbet_game_rate(p_game);
  v_crash_time := v_round.starts_at + (ln(v_round.crash_at::double precision)/v_rate::double precision)*interval '1 second';
  v_status := case when now()<v_round.starts_at then 'WAITING' when now()<v_crash_time then 'FLYING' else 'CRASHED' end;
  v_mult := case when v_status='WAITING' then 1 when v_status='CRASHED' then v_round.crash_at
    else least(v_round.crash_at,exp((extract(epoch from(now()-v_round.starts_at))*v_rate)::double precision)::numeric) end;
  if v_status='CRASHED' then
    update public.klsbet_game_bets set status='lost',settled_at=v_crash_time
     where round_id=v_round.id and status='active';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'no',r.round_no,'crashAt',r.crash_at,
    'startAt',r.starts_at,'serverSeed',r.server_seed,'serverSeedHash',r.server_seed_hash)
    order by r.round_no desc),'[]'::jsonb)
  into v_history from (select * from public.klsbet_game_rounds where game=p_game and id<>v_round.id
    and starts_at+(ln(crash_at::double precision)/v_rate::double precision)*interval '1 second'<=now()
    order by round_no desc limit 30) r;
  select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'slot',b.slot,'stake',b.stake,'status',b.status,
    'payout',b.payout,'cashout_multiplier',b.cashout_multiplier) order by b.created_at),'[]'::jsonb)
  into v_bets from public.klsbet_game_bets b where b.round_id=v_round.id and b.user_id=auth.uid();
  v_current := jsonb_build_object('id',v_round.id,'no',v_round.round_no,'status',v_status,
    'multiplier',round(v_mult,2),'crashAt',v_round.crash_at,'startAt',v_round.starts_at,
    'elapsedMs',greatest(0,floor(extract(epoch from(now()-v_round.starts_at))*1000)),
    'serverSeedHash',v_round.server_seed_hash);
  return jsonb_build_object('serverTime',now(),'current',v_current,'history',v_history,
    'round_id',v_round.id,'round_no',v_round.round_no,'starts_at',v_round.starts_at,
    'crashed_at',case when v_status='CRASHED' then v_crash_time else null end,
    'crash_at',case when v_status='CRASHED' then v_round.crash_at else null end,
    'status',lower(v_status),'multiplier',round(v_mult,2),'bets',v_bets);
end;
$function$;

-- Aviator compatibility RPCs used by the current frontend.
create or replace function public.klsbet_aviator_state() returns jsonb
language sql security definer set search_path = '' as $$ select public.klsbet_game_live('aviator'); $$;
create or replace function public.klsbet_jetx_live() returns jsonb
language sql security definer set search_path = '' as $$ select public.klsbet_game_live('jetx'); $$;

create or replace function public.klsbet_aviator_place_bet(p_slot text,p_stake integer) returns jsonb
language sql security definer set search_path = '' as $$ select public.klsbet_game_place_bet('aviator',p_slot,p_stake::bigint); $$;
create or replace function public.klsbet_jetx_place_bet(p_stake integer) returns jsonb
language sql security definer set search_path = '' as $$ select public.klsbet_game_place_bet('jetx','main',p_stake::bigint); $$;
create or replace function public.klsbet_aviator_cashout(p_bet_id uuid) returns jsonb
language sql security definer set search_path = '' as $$ select public.klsbet_game_cashout('aviator',p_bet_id,null); $$;
create or replace function public.klsbet_jetx_cashout(p_bet_id uuid,p_target numeric default null) returns jsonb
language sql security definer set search_path = '' as $$ select public.klsbet_game_cashout('jetx',p_bet_id,p_target); $$;

create or replace function public.klsbet_aviator_my_bets(p_limit integer default 100) returns jsonb
language sql security definer set search_path = '' as $$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from (
  select b.id,b.round_id,r.round_no,b.slot,b.stake,b.status,b.payout,b.cashout_multiplier,b.created_at
  from public.klsbet_game_bets b join public.klsbet_game_rounds r on r.id=b.round_id
  where b.game='aviator' and b.user_id=auth.uid() order by b.created_at desc limit greatest(1,least(coalesce(p_limit,100),200))
 ) x;
$$;
create or replace function public.klsbet_jetx_my_bets(p_limit integer default 100) returns jsonb
language sql security definer set search_path = '' as $$
 select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),'[]'::jsonb) from (
  select b.id,b.round_id,r.round_no as round,b.stake,b.status,b.payout,b.cashout_multiplier,b.created_at
  from public.klsbet_game_bets b join public.klsbet_game_rounds r on r.id=b.round_id
  where b.game='jetx' and b.user_id=auth.uid() order by b.created_at desc limit greatest(1,least(coalesce(p_limit,100),200))
 ) x;
$$;
create or replace function public.klsbet_jetx_my_active_bet() returns jsonb
language sql security definer set search_path = '' as $$
 select case when b.id is null then null else jsonb_build_object('id',b.id,'stake',b.stake,'round',r.round_no,'status',b.status) end
 from (select 1) q left join lateral (
  select * from public.klsbet_game_bets where game='jetx' and user_id=auth.uid() and status='active' order by created_at desc limit 1
 ) b on true left join public.klsbet_game_rounds r on r.id=b.round_id;
$$;

create or replace function public.klsbet_jetx_bets(p_filter text default 'all') returns jsonb
language plpgsql security definer set search_path = '' as $function$
declare v_round_id uuid; v_out jsonb;
begin
  v_round_id := public.klsbet_game_ensure_round('jetx');
  if p_filter='all' then
    select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into v_out from (
      select b.id,b.stake,b.status,b.payout,b.cashout_multiplier,b.created_at,('Joueur ' || substr(b.user_id::text,1,6)) as player
      from public.klsbet_game_bets b left join public.profiles p on p.user_id=b.user_id
      where b.game='jetx' and b.round_id=v_round_id and b.status='active' order by b.stake desc limit 100
    ) x;
  elsif p_filter='top' then
    select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into v_out from (
      select b.id,b.stake,b.status,b.payout,b.cashout_multiplier,b.created_at,('Joueur ' || substr(b.user_id::text,1,6)) as player
      from public.klsbet_game_bets b left join public.profiles p on p.user_id=b.user_id
      where b.game='jetx' and b.round_id=v_round_id order by b.stake desc limit 5
    ) x;
  else
    select coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) into v_out from (
      select b.id,b.stake,b.status,b.payout,b.cashout_multiplier,b.created_at,('Joueur ' || substr(b.user_id::text,1,6)) as player
      from public.klsbet_game_bets b left join public.profiles p on p.user_id=b.user_id
      where b.game='jetx' and b.status<>'active' order by b.settled_at desc limit 100
    ) x;
  end if;
  return v_out;
end;
$function$;

create or replace function public.klsbet_jetx_activity() returns jsonb
language plpgsql security definer set search_path = '' as $function$
declare v_round uuid; v_result jsonb;
begin
 v_round:=public.klsbet_game_ensure_round('jetx');
 select jsonb_build_object('participants',count(distinct user_id),
   'active_players',count(distinct user_id) filter(where status='active'),
   'total_payout',coalesce(sum(payout),0)) into v_result
 from public.klsbet_game_bets where game='jetx' and round_id=v_round;
 return v_result;
end;
$function$;

create or replace function public.klsbet_aviator_list_proofs(p_limit integer default 30) returns jsonb
language plpgsql security definer set search_path = '' as $function$
declare v_result jsonb;
begin
 select coalesce(jsonb_agg(jsonb_build_object('round_id',id,'round_no',round_no,'status','crashed',
   'crash_at',crash_at,'server_seed_hash',server_seed_hash,'created_at',starts_at) order by round_no desc),'[]'::jsonb)
 into v_result from (select * from public.klsbet_game_rounds where game='aviator'
  and starts_at+(ln(crash_at::double precision)/0.115::double precision)*interval '1 second'<=now()
  order by round_no desc limit greatest(1,least(coalesce(p_limit,30),100))) r;
 return v_result;
end;
$function$;
create or replace function public.klsbet_aviator_get_proof(p_round_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $function$
declare r public.klsbet_game_rounds%rowtype; v_revealed boolean;
begin
 select * into r from public.klsbet_game_rounds where id=p_round_id and game='aviator';
 if not found then return jsonb_build_object('available',false,'message','Preuve introuvable.'); end if;
 v_revealed := now() >= r.starts_at+(ln(r.crash_at::double precision)/0.115::double precision)*interval '1 second';
 return jsonb_build_object('available',true,'revealed',v_revealed,'round_id',r.id,'round_no',r.round_no,
  'server_seed_hash',r.server_seed_hash,'client_seed',r.client_seed,'nonce',r.nonce,
  'server_seed',case when v_revealed then r.server_seed else null end,
  'crash_at',case when v_revealed then r.crash_at else null end);
end;
$function$;
create or replace function public.klsbet_aviator_public_history(p_round_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $function$
declare v_result jsonb;
begin
 select jsonb_build_object('current',count(*),'previous',coalesce(jsonb_agg(jsonb_build_object('slot',slot,'stake',stake,'status',status,'payout',payout)),'[]'::jsonb))
 into v_result from public.klsbet_game_bets where game='aviator' and round_id=p_round_id;
 return v_result;
end;
$function$;
create or replace function public.klsbet_aviator_round_stats(p_round_id uuid) returns jsonb
language sql security definer set search_path = '' as $$
 select jsonb_build_object('participants',count(distinct user_id),
  'active_participants',count(distinct user_id) filter(where status='active'),
  'total_stake',coalesce(sum(stake),0),'total_payout',coalesce(sum(payout),0))
 from public.klsbet_game_bets where game='aviator' and round_id=p_round_id;
$$;

-- No direct table access. All game actions go through authenticated RPCs.
revoke all on function public.klsbet_game_crash_from_seed(text,text,bigint) from public,anon,authenticated;
revoke all on function public.klsbet_game_rate(text) from public,anon,authenticated;
revoke all on function public.klsbet_game_ensure_round(text) from public,anon,authenticated;
revoke all on function public.klsbet_game_place_bet(text,text,bigint) from public,anon,authenticated;
revoke all on function public.klsbet_game_cashout(text,uuid,numeric) from public,anon,authenticated;
revoke all on function public.klsbet_game_live(text) from public,anon,authenticated;
revoke all on function public.klsbet_aviator_state(), public.klsbet_jetx_live(),
 public.klsbet_aviator_place_bet(text,integer), public.klsbet_jetx_place_bet(integer),
 public.klsbet_aviator_cashout(uuid), public.klsbet_jetx_cashout(uuid,numeric),
 public.klsbet_aviator_my_bets(integer), public.klsbet_jetx_my_bets(integer),
 public.klsbet_jetx_my_active_bet(), public.klsbet_jetx_bets(text), public.klsbet_jetx_activity(),
 public.klsbet_aviator_list_proofs(integer), public.klsbet_aviator_get_proof(uuid),
 public.klsbet_aviator_public_history(uuid), public.klsbet_aviator_round_stats(uuid)
 from public, anon;
grant execute on function public.klsbet_aviator_state(), public.klsbet_jetx_live(),
 public.klsbet_aviator_place_bet(text,integer), public.klsbet_jetx_place_bet(integer),
 public.klsbet_aviator_cashout(uuid), public.klsbet_jetx_cashout(uuid,numeric),
 public.klsbet_aviator_my_bets(integer), public.klsbet_jetx_my_bets(integer),
 public.klsbet_jetx_my_active_bet(), public.klsbet_jetx_bets(text), public.klsbet_jetx_activity(),
 public.klsbet_aviator_list_proofs(integer), public.klsbet_aviator_get_proof(uuid),
 public.klsbet_aviator_public_history(uuid), public.klsbet_aviator_round_stats(uuid)
 to authenticated;
