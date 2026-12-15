-- KLSBET: tables and atomic DEMO round only.
-- Run in Supabase Dashboard > SQL Editor. No real-money deposits/withdrawals/bets.

create table if not exists public.demo_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance integer not null default 10000 check (balance >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.demo_bets (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  stake integer not null check (stake between 400 and 500000),
  crash_at numeric(8,2) not null,
  cashout_at numeric(8,2),
  payout integer not null default 0 check (payout >= 0),
  status text not null check (status in ('WON','LOST')),
  created_at timestamptz not null default now()
);
create index if not exists demo_bets_user_created_idx on public.demo_bets(user_id, created_at desc);

alter table public.demo_wallets enable row level security;
alter table public.demo_bets enable row level security;

drop policy if exists "Users read own demo wallet" on public.demo_wallets;
create policy "Users read own demo wallet" on public.demo_wallets
 for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users read own demo bets" on public.demo_bets;
drop policy if exists "Users update own demo wallet" on public.demo_wallets;
drop policy if exists "Users insert own demo bets" on public.demo_bets;
create policy "Users read own demo bets" on public.demo_bets
 for select to authenticated using (auth.uid() = user_id);

-- Users cannot directly change balances or insert fabricated bet history.
revoke insert, update, delete on public.demo_wallets from anon, authenticated;
revoke insert, update, delete on public.demo_bets from anon, authenticated;
grant select on public.demo_wallets, public.demo_bets to authenticated;

create or replace function public.klsbet_new_user_wallet()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.demo_wallets(user_id, balance)
  values(new.id, 10000) on conflict(user_id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_klsbet_user_created on auth.users;
create trigger on_klsbet_user_created after insert on auth.users
 for each row execute procedure public.klsbet_new_user_wallet();

create or replace function public.klsbet_play_demo_round(p_stake integer, p_cashout_at numeric default null)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_balance integer;
  v_crash numeric(8,2);
  v_won boolean;
  v_payout integer := 0;
  v_new_balance integer;
  v_bet public.demo_bets;
begin
  if v_user is null then raise exception 'Authentification requise.'; end if;
  if p_stake is null or p_stake < 400 or p_stake > 500000 then
    raise exception 'Mise démo : 400 à 500 000 MGA.';
  end if;
  if p_cashout_at is not null and (p_cashout_at < 1 or p_cashout_at > 1000) then
    raise exception 'Valeur cashout invalide.';
  end if;

  insert into public.demo_wallets(user_id,balance) values(v_user,10000)
    on conflict(user_id) do nothing;
  select balance into v_balance from public.demo_wallets
    where user_id=v_user for update;
  if v_balance < p_stake then raise exception 'Crédit démo insuffisant.'; end if;

  -- Simulated multiplier, for demo only; not an Aviator certified RNG.
  v_crash := round((1 + random()*7)::numeric, 2);
  v_won := p_cashout_at is not null and p_cashout_at < v_crash;
  if v_won then v_payout := floor(p_stake*p_cashout_at)::integer; end if;
  v_new_balance := v_balance - p_stake + v_payout;

  update public.demo_wallets set balance=v_new_balance, updated_at=now() where user_id=v_user;
  insert into public.demo_bets(user_id,stake,crash_at,cashout_at,payout,status)
    values(v_user,p_stake,v_crash,case when v_won then p_cashout_at else null end,
      v_payout,case when v_won then 'WON' else 'LOST' end)
    returning * into v_bet;

  return jsonb_build_object(
    'balance',v_new_balance,
    'bet',jsonb_build_object('id',v_bet.id,'stake',v_bet.stake,
      'crash_at',v_bet.crash_at,'cashout_at',v_bet.cashout_at,
      'payout',v_bet.payout,'status',v_bet.status,'created_at',v_bet.created_at)
  );
end;
$$;
revoke all on function public.klsbet_play_demo_round(integer,numeric) from public;
grant execute on function public.klsbet_play_demo_round(integer,numeric) to authenticated;
