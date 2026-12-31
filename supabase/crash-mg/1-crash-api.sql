begin;
create table public.mb_crash_games(
  game text primary key, label text not null, rate numeric not null check (rate>0),
  min_stake bigint not null default 1000, max_stake bigint not null default 100000,
  active boolean not null default false, check (0<min_stake and min_stake<=max_stake));
insert into public.mb_crash_games(game,label,rate) values
 ('aviad','AviaD',0.115),('jetav','JetAv',0.06),('skyme','SkyMe',0.105),('oriz','OriZ',0.095),('protex','ProteX',0.115),
 ('splix','SpliX',0.125),('rocketa','Rocketa',0.09),('balona','Balona',0.07),('helika','Helika',0.08),('kintana','Kintana',0.10);

create table public.mb_crash_rounds(
  id uuid primary key default gen_random_uuid(), game text not null references public.mb_crash_games,
  round_no bigint not null, seed text not null, seed_hash text not null, point numeric(10,2) not null,
  starts_at timestamptz not null, ends_at timestamptz not null, settled boolean not null default false,
  unique(game,round_no));
create table public.mb_crash_bets(
  id uuid primary key default gen_random_uuid(), round_id uuid not null references public.mb_crash_rounds,
  user_id uuid not null, slot int not null check (slot in (1,2)), stake bigint not null check (stake>0),
  auto_at numeric(10,2) check (auto_at>=1.01), status text not null default 'pending',
  multiplier numeric(10,2), payout bigint not null default 0, created_at timestamptz not null default now(),
  unique(round_id,user_id,slot));
alter table public.mb_crash_games enable row level security;
alter table public.mb_crash_rounds enable row level security;
alter table public.mb_crash_bets enable row level security;
revoke all on public.mb_crash_games, public.mb_crash_rounds, public.mb_crash_bets from public, anon, authenticated;

create function public.mb_crash_pay(p_bet uuid, p_mult numeric) returns void
language plpgsql security definer set search_path='' as $f$
declare b public.mb_crash_bets%rowtype;
begin
  update public.mb_crash_bets set status='won', multiplier=p_mult,
    payout=least(10000000, floor(stake*p_mult))::bigint
  where id=p_bet and status='pending' returning * into b;
  if not found then return; end if;
  update public.cash_wallets set balance=balance+b.payout, updated_at=now() where user_id=b.user_id;
  if not found then raise exception 'Portefeuille introuvable.'; end if;
end $f$;

-- Fait avancer un jeu : crée le tour, paie les auto cashout, règle le crash.
create function public.mb_crash_advance(p_game text) returns public.mb_crash_rounds
language plpgsql security definer set search_path='' as $f$
declare g public.mb_crash_games%rowtype; r public.mb_crash_rounds%rowtype; b record;
  t timestamptz; m numeric; v_seed text; d bytea; n numeric:=0; v_point numeric; v_no bigint; v_start timestamptz;
begin
  select * into g from public.mb_crash_games where game=p_game;
  if not found then raise exception 'Jeu inconnu.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mb-crash:'||p_game,0));
  t:=clock_timestamp();
  select * into r from public.mb_crash_rounds where game=p_game order by round_no desc limit 1;
  if found and not r.settled and t>=r.starts_at then
    if t>=r.ends_at then m:=r.point;
    else m:=least(r.point, floor(exp(g.rate*extract(epoch from (t-r.starts_at)))*100)/100); end if;
    for b in select id,auto_at from public.mb_crash_bets where round_id=r.id and status='pending' and auto_at<=m loop
      perform public.mb_crash_pay(b.id,b.auto_at);
    end loop;
    if t>=r.ends_at then
      update public.mb_crash_bets set status='lost' where round_id=r.id and status='pending';
      update public.mb_crash_rounds set settled=true where id=r.id returning * into r;
    end if;
  end if;
  if r.id is null or (r.settled and t>=r.ends_at+interval '5 seconds') then
    v_no:=coalesce(r.round_no,0)+1; v_start:=t+interval '8 seconds';
    v_seed:=encode(extensions.gen_random_bytes(32),'hex');
    d:=extensions.hmac(convert_to(p_game||':'||v_no,'UTF8'), decode(v_seed,'hex'),'sha256');
    for i in 0..5 loop n:=n*256+get_byte(d,i); end loop;
    v_point:=least(100000, greatest(100, div(97*281474976710656::numeric, 281474976710656::numeric-n)))/100;
    insert into public.mb_crash_rounds(game,round_no,seed,seed_hash,point,starts_at,ends_at)
    values(p_game,v_no,v_seed,encode(extensions.digest(convert_to(v_seed,'UTF8'),'sha256'),'hex'),v_point,v_start,
      v_start+(ln(v_point)/g.rate)::double precision*interval '1 second') returning * into r;
  end if;
  return r;
