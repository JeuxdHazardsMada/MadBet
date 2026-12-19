-- MadBet KenoD MG + MinoS MG — real MGA, server-authoritative and provably fair.
-- Keno: pool 1..40, draw 10, player selects 1..10. RTP target 95% before MGA rounding.
-- MinoS: 5x5, 3..10 mines. Cashout after any safe pick; 95% target return.
-- Additive migration: does not alter Auth, deposits/withdrawals, or existing game engines.
begin;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.madbet_kenod_rounds (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 selected_numbers smallint[] not null, drawn_numbers smallint[] not null,
 matches smallint not null, stake bigint not null check(stake > 0), multiplier numeric(18,8) not null,
 payout bigint not null check(payout >= 0), balance_after bigint not null,
 server_seed text not null, server_seed_hash text not null, client_seed text not null, nonce bigint not null,
 algorithm text not null default 'HMAC-SHA256-ranked-v1', created_at timestamptz not null default now()
);
create index if not exists madbet_kenod_user_recent_idx on public.madbet_kenod_rounds(user_id,created_at desc);
alter table public.madbet_kenod_rounds enable row level security;
revoke all on public.madbet_kenod_rounds from anon, authenticated;

create table if not exists public.madbet_minos_games (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 stake bigint not null check(stake > 0), mine_count smallint not null check(mine_count between 3 and 10),
 mine_cells smallint[] not null, opened_cells smallint[] not null default '{}', status text not null default 'active' check(status in ('active','won','lost')),
 multiplier numeric(18,8) not null default 1 check(multiplier >= 1), payout bigint not null default 0 check(payout >= 0),
 balance_after bigint, server_seed text not null, server_seed_hash text not null, client_seed text not null, nonce bigint not null,
 started_at timestamptz not null default now(), settled_at timestamptz
);
create index if not exists madbet_minos_user_recent_idx on public.madbet_minos_games(user_id,started_at desc);
create unique index if not exists madbet_minos_one_active_idx on public.madbet_minos_games(user_id) where status='active';
alter table public.madbet_minos_games enable row level security;
revoke all on public.madbet_minos_games from anon, authenticated;

-- Deterministic ranked shuffle: no client-side secret and no modulo-based index selection.
create or replace function public.madbet_pf_ranked_cells(p_seed text,p_client text,p_nonce bigint,p_size integer)
returns smallint[] language sql immutable security definer set search_path = '' as $fn$
 select array_agg(cell::smallint order by extensions.hmac(convert_to(p_client||':'||p_nonce::text||':'||cell::text,'UTF8'),convert_to(p_seed,'UTF8'),'sha256'),cell)
 from generate_series(1,p_size) as g(cell);
$fn$;
revoke all on function public.madbet_pf_ranked_cells(text,text,bigint,integer) from public,anon,authenticated;

-- Keno payout multiplier by exact match count. For a pick size k, each winning
-- match bucket 1..k receives equal expected-return contribution; zero matches pay 0.
create or replace function public.madbet_keno_multiplier(p_picks integer,p_matches integer)
returns numeric language plpgsql immutable set search_path = '' as $fn$
declare v_prob numeric := 1; v_i integer; v_k integer:=p_picks; v_j integer:=p_matches;
begin
 if v_k<1 or v_k>10 or v_j<1 or v_j>v_k then return 0; end if;
 -- P(exactly j matches) = C(10,j) * C(30,k-j) / C(40,k).
 for v_i in 1..v_j loop v_prob:=v_prob*((11-v_i)::numeric/v_i); end loop;
 for v_i in 1..(v_k-v_j) loop v_prob:=v_prob*((31-v_i)::numeric/v_i); end loop;
 for v_i in 1..v_k loop v_prob:=v_prob*(v_i::numeric/(41-v_i)); end loop;
 return round(0.95/(v_k*v_prob),8);
end;
$fn$;
revoke all on function public.madbet_keno_multiplier(integer,integer) from public,anon,authenticated;

create or replace function public.klsbet_keno_play(p_selected_numbers smallint[],p_stake bigint,p_client_seed text)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_uid uuid:=auth.uid(); v_balance bigint; v_after bigint; v_seed text; v_hash text; v_nonce bigint;
 v_draw smallint[]; v_matches integer; v_mult numeric; v_payout bigint; v_id uuid;
