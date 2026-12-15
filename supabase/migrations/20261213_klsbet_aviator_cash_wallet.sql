-- Aviator: serveur autoritaire et portefeuille cash_wallets uniquement.
create table if not exists public.klsbet_aviator_rounds (
  id uuid primary key default gen_random_uuid(),
  round_no bigint generated always as identity,
  starts_at timestamptz not null,
  crash_at numeric(12,2) not null check (crash_at >= 1 and crash_at <= 1000),
  status text not null default 'waiting' check (status in ('waiting','flying','crashed')),
  created_at timestamptz not null default now(),
  crashed_at timestamptz
);
create table if not exists public.klsbet_aviator_bets (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references public.klsbet_aviator_rounds(id),
  user_id uuid not null references auth.users(id),
  slot text not null check (slot in ('one','two')),
  stake bigint not null check (stake between 100 and 10000),
  payout bigint not null default 0,
  cashout_multiplier numeric(12,2),
  status text not null default 'active' check (status in ('active','cashed_out','lost')),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique(round_id,user_id,slot)
);
create index if not exists klsbet_aviator_bets_user_idx on public.klsbet_aviator_bets(user_id,created_at desc);
create index if not exists klsbet_aviator_rounds_created_idx on public.klsbet_aviator_rounds(created_at desc);
alter table public.klsbet_aviator_rounds enable row level security;
alter table public.klsbet_aviator_bets enable row level security;
revoke all on public.klsbet_aviator_rounds, public.klsbet_aviator_bets from anon, authenticated;

create or replace function public.klsbet_aviator_state()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_round public.klsbet_aviator_rounds; v_now timestamptz := clock_timestamp(); v_bets jsonb;
begin
 if auth.uid() is null then raise exception 'Connexion requise.'; end if;
 if not exists(select 1 from public.profiles where user_id=auth.uid() and is_suspended=false) then raise exception 'Compte suspendu ou profil introuvable.'; end if;
 perform pg_advisory_xact_lock(hashtext('klsbet-aviator-global-round'));
 select * into v_round from public.klsbet_aviator_rounds order by round_no desc limit 1 for update;
 if not found or (v_round.status='crashed' and v_now > v_round.crashed_at + interval '3 seconds') then
   insert into public.klsbet_aviator_rounds(starts_at,crash_at,status)
   values(v_now + interval '5 seconds', greatest(1.01, least(1000, floor((0.99/(1-random()))*100)/100)), 'waiting')
   returning * into v_round;
 end if;
 if v_round.status <> 'crashed' and v_now >= v_round.starts_at + make_interval(secs => ln(v_round.crash_at::double precision)/0.115) then
   update public.klsbet_aviator_rounds set status='crashed',crashed_at=v_now where id=v_round.id returning * into v_round;
   update public.klsbet_aviator_bets set status='lost',settled_at=v_now where round_id=v_round.id and status='active';
 end if;
 if v_round.status='waiting' and v_now >= v_round.starts_at then
   update public.klsbet_aviator_rounds set status='flying' where id=v_round.id returning * into v_round;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('slot',slot,'id',id,'stake',stake,'status',status,'payout',payout,'cashout_multiplier',cashout_multiplier)), '[]'::jsonb)
 into v_bets from public.klsbet_aviator_bets where round_id=v_round.id and user_id=auth.uid();
 return jsonb_build_object('round_id',v_round.id,'round_no',v_round.round_no,'starts_at',v_round.starts_at,'status',v_round.status,
   'crash_at',case when v_round.status='crashed' then v_round.crash_at else null end,
   'crashed_at',v_round.crashed_at,'bets',v_bets);
end; $$;

