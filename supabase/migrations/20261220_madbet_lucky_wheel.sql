-- MadBet Native Lucky Wheel. Additive migration; reuses existing cash_wallets/cash_transactions.
begin;
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.madbet_lucky_wheel_rounds (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete restrict,
  reference text not null unique,
  stake bigint not null check (stake between 400 and 500000),
  sector_index smallint not null check (sector_index between 0 and 11),
  multiplier numeric(8,2) not null check (multiplier in (0,0.5,1,1.5,3)),
  payout bigint not null check (payout >= 0),
  net_result bigint not null,
  balance_after bigint not null check (balance_after >= 0),
  created_at timestamptz not null default clock_timestamp()
);
create index if not exists madbet_lucky_wheel_user_recent_idx on public.madbet_lucky_wheel_rounds(user_id, created_at desc);
alter table public.madbet_lucky_wheel_rounds enable row level security;
revoke all on public.madbet_lucky_wheel_rounds from public, anon, authenticated;
grant select on public.madbet_lucky_wheel_rounds to authenticated;
drop policy if exists madbet_lucky_wheel_select_own on public.madbet_lucky_wheel_rounds;
create policy madbet_lucky_wheel_select_own on public.madbet_lucky_wheel_rounds for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.madbet_lucky_wheel_spin(p_user_id uuid, p_reference text, p_stake bigint)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare
  v_balance bigint; v_after bigint; v_payout bigint; v_sector integer; v_mult numeric(8,2);
  v_bytes bytea; v_roll bigint; v_existing public.madbet_lucky_wheel_rounds%rowtype;
  v_multipliers numeric[] := array[0,0,0,0,0.5,0.5,0.5,1,1,1,1.5,3];
begin
  if coalesce(auth.role(), '') <> 'service_role' then raise exception 'Accès réservé au serveur MadBet.' using errcode = '42501'; end if;
  if p_user_id is null or p_reference is null or p_reference !~ '^[A-Za-z0-9:_-]{8,80}$' or p_stake is null or p_stake not between 400 and 500000 then raise exception 'Paramètres roue invalides.'; end if;
  select * into v_existing from public.madbet_lucky_wheel_rounds where reference = p_reference;
  if found then
    if v_existing.user_id <> p_user_id or v_existing.stake <> p_stake then raise exception 'Référence déjà utilisée.'; end if;
    return jsonb_build_object('reference',v_existing.reference,'stake',v_existing.stake,'sectorIndex',v_existing.sector_index,'multiplier',v_existing.multiplier,'payout',v_existing.payout,'netResult',v_existing.net_result,'balanceAfter',v_existing.balance_after,'replayed',true);
  end if;
  select balance into v_balance from public.cash_wallets where user_id = p_user_id for update;
  if not found then raise exception 'Solde introuvable.'; end if;
  if v_balance < p_stake then raise exception 'Solde insuffisant pour cette mise.'; end if;
  v_bytes := extensions.gen_random_bytes(4);
  v_roll := get_byte(v_bytes,0)::bigint * 16777216 + get_byte(v_bytes,1)::bigint * 65536 + get_byte(v_bytes,2)::bigint * 256 + get_byte(v_bytes,3)::bigint;
  v_sector := mod(v_roll,12)::integer;
  v_mult := v_multipliers[v_sector + 1];
  v_payout := floor(p_stake * v_mult)::bigint;
  v_after := v_balance - p_stake + v_payout;
  update public.cash_wallets set balance = v_after, updated_at = clock_timestamp() where user_id = p_user_id;
  insert into public.cash_transactions(user_id,reference,kind,method,amount,status,admin_note,created_at,updated_at)
    values(p_user_id,'wheel:'||p_reference,'bet','lucky-wheel',p_stake,'completed','MadBet Lucky Wheel mise',clock_timestamp(),clock_timestamp());
  if v_payout > 0 then
    insert into public.cash_transactions(user_id,reference,kind,method,amount,status,admin_note,created_at,updated_at)
      values(p_user_id,'wheel-win:'||p_reference,'win','lucky-wheel',v_payout,'completed','MadBet Lucky Wheel gain',clock_timestamp(),clock_timestamp());
  end if;
  insert into public.madbet_lucky_wheel_rounds(user_id,reference,stake,sector_index,multiplier,payout,net_result,balance_after)
    values(p_user_id,p_reference,p_stake,v_sector,v_mult,v_payout,v_payout-p_stake,v_after);
  return jsonb_build_object('reference',p_reference,'stake',p_stake,'sectorIndex',v_sector,'multiplier',v_mult,'payout',v_payout,'netResult',v_payout-p_stake,'balanceAfter',v_after,'replayed',false);
end; $fn$;
revoke all on function public.madbet_lucky_wheel_spin(uuid,text,bigint) from public, anon, authenticated;
grant execute on function public.madbet_lucky_wheel_spin(uuid,text,bigint) to service_role;
commit;