begin
 if v_uid is null then raise exception 'Authentification requise.'; end if;
 if p_stake is null or p_stake<100 or p_stake>500000 then raise exception 'Mise autorisée : 100 à 500 000 MGA.'; end if;
 if p_client_seed is null or length(p_client_seed)>128 then raise exception 'Client seed invalide.'; end if;
 if coalesce(array_length(p_selected_numbers,1),0) not between 1 and 10 or (select count(distinct x) from unnest(p_selected_numbers) x)<>array_length(p_selected_numbers,1) or exists(select 1 from unnest(p_selected_numbers) x where x<1 or x>40) then raise exception 'Choisissez 1 à 10 numéros uniques entre 1 et 40.'; end if;
 select balance into v_balance from public.cash_wallets where user_id=v_uid for update;
 if not found then raise exception 'Portefeuille MGA introuvable.'; end if;
 if v_balance<p_stake then raise exception 'Solde MGA insuffisant.'; end if;
 select coalesce(max(nonce),0)+1 into v_nonce from public.madbet_kenod_rounds where user_id=v_uid;
 v_seed:=encode(extensions.gen_random_bytes(32),'hex'); v_hash:=encode(extensions.digest(convert_to(v_seed,'UTF8'),'sha256'),'hex');
 v_draw:=(public.madbet_pf_ranked_cells(v_seed,p_client_seed,v_nonce,40))[1:10];
 select count(*) into v_matches from unnest(p_selected_numbers) n where n=any(v_draw);
 v_mult:=public.madbet_keno_multiplier(array_length(p_selected_numbers,1),v_matches);
 v_payout:=floor(p_stake*v_mult)::bigint;
 update public.cash_wallets set balance=balance-p_stake+v_payout,updated_at=now() where user_id=v_uid returning balance into v_after;
 insert into public.madbet_kenod_rounds(user_id,selected_numbers,drawn_numbers,matches,stake,multiplier,payout,balance_after,server_seed,server_seed_hash,client_seed,nonce)
 values(v_uid,p_selected_numbers,v_draw,v_matches,p_stake,v_mult,v_payout,v_after,v_seed,v_hash,p_client_seed,v_nonce) returning id into v_id;
 return jsonb_build_object('id',v_id,'matches',v_matches,'drawn_numbers',v_draw,'multiplier',v_mult,'payout',v_payout,'balance',v_after,'balance_after',v_after,'server_seed',v_seed,'server_seed_hash',v_hash,'client_seed',p_client_seed,'nonce',v_nonce,'algorithm','HMAC-SHA256-ranked-v1');
end;
$fn$;

create or replace function public.klsbet_keno_history(p_limit integer default 10,p_offset integer default 0)
returns setof jsonb language sql stable security definer set search_path = '' as $fn$
 select to_jsonb(r) from (select id,selected_numbers,drawn_numbers,matches,stake,multiplier,payout,balance_after,server_seed,server_seed_hash,client_seed,nonce,algorithm,created_at from public.madbet_kenod_rounds where user_id=auth.uid() order by created_at desc limit greatest(1,least(coalesce(p_limit,10),50)) offset greatest(0,coalesce(p_offset,0))) r;
$fn$;
create or replace function public.klsbet_keno_analytics(p_days integer default 30)
returns jsonb language sql stable security definer set search_path = '' as $fn$
 select jsonb_build_object('total_games',count(*),'total_stake',coalesce(sum(stake),0),'total_payout',coalesce(sum(payout),0),'net_result',coalesce(sum(stake-payout),0),'frequencies',(select coalesce(jsonb_agg(jsonb_build_object('number',n,'appearances',c) order by n),'[]'::jsonb) from (select x as n,count(*) as c from public.madbet_kenod_rounds r cross join lateral unnest(r.drawn_numbers) x where r.user_id=auth.uid() and r.created_at>=now()-make_interval(days=>greatest(1,least(coalesce(p_days,30),365))) group by x) f))
 from public.madbet_kenod_rounds where user_id=auth.uid() and created_at>=now()-make_interval(days=>greatest(1,least(coalesce(p_days,30),365)));
$fn$;

