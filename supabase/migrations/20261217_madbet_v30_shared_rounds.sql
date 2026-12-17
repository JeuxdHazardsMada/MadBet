-- MadBet v2.4.30 — tours partagés par jeu (SkyMe MG, OriZ MG, ProteX, SpliX MG)
-- Migration additive. N'altère ni Auth, ni dépôts/retraits, ni cash_wallets, ni JetAv/AviaD.
-- Chaque jeu possède un tour global; chaque joueur peut placer jusqu'à deux mises par tour.
begin;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.madbet_v30_shared_rounds (
  id uuid primary key default gen_random_uuid(),
  game text not null check (game in ('skyme','oriz','protex','splix')),
  round_no bigint not null,
  phase text not null default 'betting' check (phase in ('betting','running','crashed','finished')),
  seed text not null,
  seed_hash text not null,
  crash_multiplier numeric(12,2) not null,
  bet_opened_at timestamptz not null default now(),
  betting_ends_at timestamptz not null,
  started_at timestamptz,
  crashed_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now(),
  unique(game, round_no)
);
create unique index if not exists madbet_v30_one_live_round_per_game
  on public.madbet_v30_shared_rounds(game) where phase in ('betting','running','crashed');
create index if not exists madbet_v30_rounds_recent on public.madbet_v30_shared_rounds(game,round_no desc);

create table if not exists public.madbet_v30_shared_bets (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.madbet_v30_shared_rounds(id) on delete cascade,
  game text not null check (game in ('skyme','oriz','protex','splix')),
  user_id uuid not null references auth.users(id) on delete cascade,
  slot smallint not null check (slot in (1,2)),
  stake bigint not null check (stake between 1000 and 100000),
  status text not null default 'pending' check (status in ('pending','cashed_out','lost')),
  cashout_multiplier numeric(12,2),
  payout bigint not null default 0 check (payout>=0),
  placed_at timestamptz not null default now(),
  cashed_out_at timestamptz,
  unique(round_id,user_id,slot)
);
create index if not exists madbet_v30_bets_round on public.madbet_v30_shared_bets(round_id,status);
create index if not exists madbet_v30_bets_user on public.madbet_v30_shared_bets(user_id,placed_at desc);
alter table public.madbet_v30_shared_rounds enable row level security;
alter table public.madbet_v30_shared_bets enable row level security;
revoke all on public.madbet_v30_shared_rounds from anon,authenticated;
revoke all on public.madbet_v30_shared_bets from anon,authenticated;

create or replace function public.madbet_v30_crash_point(p_seed text)
returns numeric language plpgsql immutable security definer set search_path='' as $f$
declare v bytea; v_u numeric; v_point numeric;
begin
  v:=extensions.digest(convert_to(p_seed,'UTF8'),'sha256');
  v_u:=((get_byte(v,0)::numeric*16777216)+(get_byte(v,1)::numeric*65536)+(get_byte(v,2)::numeric*256)+get_byte(v,3)::numeric)/4294967296;
  if v_u < 0.01 then return 1.00; end if;
  v_point:=floor((0.99/(1-v_u))*100)/100;
  return greatest(1.00,least(1000.00,v_point));
end;$f$;

create or replace function public.madbet_v30_rate(p_game text)
returns numeric language sql immutable set search_path='' as $f$
 select case p_game when 'skyme' then 0.105::numeric when 'oriz' then 0.095::numeric when 'protex' then 0.115::numeric when 'splix' then 0.125::numeric else 0.10::numeric end;
$f$;