create or replace function public.klsbet_aviator_place_bet(p_slot text,p_stake bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_round public.klsbet_aviator_rounds; v_balance bigint; v_bet public.klsbet_aviator_bets;
begin
 if v_uid is null then raise exception 'Connexion requise.'; end if;
 if not exists(select 1 from public.profiles where user_id=v_uid and is_suspended=false) then raise exception 'Compte suspendu ou profil introuvable.'; end if;
 if p_slot not in ('one','two') or p_stake is null or p_stake < 100 or p_stake > 10000 then raise exception 'Mise invalide (100 à 10 000 MGA).'; end if;
 perform pg_advisory_xact_lock(hashtext('klsbet-aviator-global-round'));
 select * into v_round from public.klsbet_aviator_rounds order by round_no desc limit 1 for update;
 if not found or v_round.status <> 'waiting' or clock_timestamp() >= v_round.starts_at then raise exception 'Les mises sont fermées pour ce tour.'; end if;
 if exists(select 1 from public.klsbet_aviator_bets where round_id=v_round.id and user_id=v_uid and slot=p_slot) then raise exception 'Une mise existe déjà pour cet emplacement.'; end if;
 select balance into v_balance from public.cash_wallets where user_id=v_uid for update;
 if coalesce(v_balance,0) < p_stake then raise exception 'Solde insuffisant. Faites un dépôt puis attendez sa validation.'; end if;
 update public.cash_wallets set balance=balance-p_stake,updated_at=now() where user_id=v_uid;
 insert into public.klsbet_aviator_bets(round_id,user_id,slot,stake) values(v_round.id,v_uid,p_slot,p_stake) returning * into v_bet;
 return jsonb_build_object('id',v_bet.id,'slot',v_bet.slot,'stake',v_bet.stake,'balance',v_balance-p_stake,'status',v_bet.status);
end; $$;

create or replace function public.klsbet_aviator_cashout(p_bet_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_bet public.klsbet_aviator_bets; v_round public.klsbet_aviator_rounds; v_now timestamptz := clock_timestamp(); v_mult numeric(12,2); v_pay bigint; v_balance bigint;
begin
 if v_uid is null then raise exception 'Connexion requise.'; end if;
 if not exists(select 1 from public.profiles where user_id=v_uid and is_suspended=false) then raise exception 'Compte suspendu ou profil introuvable.'; end if;
 select * into v_bet from public.klsbet_aviator_bets where id=p_bet_id and user_id=v_uid;
 if not found then raise exception 'Mise introuvable ou déjà réglée.'; end if;
 select * into v_round from public.klsbet_aviator_rounds where id=v_bet.round_id for update;
 select * into v_bet from public.klsbet_aviator_bets where id=p_bet_id and user_id=v_uid for update;
 if not found or v_bet.status <> 'active' then raise exception 'Mise introuvable ou déjà réglée.'; end if;
 if v_round.status='crashed' or v_now >= v_round.starts_at + make_interval(secs => ln(v_round.crash_at::double precision)/0.115) then
   update public.klsbet_aviator_rounds set status='crashed',crashed_at=coalesce(crashed_at,v_now) where id=v_round.id;
   update public.klsbet_aviator_bets set status='lost',settled_at=v_now where id=v_bet.id;
   raise exception 'Trop tard : le vol est déjà terminé.';
 end if;
 if v_now < v_round.starts_at then raise exception 'Le vol n’a pas encore commencé.'; end if;
 v_mult := least(1000, floor(exp(extract(epoch from (v_now-v_round.starts_at))*0.115)*100)/100);
 if v_mult >= v_round.crash_at then raise exception 'Trop tard : le vol est déjà terminé.'; end if;
 v_pay := floor(v_bet.stake*v_mult);
 update public.klsbet_aviator_bets set status='cashed_out',payout=v_pay,cashout_multiplier=v_mult,settled_at=v_now where id=v_bet.id;
 update public.cash_wallets set balance=balance+v_pay,updated_at=now() where user_id=v_uid returning balance into v_balance;
 return jsonb_build_object('payout',v_pay,'multiplier',v_mult,'balance',v_balance,'bet_id',v_bet.id);
end; $$;

revoke all on function public.klsbet_aviator_state() from public,anon;
revoke all on function public.klsbet_aviator_place_bet(text,bigint) from public,anon;
revoke all on function public.klsbet_aviator_cashout(uuid) from public,anon;
grant execute on function public.klsbet_aviator_state() to authenticated;
grant execute on function public.klsbet_aviator_place_bet(text,bigint) to authenticated;
grant execute on function public.klsbet_aviator_cashout(uuid) to authenticated;