create or replace function public.klsbet_minos_start(p_stake bigint,p_mine_count integer,p_client_seed text)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_uid uuid:=auth.uid(); v_balance bigint; v_after bigint; v_seed text; v_hash text; v_nonce bigint; v_mines smallint[]; v_id uuid;
begin
 if v_uid is null then raise exception 'Authentification requise.'; end if;
 if p_stake is null or p_stake<100 or p_stake>500000 then raise exception 'Mise autorisée : 100 à 500 000 MGA.'; end if;
 if p_mine_count not between 3 and 10 then raise exception 'Choisissez entre 3 et 10 mines.'; end if;
 if p_client_seed is null or length(p_client_seed)>128 then raise exception 'Client seed invalide.'; end if;
 select balance into v_balance from public.cash_wallets where user_id=v_uid for update;
 if not found then raise exception 'Portefeuille MGA introuvable.'; end if;
 if v_balance<p_stake then raise exception 'Solde MGA insuffisant.'; end if;
 if exists(select 1 from public.madbet_minos_games where user_id=v_uid and status='active') then raise exception 'Terminez votre partie MinoS en cours.'; end if;
 select coalesce(max(nonce),0)+1 into v_nonce from public.madbet_minos_games where user_id=v_uid;
 v_seed:=encode(extensions.gen_random_bytes(32),'hex'); v_hash:=encode(extensions.digest(convert_to(v_seed,'UTF8'),'sha256'),'hex');
 v_mines:=(public.madbet_pf_ranked_cells(v_seed,p_client_seed,v_nonce,25))[1:p_mine_count];
 update public.cash_wallets set balance=balance-p_stake,updated_at=now() where user_id=v_uid returning balance into v_after;
 insert into public.madbet_minos_games(user_id,stake,mine_count,mine_cells,server_seed,server_seed_hash,client_seed,nonce,balance_after)
 values(v_uid,p_stake,p_mine_count,v_mines,v_seed,v_hash,p_client_seed,v_nonce,v_after) returning id into v_id;
 return jsonb_build_object('game_id',v_id,'server_seed_hash',v_hash,'balance',v_after,'mine_count',p_mine_count,'opened_cells','[]'::jsonb,'multiplier',1);
end;
$fn$;

create or replace function public.klsbet_minos_pick(p_game_id uuid,p_cell integer)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_uid uuid:=auth.uid(); g public.madbet_minos_games%rowtype; v_mult numeric; v_after bigint;
begin
 if v_uid is null then raise exception 'Authentification requise.'; end if;
 if p_cell not between 1 and 25 then raise exception 'Case invalide.'; end if;
 select * into g from public.madbet_minos_games where id=p_game_id and user_id=v_uid for update;
 if not found or g.status<>'active' then raise exception 'Partie introuvable ou déjà terminée.'; end if;
 if p_cell=any(g.opened_cells) then raise exception 'Cette case est déjà ouverte.'; end if;
 if p_cell=any(g.mine_cells) then
  update public.madbet_minos_games set status='lost',payout=0,settled_at=now() where id=g.id;
  select balance into v_after from public.cash_wallets where user_id=v_uid;
  return jsonb_build_object('hit_mine',true,'opened_cells',g.opened_cells,'mine_cells',g.mine_cells,'multiplier',g.multiplier,'payout',0,'balance',v_after,'server_seed',g.server_seed,'server_seed_hash',g.server_seed_hash,'client_seed',g.client_seed,'nonce',g.nonce);
 end if;
 g.opened_cells:=array_append(g.opened_cells,p_cell);
 v_mult:=round(0.95 / (select exp(sum(ln((25-g.mine_count-i+1)::numeric/(26-i)::numeric))) from generate_series(1,array_length(g.opened_cells,1)) i),8);
 if array_length(g.opened_cells,1)=25-g.mine_count then
  v_after:=floor(g.stake*v_mult)::bigint;
  update public.cash_wallets set balance=balance+v_after,updated_at=now() where user_id=v_uid returning balance into v_after;
  update public.madbet_minos_games set opened_cells=g.opened_cells,multiplier=v_mult,payout=floor(g.stake*v_mult)::bigint,status='won',settled_at=now(),balance_after=v_after where id=g.id;
  return jsonb_build_object('hit_mine',false,'completed',true,'opened_cells',g.opened_cells,'mine_cells',g.mine_cells,'multiplier',v_mult,'payout',floor(g.stake*v_mult)::bigint,'balance',v_after,'server_seed',g.server_seed,'server_seed_hash',g.server_seed_hash,'client_seed',g.client_seed,'nonce',g.nonce);
 end if;
 update public.madbet_minos_games set opened_cells=g.opened_cells,multiplier=v_mult where id=g.id;
 select balance into v_after from public.cash_wallets where user_id=v_uid;
 return jsonb_build_object('hit_mine',false,'completed',false,'opened_cells',g.opened_cells,'multiplier',v_mult,'potential_payout',floor(g.stake*v_mult)::bigint,'balance',v_after);
