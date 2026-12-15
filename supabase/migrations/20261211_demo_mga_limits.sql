-- Migration DEMO only. Run once in Supabase SQL Editor for an existing database.
-- Existing wallets are reset to the demo starter balance only if they still have
-- the original untouched 100000 starter balance; user-earned demo balances remain.
alter table public.demo_wallets alter column balance set default 10000;
update public.demo_wallets set balance=10000, updated_at=now() where balance=100000;
alter table public.demo_bets drop constraint if exists demo_bets_stake_check;
alter table public.demo_bets add constraint demo_bets_stake_check check (stake between 400 and 500000);
create or replace function public.klsbet_new_user_wallet()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.demo_wallets(user_id,balance) values(new.id,10000)
  on conflict(user_id) do nothing;
  return new;
end;
$$;
create or replace function public.klsbet_play_demo_round(p_stake integer, p_cashout_at numeric default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid(); v_balance integer; v_crash numeric(8,2);
  v_won boolean; v_payout integer := 0; v_new_balance integer; v_bet public.demo_bets;
begin
  if v_user is null then raise exception 'Authentification requise.'; end if;
  if p_stake is null or p_stake < 400 or p_stake > 500000 then
    raise exception 'Mise démo : 400 à 500 000 MGA.';
  end if;
  if p_cashout_at is not null and (p_cashout_at < 1 or p_cashout_at > 1000) then
    raise exception 'Valeur cashout invalide.';
  end if;
  insert into public.demo_wallets(user_id,balance) values(v_user,10000) on conflict(user_id) do nothing;
  select balance into v_balance from public.demo_wallets where user_id=v_user for update;
  if v_balance < p_stake then raise exception 'Solde démo insuffisant.'; end if;
  -- Simulation non certifiée : pas de connexion au jeu officiel Aviator.
  v_crash := round((1 + random()*7)::numeric,2);
  v_won := p_cashout_at is not null and p_cashout_at < v_crash;
  if v_won then v_payout := floor(p_stake*p_cashout_at)::integer; end if;
  v_new_balance := v_balance-p_stake+v_payout;
  update public.demo_wallets set balance=v_new_balance,updated_at=now() where user_id=v_user;
  insert into public.demo_bets(user_id,stake,crash_at,cashout_at,payout,status)
    values(v_user,p_stake,v_crash,case when v_won then p_cashout_at else null end,v_payout,case when v_won then 'WON' else 'LOST' end)
    returning * into v_bet;
  return jsonb_build_object('balance',v_new_balance,'bet',jsonb_build_object(
    'id',v_bet.id,'stake',v_bet.stake,'crash_at',v_bet.crash_at,'cashout_at',v_bet.cashout_at,
    'payout',v_bet.payout,'status',v_bet.status,'created_at',v_bet.created_at));
end;
$$;
revoke all on function public.klsbet_play_demo_round(integer,numeric) from public;
grant execute on function public.klsbet_play_demo_round(integer,numeric) to authenticated;