-- Retourne et fait avancer l'état commun. Appelée périodiquement par chaque client.
create or replace function public.madbet_v30_state(p_game text)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare v_uid uuid:=auth.uid(); v_r public.madbet_v30_shared_rounds%rowtype; v_now timestamptz:=clock_timestamp(); v_mult numeric(12,2); v_own jsonb; v_feed jsonb; v_hist jsonb; v_round_id uuid;
begin
 if v_uid is null then raise exception 'Authentification requise.'; end if;
 if p_game not in ('skyme','oriz','protex','splix') then raise exception 'Jeu invalide.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('madbet-v30-round:'||p_game,0));
 select * into v_r from public.madbet_v30_shared_rounds where game=p_game and phase in ('betting','running','crashed') order by round_no desc limit 1 for update;
 if not found then
   insert into public.madbet_v30_shared_rounds(game,round_no,seed,seed_hash,crash_multiplier,betting_ends_at)
   select p_game,coalesce(max(round_no),0)+1,encode(extensions.gen_random_bytes(32),'hex'),'',1, v_now+interval '8 seconds'
   from public.madbet_v30_shared_rounds where game=p_game returning * into v_r;
   update public.madbet_v30_shared_rounds set seed_hash=encode(extensions.digest(convert_to(v_r.seed,'UTF8'),'sha256'),'hex'),crash_multiplier=public.madbet_v30_crash_point(v_r.seed) where id=v_r.id returning * into v_r;
 end if;
 if v_r.phase='betting' and v_now>=v_r.betting_ends_at then
   update public.madbet_v30_shared_rounds set phase='running',started_at=v_r.betting_ends_at where id=v_r.id returning * into v_r;
 end if;
 if v_r.phase='running' and v_now>=v_r.started_at+(ln(v_r.crash_multiplier::double precision)/public.madbet_v30_rate(p_game)::double precision)*interval '1 second' then
   update public.madbet_v30_shared_rounds set phase='crashed',crashed_at=v_now where id=v_r.id returning * into v_r;
   update public.madbet_v30_shared_bets set status='lost' where round_id=v_r.id and status='pending';
 end if;
 if v_r.phase='crashed' and v_now>=v_r.crashed_at+interval '5 seconds' then
   update public.madbet_v30_shared_rounds set phase='finished',finished_at=v_now where id=v_r.id;
   v_r:=null;
   insert into public.madbet_v30_shared_rounds(game,round_no,seed,seed_hash,crash_multiplier,betting_ends_at)
   select p_game,coalesce(max(round_no),0)+1,encode(extensions.gen_random_bytes(32),'hex'),'',1,v_now+interval '8 seconds'
   from public.madbet_v30_shared_rounds where game=p_game returning * into v_r;
   update public.madbet_v30_shared_rounds set seed_hash=encode(extensions.digest(convert_to(v_r.seed,'UTF8'),'sha256'),'hex'),crash_multiplier=public.madbet_v30_crash_point(v_r.seed) where id=v_r.id returning * into v_r;
 end if;
 if v_r.phase='running' then
   v_mult:=least(v_r.crash_multiplier,floor(exp(greatest(0,extract(epoch from (v_now-v_r.started_at)))*public.madbet_v30_rate(p_game))::numeric*100)/100);
 else v_mult:=1.00; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'slot',b.slot,'stake',b.stake,'status',b.status,'cashout_multiplier',b.cashout_multiplier,'payout',b.payout) order by b.slot),'[]'::jsonb)
 into v_own from public.madbet_v30_shared_bets b where b.round_id=v_r.id and b.user_id=v_uid;
 select coalesce(jsonb_agg(jsonb_build_object('stake',b.stake,'status',b.status,'slot',b.slot) order by b.placed_at desc),'[]'::jsonb)
 into v_feed from (select * from public.madbet_v30_shared_bets where round_id=v_r.id order by placed_at desc limit 40) b;
 select coalesce(jsonb_agg(jsonb_build_object('round_no',h.round_no,'crash_multiplier',h.crash_multiplier,'seed_hash',h.seed_hash,'seed',h.seed,'finished_at',h.finished_at) order by h.round_no desc),'[]'::jsonb)
 into v_hist from (select * from public.madbet_v30_shared_rounds where game=p_game and phase='finished' order by round_no desc limit 30) h;
 return jsonb_build_object('game',p_game,'round_id',v_r.id,'round_no',v_r.round_no,'phase',v_r.phase,'server_now',v_now,
  'betting_ends_at',v_r.betting_ends_at,'started_at',v_r.started_at,'multiplier',v_mult,
  'seed_hash',v_r.seed_hash,'crash_multiplier',case when v_r.phase in ('crashed','finished') then v_r.crash_multiplier else null end,
  'server_seed',case when v_r.phase in ('crashed','finished') then v_r.seed else null end,
  'own_bets',v_own,'live_bets',v_feed,'history',v_hist);
end;$f$;

create or replace function public.madbet_v30_place_bet(p_game text,p_slot smallint,p_stake bigint)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare v_uid uuid:=auth.uid(); v_r public.madbet_v30_shared_rounds%rowtype; v_balance bigint; v_b public.madbet_v30_shared_bets%rowtype;
begin
 if v_uid is null then raise exception 'Authentification requise.'; end if;
 if p_game not in ('skyme','oriz','protex','splix') or p_slot not in (1,2) then raise exception 'Paramètres invalides.'; end if;
 if p_stake<1000 or p_stake>100000 then raise exception 'Mise autorisée : 1 000 à 100 000 MGA.'; end if;
 if not exists(select 1 from public.profiles p where p.user_id=v_uid and coalesce(p.is_suspended,false)=false) then raise exception 'Compte introuvable ou suspendu.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('madbet-v30-round:'||p_game,0));
 select * into v_r from public.madbet_v30_shared_rounds where game=p_game and phase='betting' and clock_timestamp()<betting_ends_at order by round_no desc limit 1 for update;
 if not found then raise exception 'Les paris sont fermés pour ce tour.'; end if;
 if exists(select 1 from public.madbet_v30_shared_bets where round_id=v_r.id and user_id=v_uid and slot=p_slot) then raise exception 'Mise déjà placée sur cet emplacement.'; end if;
 insert into public.cash_wallets(user_id,balance) values(v_uid,0) on conflict(user_id) do nothing;
 select balance into v_balance from public.cash_wallets where user_id=v_uid for update;
 if v_balance<p_stake then raise exception 'Solde MGA insuffisant.'; end if;
 update public.cash_wallets set balance=balance-p_stake,updated_at=now() where user_id=v_uid;
 insert into public.madbet_v30_shared_bets(round_id,game,user_id,slot,stake) values(v_r.id,p_game,v_uid,p_slot,p_stake) returning * into v_b;
 select balance into v_balance from public.cash_wallets where user_id=v_uid;
 return jsonb_build_object('success',true,'bet_id',v_b.id,'round_id',v_r.id,'round_no',v_r.round_no,'slot',p_slot,'stake',p_stake,'balance',v_balance);