end;
$fn$;

create or replace function public.klsbet_minos_cashout(p_game_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_uid uuid:=auth.uid(); g public.madbet_minos_games%rowtype; v_pay bigint; v_after bigint;
begin
 if v_uid is null then raise exception 'Authentification requise.'; end if;
 select * into g from public.madbet_minos_games where id=p_game_id and user_id=v_uid for update;
 if not found or g.status<>'active' then raise exception 'Partie introuvable ou déjà terminée.'; end if;
 if coalesce(array_length(g.opened_cells,1),0)<1 then raise exception 'Ouvrez au moins une case avant le Cash Out.'; end if;
 v_pay:=floor(g.stake*g.multiplier)::bigint;
 update public.cash_wallets set balance=balance+v_pay,updated_at=now() where user_id=v_uid returning balance into v_after;
 update public.madbet_minos_games set status='won',payout=v_pay,settled_at=now(),balance_after=v_after where id=g.id;
 return jsonb_build_object('payout',v_pay,'balance',v_after,'multiplier',g.multiplier,'opened_cells',g.opened_cells,'mine_cells',g.mine_cells,'server_seed',g.server_seed,'server_seed_hash',g.server_seed_hash,'client_seed',g.client_seed,'nonce',g.nonce);
end;
$fn$;

create or replace function public.klsbet_minos_history(p_limit integer default 10,p_offset integer default 0)
returns setof jsonb language sql stable security definer set search_path = '' as $fn$
 select jsonb_build_object('id',g.id,'created_at',g.started_at,'mine_count',g.mine_count,'opened_count',coalesce(array_length(g.opened_cells,1),0),'opened_cells',g.opened_cells,'mine_cells',case when g.status<>'active' then g.mine_cells else '{}'::smallint[] end,'status',case when g.status='won' then 'won' when g.status='lost' then 'lost' else 'active' end,'stake',g.stake,'multiplier',g.multiplier,'payout',g.payout,'balance_after',g.balance_after,'server_seed',case when g.status<>'active' then g.server_seed else null end,'server_seed_hash',g.server_seed_hash,'client_seed',g.client_seed,'nonce',g.nonce)
 from public.madbet_minos_games g where g.user_id=auth.uid() order by g.started_at desc limit greatest(1,least(coalesce(p_limit,10),50)) offset greatest(0,coalesce(p_offset,0));
$fn$;
create or replace function public.klsbet_minos_analytics(p_days integer default 30)
returns jsonb language sql stable security definer set search_path = '' as $fn$
 select jsonb_build_object('total_games',count(*),'win_rate',coalesce(round(100.0*count(*) filter(where status='won')/nullif(count(*) filter(where status<>'active'),0),2),0),'total_stake',coalesce(sum(stake),0),'total_payout',coalesce(sum(payout),0),'net_result',coalesce(sum(stake-payout),0),'average_multiplier',coalesce(avg(multiplier) filter(where status='won'),0))
 from public.madbet_minos_games where user_id=auth.uid() and started_at>=now()-make_interval(days=>greatest(1,least(coalesce(p_days,30),365)));
$fn$;

revoke all on function public.klsbet_keno_play(smallint[],bigint,text) from public,anon;
revoke all on function public.klsbet_keno_history(integer,integer) from public,anon;
revoke all on function public.klsbet_keno_analytics(integer) from public,anon;
revoke all on function public.klsbet_minos_start(bigint,integer,text) from public,anon;
revoke all on function public.klsbet_minos_pick(uuid,integer) from public,anon;
revoke all on function public.klsbet_minos_cashout(uuid) from public,anon;
revoke all on function public.klsbet_minos_history(integer,integer) from public,anon;
revoke all on function public.klsbet_minos_analytics(integer) from public,anon;
grant execute on function public.klsbet_keno_play(smallint[],bigint,text) to authenticated;
grant execute on function public.klsbet_keno_history(integer,integer) to authenticated;
grant execute on function public.klsbet_keno_analytics(integer) to authenticated;
grant execute on function public.klsbet_minos_start(bigint,integer,text) to authenticated;
grant execute on function public.klsbet_minos_pick(uuid,integer) to authenticated;
grant execute on function public.klsbet_minos_cashout(uuid) to authenticated;
grant execute on function public.klsbet_minos_history(integer,integer) to authenticated;
grant execute on function public.klsbet_minos_analytics(integer) to authenticated;
commit;