end $f$;

create function public.mb_crash_state(p_game text) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare r public.mb_crash_rounds%rowtype; t timestamptz; v_rate numeric; v_phase text; u uuid:=auth.uid();
begin
  if u is null then raise exception 'Authentification requise.'; end if;
  r:=public.mb_crash_advance(p_game); t:=clock_timestamp();
  select rate into v_rate from public.mb_crash_games where game=p_game;
  v_phase:=case when r.settled then 'crashed' when t<r.starts_at then 'betting' else 'running' end;
  return jsonb_build_object('game',p_game,'round_no',r.round_no,'phase',v_phase,'server_now',t,'starts_at',r.starts_at,'rate',v_rate,
    'seed_hash',r.seed_hash,'crash_point',case when r.settled then r.point end,'seed',case when r.settled then r.seed end,
    'balance',(select balance from public.cash_wallets where user_id=u),
    'my_bets',(select coalesce(jsonb_agg(to_jsonb(b)-'user_id'),'[]') from public.mb_crash_bets b where b.round_id=r.id and b.user_id=u),
    'history',(select coalesce(jsonb_agg(to_jsonb(h)),'[]') from (select round_no,point,seed,seed_hash from public.mb_crash_rounds
       where game=p_game and settled order by round_no desc limit 20) h));
end $f$;

create function public.mb_crash_bet(p_game text,p_stake bigint,p_slot int default 1,p_auto numeric default null) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare r public.mb_crash_rounds%rowtype; g public.mb_crash_games%rowtype; u uuid:=auth.uid(); v_id uuid; v_bal bigint;
begin
  if u is null then raise exception 'Authentification requise.'; end if;
  if not exists(select 1 from public.profiles where user_id=u and coalesce(is_suspended,false)=false) then
    raise exception 'Compte introuvable ou suspendu.'; end if;
  r:=public.mb_crash_advance(p_game);
  select * into g from public.mb_crash_games where game=p_game;
  if not g.active then raise exception 'Jeu désactivé.'; end if;
  if p_stake is null or p_stake<g.min_stake or p_stake>g.max_stake then
    raise exception 'Mise autorisée : % à % MGA.', g.min_stake, g.max_stake; end if;
  if clock_timestamp()>=r.starts_at then raise exception 'Les paris sont fermés.'; end if;
  update public.cash_wallets set balance=balance-p_stake, updated_at=now()
    where user_id=u and balance>=p_stake returning balance into v_bal;
  if not found then raise exception 'Solde insuffisant.'; end if;
  insert into public.mb_crash_bets(round_id,user_id,slot,stake,auto_at) values(r.id,u,p_slot,p_stake,p_auto) returning id into v_id;
  return jsonb_build_object('bet_id',v_id,'round_no',r.round_no,'balance',v_bal);
end $f$;

create function public.mb_crash_cashout(p_bet uuid) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare u uuid:=auth.uid(); v_game text; v_round uuid; r public.mb_crash_rounds%rowtype; v_rate numeric; t timestamptz; res jsonb;
begin
  select x.game,x.id into v_game,v_round from public.mb_crash_bets b join public.mb_crash_rounds x on x.id=b.round_id
   where b.id=p_bet and b.user_id=u;
  if not found then raise exception 'Mise introuvable.'; end if;
  perform public.mb_crash_advance(v_game);
  select * into r from public.mb_crash_rounds where id=v_round;
  select rate into v_rate from public.mb_crash_games where game=v_game;
  t:=clock_timestamp();
  if t<r.starts_at then raise exception 'Le tour n’a pas commencé.'; end if;
  if t<r.ends_at then
    perform public.mb_crash_pay(p_bet, least(r.point, floor(exp(v_rate*extract(epoch from (t-r.starts_at)))*100)/100));
  end if;
  select jsonb_build_object('status',case when b.status='won' then 'won' else 'lost' end,'multiplier',b.multiplier,'payout',b.payout,
    'balance',(select balance from public.cash_wallets where user_id=u)) into res from public.mb_crash_bets b where b.id=p_bet;
  return res;
end $f$;

create function public.mb_crash_tick() returns void language plpgsql security definer set search_path='' as $f$
declare g text;
begin
  for g in select game from public.mb_crash_games order by game loop perform public.mb_crash_advance(g); end loop;
end $f$;

revoke all on function public.mb_crash_pay(uuid,numeric), public.mb_crash_advance(text), public.mb_crash_state(text),
  public.mb_crash_bet(text,bigint,int,numeric), public.mb_crash_cashout(uuid), public.mb_crash_tick() from public, anon, authenticated;
grant execute on function public.mb_crash_state(text), public.mb_crash_bet(text,bigint,int,numeric), public.mb_crash_cashout(uuid) to authenticated;
grant execute on function public.mb_crash_tick() to service_role;
commit;
