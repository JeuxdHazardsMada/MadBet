-- KLSBET JetX: shared rounds, weighted provably-verifiable outcomes, real MGA wallet.
create extension if not exists pgcrypto;
create table if not exists public.klsbet_jetx_rounds (
 id uuid primary key default gen_random_uuid(), round_no bigint not null unique,
 starts_at timestamptz not null, seed text not null, seed_hash text not null,
 crash_at numeric(12,2) not null check (crash_at >= 1.00 and crash_at <= 1000.00),
 status text not null default 'waiting' check(status in ('waiting','flying','crashed')),
 crashed_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.klsbet_jetx_bets (
 id uuid primary key default gen_random_uuid(), round_id uuid not null references public.klsbet_jetx_rounds(id),
 user_id uuid not null references auth.users(id), stake bigint not null check(stake between 1000 and 100000),
 status text not null default 'active' check(status in ('active','cashed_out','lost')),
 payout bigint not null default 0, cashout_multiplier numeric(12,2), created_at timestamptz not null default now(), settled_at timestamptz
);
create index if not exists klsbet_jetx_bets_round_idx on public.klsbet_jetx_bets(round_id,created_at desc);
create index if not exists klsbet_jetx_bets_user_idx on public.klsbet_jetx_bets(user_id,created_at desc);
create unique index if not exists klsbet_jetx_one_active_bet_per_round on public.klsbet_jetx_bets(round_id,user_id) where status='active';
alter table public.klsbet_jetx_rounds enable row level security;
alter table public.klsbet_jetx_bets enable row level security;
revoke all on public.klsbet_jetx_rounds, public.klsbet_jetx_bets from anon, authenticated;

-- Convert an unpredictable 256-bit seed into the four requested bands. The
-- percentages are probabilities per round, not a guarantee over short samples.
create or replace function public.klsbet_jetx_crash_from_seed(p_seed text)
returns numeric language plpgsql immutable set search_path='' as $$
declare v numeric:=0; w numeric:=0; i int; digit int; alphabet text:='0123456789abcdef';
begin
 for i in 1..13 loop
   digit:=strpos(alphabet,lower(substr(p_seed,i,1)))-1;
   if digit<0 then raise exception 'Seed hexadécimale invalide.'; end if;
   v:=v*16+digit;
   digit:=strpos(alphabet,lower(substr(p_seed,i+13,1)))-1;
   if digit<0 then raise exception 'Seed hexadécimale invalide.'; end if;
   w:=w*16+digit;
 end loop;
 v:=v/4503599627370496; w:=w/4503599627370496;
 if v < .60 then return round((1 + w*.99)::numeric,2);
 elsif v < .88 then return round((2 + w*2.99)::numeric,2);
 elsif v < .97 then return round((5 + w*4.99)::numeric,2);
 else return round((10 + w*90)::numeric,2); end if;
end; $$;

create or replace function public.klsbet_jetx_ensure_round()
returns public.klsbet_jetx_rounds language plpgsql security definer set search_path='' as $$
declare r public.klsbet_jetx_rounds; n bigint; t timestamptz:=clock_timestamp(); s text; c numeric; crash_time timestamptz;
begin
 perform pg_advisory_xact_lock(hashtext('klsbet-jetx-global-round'));
 update public.klsbet_jetx_rounds set status='crashed', crashed_at=starts_at+make_interval(secs=>ln(crash_at::double precision)/0.06)
 where status<>'crashed' and starts_at+make_interval(secs=>ln(crash_at::double precision)/0.06) <= t;
 update public.klsbet_jetx_bets b set status='lost', settled_at=coalesce(r.crashed_at,t)
 from public.klsbet_jetx_rounds r where b.round_id=r.id and b.status='active' and r.status='crashed';
 n := floor(extract(epoch from t)/90)::bigint;
 select * into r from public.klsbet_jetx_rounds where round_no=n for update;
 if not found then
   s := encode(gen_random_bytes(32),'hex'); c:=public.klsbet_jetx_crash_from_seed(s);
   insert into public.klsbet_jetx_rounds(round_no,starts_at,seed,seed_hash,crash_at,status)
   values(n,to_timestamp(n*90)+interval '5 seconds',s,encode(digest(s,'sha256'),'hex'),c,'waiting') returning * into r;
 end if;
 crash_time := r.starts_at + make_interval(secs => ln(r.crash_at::double precision)/0.06);
 if r.status <> 'crashed' and t >= crash_time then
   update public.klsbet_jetx_rounds set status='crashed',crashed_at=crash_time where id=r.id returning * into r;
   update public.klsbet_jetx_bets set status='lost',settled_at=crash_time where round_id=r.id and status='active';
 elsif r.status='waiting' and t >= r.starts_at then
   update public.klsbet_jetx_rounds set status='flying' where id=r.id returning * into r;
 end if;
 return r;
end; $$;

create or replace function public.klsbet_jetx_live()
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.klsbet_jetx_rounds; t timestamptz:=clock_timestamp(); hist jsonb; mult numeric; crash_time timestamptz; nplayers int; total bigint;
begin
 r:=public.klsbet_jetx_ensure_round();
 crash_time:=r.starts_at+make_interval(secs=>ln(r.crash_at::double precision)/0.06);
 mult:=case when t<r.starts_at then 1.00 when t>=crash_time then r.crash_at else least(r.crash_at,round(exp(extract(epoch from(t-r.starts_at))*.0005)::numeric,2)) end;
 select count(distinct user_id),coalesce(sum(stake),0) into nplayers,total from public.klsbet_jetx_bets where round_id=r.id;
 select coalesce(jsonb_agg(jsonb_build_object('no',q.round_no,'startAt',q.starts_at,'crashAt',q.crash_at,'serverSeedHash',q.seed_hash,'serverSeed',q.seed) order by q.round_no desc),'[]'::jsonb)
 into hist from (select * from public.klsbet_jetx_rounds where status='crashed' order by round_no desc limit 30) q;
 return jsonb_build_object('serverTime',t,'current',jsonb_build_object('id',r.id,'no',r.round_no,'startAt',r.starts_at,'status',r.status,'multiplier',mult,'crashAt',case when r.status='crashed' then r.crash_at else null end,'serverSeedHash',r.seed_hash,'serverSeed',case when r.status='crashed' then r.seed else null end,'elapsedMs',greatest(0,(extract(epoch from(t-r.starts_at))*1000)::bigint)),'history',hist,'players',nplayers,'totalStake',total,'distributionTarget',jsonb_build_object('1.00-1.99x',60,'2.00-4.99x',28,'5.00-9.99x',9,'10.00x+',3));
end; $$;

create or replace function public.klsbet_jetx_place_bet(p_stake bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r public.klsbet_jetx_rounds; bal bigint; b public.klsbet_jetx_bets;
begin
 if u is null then raise exception 'Connexion requise.'; end if;
 if not exists(select 1 from public.profiles where user_id=u and is_suspended=false) then raise exception 'Compte suspendu ou profil introuvable.'; end if;
 if p_stake is null or p_stake<1000 or p_stake>100000 then raise exception 'Mise invalide (1 000 à 100 000 MGA).'; end if;
 r:=public.klsbet_jetx_ensure_round();
 if r.status<>'waiting' or clock_timestamp()>=r.starts_at then raise exception 'Les mises sont fermées pour ce tour.'; end if;
 if exists(select 1 from public.klsbet_jetx_bets where round_id=r.id and user_id=u and status='active') then raise exception 'Une mise active existe déjà pour ce tour.'; end if;
 select balance into bal from public.cash_wallets where user_id=u for update;
 if coalesce(bal,0)<p_stake then raise exception 'Solde MGA insuffisant.'; end if;
 update public.cash_wallets set balance=balance-p_stake,updated_at=now() where user_id=u;
 insert into public.klsbet_jetx_bets(round_id,user_id,stake) values(r.id,u,p_stake) returning * into b;
 return jsonb_build_object('betId',b.id,'roundNo',r.round_no,'stake',p_stake,'balance',bal-p_stake,'status',b.status);
end; $$;

create or replace function public.klsbet_jetx_cashout(p_bet_id uuid,p_target numeric default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); b public.klsbet_jetx_bets; r public.klsbet_jetx_rounds; t timestamptz:=clock_timestamp(); m numeric; pay bigint; bal bigint;
begin
 if u is null then raise exception 'Connexion requise.'; end if;
 select * into b from public.klsbet_jetx_bets where id=p_bet_id and user_id=u for update;
 if not found or b.status<>'active' then raise exception 'Mise introuvable ou déjà réglée.'; end if;
 select * into r from public.klsbet_jetx_rounds where id=b.round_id for update;
 if r.status='crashed' or t>=r.starts_at+make_interval(secs=>ln(r.crash_at::double precision)/0.06) then
   update public.klsbet_jetx_bets set status='lost',settled_at=t where id=b.id;
   select balance into bal from public.cash_wallets where user_id=u;
   return jsonb_build_object('lost',true,'payout',0,'balance',coalesce(bal,0),'betId',b.id,'message','Trop tard : le tour est terminé.');
 end if;
 if t<r.starts_at then raise exception 'Le tour n’a pas commencé.'; end if;
 m:=least(r.crash_at,round(exp(extract(epoch from(t-r.starts_at))*.0005)::numeric,2));
 if p_target is not null and m<p_target then raise exception 'Le seuil auto-cashout n’est pas encore atteint.'; end if;
 if p_target is not null then m:=least(m,p_target); end if;
 pay:=floor(b.stake*m);
 update public.klsbet_jetx_bets set status='cashed_out',payout=pay,cashout_multiplier=m,settled_at=t where id=b.id;
 update public.cash_wallets set balance=balance+pay,updated_at=now() where user_id=u returning balance into bal;
 return jsonb_build_object('payout',pay,'multiplier',m,'balance',bal,'betId',b.id);
end; $$;

create or replace function public.klsbet_jetx_bets(p_filter text default 'all')
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); out_rows jsonb;
begin
 if u is null then raise exception 'Connexion requise.'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'player',coalesce(nullif(q.full_name,''),'Joueur-'||substr(replace(q.user_id::text,'-',''),1,6)),'stake',q.stake,'status',q.status,'payout',q.payout,'multiplier',q.cashout_multiplier,'round',q.round_no,'createdAt',q.created_at) order by q.created_at desc),'[]'::jsonb)
 into out_rows from (
   select b.*,r.round_no,p.full_name from public.klsbet_jetx_bets b
   join public.klsbet_jetx_rounds r on r.id=b.round_id
   left join public.profiles p on p.user_id=b.user_id
   where (p_filter='all' or (p_filter='previous' and b.status<>'active') or (p_filter='top' and b.payout>0))
     and b.created_at>now()-interval '24 hours'
   order by b.created_at desc limit 100
 ) q;
 return out_rows;
