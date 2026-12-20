-- MadBet Native Wallet Integration (additive only).
-- Existing cash_wallets, cash_transactions, balances, users and prior RPCs are preserved.
-- This migration creates a separate idempotency ledger and narrowly-scoped RPCs.

begin;

create table if not exists public.madbet_native_wallet_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete restrict,
  game_code text not null check (game_code in (
    'roulette','blackjack','baccarat','plinko','dice',
    'slots_777','slots_fruit','slots_gems','lucky_wheel',
    'live_roulette','live_baccarat'
  )),
  operation text not null check (operation in ('stake_debit','payout_credit')),
  reference text not null unique,
  amount bigint not null check (amount > 0),
  balance_after bigint not null check (balance_after >= 0),
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists madbet_native_wallet_ledger_user_recent_idx
  on public.madbet_native_wallet_ledger(user_id, created_at desc);

alter table public.madbet_native_wallet_ledger enable row level security;
revoke all on public.madbet_native_wallet_ledger from public, anon, authenticated;

-- Authenticated user debit: wallet lock + balance update + ledger insert are atomic.
create or replace function public.madbet_native_wallet_debit(
  p_game_code text, p_reference text, p_amount bigint
) returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_balance bigint;
  v_existing public.madbet_native_wallet_ledger%rowtype;
begin
  if v_uid is null then raise exception 'Authentification requise.' using errcode='42501'; end if;
  if p_game_code not in ('roulette','blackjack','baccarat','plinko','dice','slots_777','slots_fruit','slots_gems','lucky_wheel','live_roulette','live_baccarat')
     or p_reference is null or p_reference !~ '^[A-Za-z0-9:_-]{8,120}$'
     or p_amount is null or p_amount <= 0 or p_amount > 1000000000 then
    raise exception 'Paramètres de débit invalides.' using errcode='22023';
  end if;

  select balance into v_balance
    from public.cash_wallets where user_id=v_uid for update;
  if not found then raise exception 'Portefeuille MGA introuvable.'; end if;

  select * into v_existing from public.madbet_native_wallet_ledger where reference=p_reference;
  if found then
    if v_existing.user_id<>v_uid or v_existing.game_code<>p_game_code
       or v_existing.operation<>'stake_debit' or v_existing.amount<>p_amount then
      raise exception 'Référence déjà utilisée avec des paramètres différents.' using errcode='23505';
    end if;
    return jsonb_build_object('success',true,'replayed',true,'reference',p_reference,
      'amount',v_existing.amount,'balance',v_existing.balance_after);
  end if;

  update public.cash_wallets
     set balance=balance-p_amount, updated_at=clock_timestamp()
   where user_id=v_uid and balance>=p_amount
   returning balance into v_balance;
  if v_balance is null then raise exception 'Solde MGA insuffisant.' using errcode='P0001'; end if;

  insert into public.madbet_native_wallet_ledger(user_id,game_code,operation,reference,amount,balance_after)
  values(v_uid,p_game_code,'stake_debit',p_reference,p_amount,v_balance);

  return jsonb_build_object('success',true,'replayed',false,'reference',p_reference,
    'amount',p_amount,'balance',v_balance);
end;
$function$;

-- Server-only payout: the service_role must call this after the game engine validates a result.
create or replace function public.madbet_native_wallet_credit(
  p_user_id uuid, p_game_code text, p_reference text, p_amount bigint
) returns jsonb
language plpgsql security definer set search_path = ''
as $function$
declare
  v_balance bigint;
  v_existing public.madbet_native_wallet_ledger%rowtype;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'Accès réservé au serveur MadBet.' using errcode='42501';
  end if;
  if p_user_id is null
     or p_game_code not in ('roulette','blackjack','baccarat','plinko','dice','slots_777','slots_fruit','slots_gems','lucky_wheel','live_roulette','live_baccarat')
     or p_reference is null or p_reference !~ '^[A-Za-z0-9:_-]{8,120}$'
     or p_amount is null or p_amount <= 0 or p_amount > 1000000000 then
    raise exception 'Paramètres de crédit invalides.' using errcode='22023';
  end if;

  select balance into v_balance
    from public.cash_wallets where user_id=p_user_id for update;
  if not found then raise exception 'Portefeuille MGA introuvable.'; end if;

  select * into v_existing from public.madbet_native_wallet_ledger where reference=p_reference;
  if found then
    if v_existing.user_id<>p_user_id or v_existing.game_code<>p_game_code
       or v_existing.operation<>'payout_credit' or v_existing.amount<>p_amount then
      raise exception 'Référence déjà utilisée avec des paramètres différents.' using errcode='23505';
    end if;
    return jsonb_build_object('success',true,'replayed',true,'reference',p_reference,
      'amount',v_existing.amount,'balance',v_existing.balance_after);
  end if;

  update public.cash_wallets
     set balance=balance+p_amount, updated_at=clock_timestamp()
   where user_id=p_user_id
   returning balance into v_balance;

  insert into public.madbet_native_wallet_ledger(user_id,game_code,operation,reference,amount,balance_after)
  values(p_user_id,p_game_code,'payout_credit',p_reference,p_amount,v_balance);

  return jsonb_build_object('success',true,'replayed',false,'reference',p_reference,
    'amount',p_amount,'balance',v_balance);
end;
$function$;

revoke all on function public.madbet_native_wallet_debit(text,text,bigint) from public, anon;
revoke all on function public.madbet_native_wallet_credit(uuid,text,text,bigint) from public, anon, authenticated;
grant execute on function public.madbet_native_wallet_debit(text,text,bigint) to authenticated;
grant execute on function public.madbet_native_wallet_credit(uuid,text,text,bigint) to service_role;

commit;
