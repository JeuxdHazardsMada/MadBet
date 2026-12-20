-- MadBet Native European Roulette. Additive migration only.
-- Requires the existing public.cash_wallets and public.cash_transactions tables.
-- The server calls the SECURITY DEFINER RPC with service_role; clients cannot call it.

begin;

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.madbet_roulette_spins (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete restrict,
  reference text not null unique,
  stake bigint not null check (stake between 400 and 500000),
  bet_type text not null check (bet_type in ('number','color','parity','half','dozen','column')),
  selection text not null,
  result_number smallint not null check (result_number between 0 and 36),
  result_color text not null check (result_color in ('green','red','black')),
  gross_payout bigint not null default 0 check (gross_payout >= 0),
  net_result bigint not null,
  balance_after bigint not null check (balance_after >= 0),
  created_at timestamptz not null default clock_timestamp()
);

create index if not exists madbet_roulette_spins_user_recent_idx
  on public.madbet_roulette_spins(user_id, created_at desc);

alter table public.madbet_roulette_spins enable row level security;
revoke all on public.madbet_roulette_spins from public, anon, authenticated;
grant select on public.madbet_roulette_spins to authenticated;
drop policy if exists madbet_roulette_spins_select_own on public.madbet_roulette_spins;
create policy madbet_roulette_spins_select_own
  on public.madbet_roulette_spins for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function public.madbet_roulette_spin(
  p_user_id uuid,
  p_reference text,
  p_stake bigint,
  p_bet_type text,
  p_selection text
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_balance bigint;
  v_number integer;
  v_color text;
  v_selection text := lower(coalesce(p_selection, ''));
  v_won boolean := false;
  v_multiplier integer := 0;
  v_payout bigint := 0;
  v_net bigint := 0;
  v_existing public.madbet_roulette_spins%rowtype;
  v_bytes bytea;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'Accès réservé au serveur MadBet.' using errcode = '42501';
  end if;
  if p_user_id is null
     or p_reference is null or p_reference !~ '^[A-Za-z0-9:_-]{8,80}$'
     or p_stake is null or p_stake < 400 or p_stake > 500000
     or p_bet_type not in ('number','color','parity','half','dozen','column') then
    raise exception 'Paramètres de pari Roulette invalides.' using errcode = '22023';
  end if;

  if (p_bet_type = 'number' and v_selection !~ '^(0|[1-9]|[12][0-9]|3[0-6])$')
     or (p_bet_type = 'color' and v_selection not in ('red','black'))
     or (p_bet_type = 'parity' and v_selection not in ('even','odd'))
     or (p_bet_type = 'half' and v_selection not in ('low','high'))
     or (p_bet_type in ('dozen','column') and v_selection not in ('1','2','3')) then
    raise exception 'Sélection Roulette invalide.' using errcode = '22023';
  end if;

  select * into v_existing
    from public.madbet_roulette_spins
   where reference = p_reference;
  if found then
    if v_existing.user_id <> p_user_id or v_existing.stake <> p_stake
       or v_existing.bet_type <> p_bet_type or v_existing.selection <> v_selection then
      raise exception 'Référence déjà utilisée avec des paramètres différents.' using errcode = '23505';
    end if;
    return jsonb_build_object(
      'success', true, 'replayed', true, 'reference', v_existing.reference,
      'number', v_existing.result_number, 'color', v_existing.result_color,
      'won', v_existing.gross_payout > 0, 'stake', v_existing.stake,
      'grossPayout', v_existing.gross_payout, 'netResult', v_existing.net_result,
      'balance', v_existing.balance_after
    );
  end if;

  -- Lock the existing MadBet wallet before changing it.
  select balance into v_balance
    from public.cash_wallets
   where user_id = p_user_id
   for update;
  if not found then raise exception 'Portefeuille MGA introuvable.'; end if;
  if v_balance < p_stake then raise exception 'Solde MGA insuffisant.' using errcode = 'P0001'; end if;

  -- Draw one European pocket from 0..36 using pgcrypto random bytes.
  v_bytes := extensions.gen_random_bytes(4);
  v_number := mod(
      get_byte(v_bytes,0)::bigint * 16777216
    + get_byte(v_bytes,1)::bigint * 65536
    + get_byte(v_bytes,2)::bigint * 256
    + get_byte(v_bytes,3)::bigint,
    37
  )::integer;
  if v_number = 0 then
    v_color := 'green';
  elsif v_number in (1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36) then
    v_color := 'red';
  else
    v_color := 'black';
  end if;

  case p_bet_type
    when 'number' then v_won := v_number = v_selection::integer; v_multiplier := 36;
    when 'color' then v_won := v_color = v_selection; v_multiplier := 2;
    when 'parity' then v_won := v_number <> 0 and (case when mod(v_number,2)=0 then 'even' else 'odd' end) = v_selection; v_multiplier := 2;
    when 'half' then v_won := v_number <> 0 and (case when v_number between 1 and 18 then 'low' else 'high' end) = v_selection; v_multiplier := 2;
    when 'dozen' then v_won := v_number <> 0 and ceil(v_number::numeric / 12)::integer = v_selection::integer; v_multiplier := 3;
    when 'column' then v_won := v_number <> 0 and mod(v_number - 1, 3) + 1 = v_selection::integer; v_multiplier := 3;
  end case;

  if v_won then v_payout := p_stake * v_multiplier; else v_payout := 0; end if;
  v_net := v_payout - p_stake;
  v_balance := v_balance - p_stake + v_payout;

  update public.cash_wallets
     set balance = v_balance, updated_at = clock_timestamp()
   where user_id = p_user_id;

  insert into public.cash_transactions(user_id, reference, kind, method, amount, status)
  values(p_user_id, 'roulette:' || p_reference || ':stake', 'game_bet', 'roulette', p_stake, 'completed');

  if v_payout > 0 then
    insert into public.cash_transactions(user_id, reference, kind, method, amount, status)
    values(p_user_id, 'roulette:' || p_reference || ':payout', 'game_payout', 'roulette', v_payout, 'completed');
  end if;

  insert into public.madbet_roulette_spins(
    user_id, reference, stake, bet_type, selection, result_number,
    result_color, gross_payout, net_result, balance_after
  ) values (
    p_user_id, p_reference, p_stake, p_bet_type, v_selection, v_number,
    v_color, v_payout, v_net, v_balance
  );

  return jsonb_build_object(
    'success', true, 'replayed', false, 'reference', p_reference,
    'number', v_number, 'color', v_color, 'won', v_won,
    'stake', p_stake, 'grossPayout', v_payout, 'netResult', v_net,
    'balance', v_balance
  );
end;
$function$;

revoke all on function public.madbet_roulette_spin(uuid,text,bigint,text,text) from public, anon, authenticated;
grant execute on function public.madbet_roulette_spin(uuid,text,bigint,text,text) to service_role;

commit;