end; $$;

revoke all on function public.klsbet_jetx_ensure_round() from public,anon,authenticated;
revoke all on function public.klsbet_jetx_live() from public,anon;
revoke all on function public.klsbet_jetx_place_bet(bigint) from public,anon;
revoke all on function public.klsbet_jetx_cashout(uuid,numeric) from public,anon;
revoke all on function public.klsbet_jetx_bets(text) from public,anon;
grant execute on function public.klsbet_jetx_live() to authenticated;
grant execute on function public.klsbet_jetx_place_bet(bigint) to authenticated;
grant execute on function public.klsbet_jetx_cashout(uuid,numeric) to authenticated;
grant execute on function public.klsbet_jetx_bets(text) to authenticated;

-- Restore the authenticated player's unsettled wager after refresh/reconnect.
create or replace function public.klsbet_jetx_my_active_bet()
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); b public.klsbet_jetx_bets; r public.klsbet_jetx_rounds;
begin
 if u is null then raise exception 'Connexion requise.'; end if;
 perform public.klsbet_jetx_ensure_round();
 select * into b from public.klsbet_jetx_bets where user_id=u and status='active' order by created_at desc limit 1;
 if not found then return null; end if;
 select * into r from public.klsbet_jetx_rounds where id=b.round_id;
 if r.status='crashed' then
   update public.klsbet_jetx_bets set status='lost',settled_at=coalesce(r.crashed_at,clock_timestamp()) where id=b.id and status='active';
   return null;
 end if;
 return jsonb_build_object('id',b.id,'stake',b.stake,'round',r.round_no,'status',b.status);
end; $$;
revoke all on function public.klsbet_jetx_my_active_bet() from public,anon;
grant execute on function public.klsbet_jetx_my_active_bet() to authenticated;