end;$f$;

create or replace function public.madbet_v30_cashout(p_bet_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare v_uid uuid:=auth.uid(); v_b public.madbet_v30_shared_bets%rowtype; v_r public.madbet_v30_shared_rounds%rowtype; v_round_id uuid; v_now timestamptz:=clock_timestamp(); v_mult numeric(12,2); v_pay bigint; v_balance bigint;
begin
 if v_uid is null then raise exception 'Authentification requise.'; end if;
 select round_id into v_round_id from public.madbet_v30_shared_bets where id=p_bet_id and user_id=v_uid;
 if not found then raise exception 'Mise introuvable ou déjà réglée.'; end if;
 select * into v_r from public.madbet_v30_shared_rounds where id=v_round_id for update;
 select * into v_b from public.madbet_v30_shared_bets where id=p_bet_id and user_id=v_uid for update;
 if not found or v_b.status<>'pending' then raise exception 'Mise introuvable ou déjà réglée.'; end if;
 if v_r.phase<>'running' or v_now>=v_r.started_at+(ln(v_r.crash_multiplier::double precision)/public.madbet_v30_rate(v_r.game)::double precision)*interval '1 second' then
   update public.madbet_v30_shared_bets set status='lost' where id=v_b.id;
   return jsonb_build_object('success',true,'lost',true,'payout',0,'message','Le tour est terminé.');
 end if;
 v_mult:=least(v_r.crash_multiplier,floor(exp(greatest(0,extract(epoch from (v_now-v_r.started_at)))*public.madbet_v30_rate(v_r.game))::numeric*100)/100);
 v_pay:=least(10000000::bigint,floor(v_b.stake*v_mult)::bigint);
 update public.madbet_v30_shared_bets set status='cashed_out',cashout_multiplier=v_mult,payout=v_pay,cashed_out_at=v_now where id=v_b.id;
 update public.cash_wallets set balance=balance+v_pay,updated_at=now() where user_id=v_uid returning balance into v_balance;
 return jsonb_build_object('success',true,'lost',false,'multiplier',v_mult,'payout',v_pay,'balance',v_balance,'round_no',v_r.round_no);
end;$f$;

create or replace function public.madbet_v30_my_history(p_game text,p_limit integer default 30)
returns jsonb language sql stable security definer set search_path='' as $f$
 select coalesce(jsonb_agg(jsonb_build_object('bet_id',b.id,'round_no',r.round_no,'slot',b.slot,'stake',b.stake,'status',b.status,'multiplier',coalesce(b.cashout_multiplier,r.crash_multiplier),'payout',b.payout,'placed_at',b.placed_at,'seed_hash',r.seed_hash,'server_seed',case when r.phase='finished' then r.seed else null end,'seed_nonce',r.round_no) order by b.placed_at desc),'[]'::jsonb)
 from (select * from public.madbet_v30_shared_bets where user_id=auth.uid() and game=p_game order by placed_at desc limit greatest(1,least(coalesce(p_limit,30),30))) b
 join public.madbet_v30_shared_rounds r on r.id=b.round_id;
$f$;

revoke all on function public.madbet_v30_crash_point(text) from public,anon,authenticated;
revoke all on function public.madbet_v30_rate(text) from public,anon,authenticated;
revoke all on function public.madbet_v30_state(text) from public,anon;
revoke all on function public.madbet_v30_place_bet(text,smallint,bigint) from public,anon;
revoke all on function public.madbet_v30_cashout(uuid) from public,anon;
revoke all on function public.madbet_v30_my_history(text,integer) from public,anon;
grant execute on function public.madbet_v30_state(text) to authenticated;
grant execute on function public.madbet_v30_place_bet(text,smallint,bigint) to authenticated;
grant execute on function public.madbet_v30_cashout(uuid) to authenticated;
grant execute on function public.madbet_v30_my_history(text,integer) to authenticated;
commit;
