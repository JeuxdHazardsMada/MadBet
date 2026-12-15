-- Aviator GM : mises en attente pendant un tour en cours + limites 400..500000 MGA.
-- Les mises en attente sont débitées/réservées immédiatement, puis rattachées au prochain tour.
alter table public.klsbet_aviator_bets drop constraint if exists klsbet_aviator_bets_stake_check;
alter table public.klsbet_aviator_bets add constraint klsbet_aviator_bets_stake_check check (stake between 400 and 500000);

create table if not exists public.klsbet_aviator_pending_bets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  slot text not null check (slot in ('one','two')),
  stake bigint not null check (stake between 400 and 500000),
  created_at timestamptz not null default now(),
  unique(user_id,slot)
);
alter table public.klsbet_aviator_pending_bets enable row level security;
revoke all on public.klsbet_aviator_pending_bets from anon, authenticated;

create or replace function public.klsbet_aviator_state()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_round public.klsbet_aviator_rounds;
  v_now timestamptz := clock_timestamp();
  v_bets jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  if not exists(select 1 from public.profiles where user_id=auth.uid() and is_suspended=false) then
    raise exception 'Compte suspendu ou profil introuvable.';
  end if;
  perform pg_advisory_xact_lock(hashtext('klsbet-aviator-global-round'));
  select * into v_round from public.klsbet_aviator_rounds order by round_no desc limit 1 for update;
  if not found or (v_round.status='crashed' and v_now > v_round.crashed_at + interval '3 seconds') then
    insert into public.klsbet_aviator_rounds(starts_at,crash_at,status)
    values(v_now + interval '5 seconds', greatest(1.01, least(1000, floor((0.99/(1-random()))*100)/100)), 'waiting')
    returning * into v_round;
    -- Tous les paris en attente sont transférés dans le même prochain tour.
    insert into public.klsbet_aviator_bets(round_id,user_id,slot,stake)
      select v_round.id,p.user_id,p.slot,p.stake
      from public.klsbet_aviator_pending_bets p
      on conflict (round_id,user_id,slot) do nothing;
    delete from public.klsbet_aviator_pending_bets;
  end if;
  if v_round.status <> 'crashed' and v_now >= v_round.starts_at + make_interval(secs => ln(v_round.crash_at::double precision)/0.115) then
    update public.klsbet_aviator_rounds set status='crashed',crashed_at=v_now where id=v_round.id returning * into v_round;
    update public.klsbet_aviator_bets set status='lost',settled_at=v_now where round_id=v_round.id and status='active';
  end if;
  if v_round.status='waiting' and v_now >= v_round.starts_at then
    update public.klsbet_aviator_rounds set status='flying' where id=v_round.id returning * into v_round;
  end if;
  select coalesce(jsonb_agg(x.bet_json), '[]'::jsonb) into v_bets from (
    select jsonb_build_object('slot',b.slot,'id',b.id,'stake',b.stake,'status',b.status,'payout',b.payout,'cashout_multiplier',b.cashout_multiplier) as bet_json
      from public.klsbet_aviator_bets b where b.round_id=v_round.id and b.user_id=auth.uid()
    union all
    select jsonb_build_object('slot',p.slot,'id',p.id,'stake',p.stake,'status','pending','payout',0,'cashout_multiplier',null,'queued',true)
      from public.klsbet_aviator_pending_bets p where p.user_id=auth.uid()
  ) x;
  return jsonb_build_object('round_id',v_round.id,'round_no',v_round.round_no,'starts_at',v_round.starts_at,'status',v_round.status,
    'crash_at',case when v_round.status='crashed' then v_round.crash_at else null end,
    'crashed_at',v_round.crashed_at,'bets',v_bets);
end; $$;

create or replace function public.klsbet_aviator_place_bet(p_slot text,p_stake bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_round public.klsbet_aviator_rounds;
  v_balance bigint; v_bet public.klsbet_aviator_bets; v_pending public.klsbet_aviator_pending_bets;
  v_now timestamptz := clock_timestamp(); v_queued boolean := false;
begin
  if v_uid is null then raise exception 'Connexion requise.'; end if;
  if not exists(select 1 from public.profiles where user_id=v_uid and is_suspended=false) then raise exception 'Compte suspendu ou profil introuvable.'; end if;
  if p_slot not in ('one','two') or p_stake is null or p_stake < 400 or p_stake > 500000 then raise exception 'Mise invalide : 400 à 500 000 MGA.'; end if;
  perform pg_advisory_xact_lock(hashtext('klsbet-aviator-global-round'));
  select * into v_round from public.klsbet_aviator_rounds order by round_no desc limit 1 for update;
  if not found then
    insert into public.klsbet_aviator_rounds(starts_at,crash_at,status)
    values(v_now + interval '5 seconds', greatest(1.01, least(1000, floor((0.99/(1-random()))*100)/100)), 'waiting') returning * into v_round;
  end if;
  if exists(select 1 from public.klsbet_aviator_bets where round_id=v_round.id and user_id=v_uid and slot=p_slot)
     or exists(select 1 from public.klsbet_aviator_pending_bets where user_id=v_uid and slot=p_slot) then
    raise exception 'Une mise existe déjà pour cet emplacement.';
  end if;
  select balance into v_balance from public.cash_wallets where user_id=v_uid for update;
  if coalesce(v_balance,0) < p_stake then raise exception 'Solde insuffisant. Faites un dépôt puis attendez sa validation.'; end if;
  update public.cash_wallets set balance=balance-p_stake,updated_at=now() where user_id=v_uid;
  if v_round.status='waiting' and v_now < v_round.starts_at then
    insert into public.klsbet_aviator_bets(round_id,user_id,slot,stake) values(v_round.id,v_uid,p_slot,p_stake) returning * into v_bet;
    return jsonb_build_object('id',v_bet.id,'slot',v_bet.slot,'stake',v_bet.stake,'balance',v_balance-p_stake,'status',v_bet.status,'queued',false);
  else
    insert into public.klsbet_aviator_pending_bets(user_id,slot,stake) values(v_uid,p_slot,p_stake) returning * into v_pending;
    v_queued := true;
    return jsonb_build_object('id',v_pending.id,'slot',v_pending.slot,'stake',v_pending.stake,'balance',v_balance-p_stake,'status','pending','queued',v_queued);
  end if;
end; $$;

revoke all on function public.klsbet_aviator_state() from public,anon;
revoke all on function public.klsbet_aviator_place_bet(text,bigint) from public,anon;
grant execute on function public.klsbet_aviator_state() to authenticated;
grant execute on function public.klsbet_aviator_place_bet(text,bigint) to authenticated;
