-- KLSBET Foot Virtuel V4
-- Placement de coupon avec débit atomique du portefeuille cash_wallets.
-- Aucun fournisseur de données sportives externe. Les matchs/cotes doivent déjà
-- être présents dans klsbet_virtual_match_results.market_data.

begin;

create table if not exists public.klsbet_virtual_tickets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  stake bigint not null check (stake between 1000 and 500000),
  combined_odds numeric(18,6) not null check (combined_odds > 1),
  potential_payout bigint not null check (potential_payout >= 0),
  status text not null default 'pending' check (status in ('pending','won','lost','void')),
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique(user_id, request_id)
);

create table if not exists public.klsbet_virtual_ticket_legs (
  id bigint generated always as identity primary key,
  ticket_id uuid not null references public.klsbet_virtual_tickets(id) on delete cascade,
  match_id text not null references public.klsbet_virtual_match_results(match_id),
  competition text not null,
  home_team text not null,
  away_team text not null,
  market_id text not null,
  market_name text not null,
  selection_id text not null,
  selection_label text not null,
  odds numeric(10,3) not null check (odds > 1),
  created_at timestamptz not null default now(),
  unique(ticket_id, match_id)
);

create table if not exists public.klsbet_virtual_wallet_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  ticket_id uuid not null references public.klsbet_virtual_tickets(id),
  entry_type text not null check (entry_type in ('bet_debit','bet_refund','bet_payout')),
  amount bigint not null check (amount > 0),
  balance_after bigint not null check (balance_after >= 0),
  created_at timestamptz not null default now(),
  unique(ticket_id, entry_type)
);

create index if not exists klsbet_virtual_tickets_user_created_idx
  on public.klsbet_virtual_tickets(user_id, created_at desc);
create index if not exists klsbet_virtual_ticket_legs_match_idx
  on public.klsbet_virtual_ticket_legs(match_id);
create index if not exists klsbet_virtual_ledger_user_created_idx
  on public.klsbet_virtual_wallet_ledger(user_id, created_at desc);

alter table public.klsbet_virtual_tickets enable row level security;
alter table public.klsbet_virtual_ticket_legs enable row level security;
alter table public.klsbet_virtual_wallet_ledger enable row level security;
revoke all on public.klsbet_virtual_tickets, public.klsbet_virtual_ticket_legs,
  public.klsbet_virtual_wallet_ledger from anon, authenticated;
grant select on public.klsbet_virtual_tickets, public.klsbet_virtual_ticket_legs,
  public.klsbet_virtual_wallet_ledger to authenticated;

drop policy if exists klsbet_virtual_tickets_read_own on public.klsbet_virtual_tickets;
create policy klsbet_virtual_tickets_read_own on public.klsbet_virtual_tickets
  for select to authenticated using (user_id = auth.uid());
drop policy if exists klsbet_virtual_ticket_legs_read_own on public.klsbet_virtual_ticket_legs;
create policy klsbet_virtual_ticket_legs_read_own on public.klsbet_virtual_ticket_legs
  for select to authenticated using (exists (
    select 1 from public.klsbet_virtual_tickets t
    where t.id = ticket_id and t.user_id = auth.uid()
  ));
drop policy if exists klsbet_virtual_ledger_read_own on public.klsbet_virtual_wallet_ledger;
create policy klsbet_virtual_ledger_read_own on public.klsbet_virtual_wallet_ledger
  for select to authenticated using (user_id = auth.uid());

-- Transaction unique : validation des matchs/cotes + débit + ticket + ledger.
create or replace function public.klsbet_virtual_v4_place_bet(
  p_request_id uuid,
  p_stake bigint,
  p_selections jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_wallet_balance bigint;
  v_ticket public.klsbet_virtual_tickets;
  v_match public.klsbet_virtual_match_results;
  v_market jsonb;
  v_selection jsonb;
  v_leg jsonb;
  v_market_data jsonb;
  v_odds numeric(10,3);
  v_combined numeric(18,6) := 1;
  v_payout bigint;
  v_count integer := 0;
  v_new_balance bigint;
  v_match_id text;
  v_market_id text;
  v_selection_id text;
begin
  if v_uid is null then raise exception 'Connexion requise.' using errcode='28000'; end if;
  if p_request_id is null then raise exception 'Référence de transaction manquante.'; end if;
  if p_stake is null or p_stake < 1000 or p_stake > 500000 then
    raise exception 'La mise doit être comprise entre 1 000 et 500 000 MGA.';
  end if;
  if p_selections is null or jsonb_typeof(p_selections) <> 'array'
     or jsonb_array_length(p_selections) < 1
     or jsonb_array_length(p_selections) > 10 then
    raise exception 'Coupon invalide : choisissez entre 1 et 10 matchs.';
  end if;
  if not exists (select 1 from public.profiles p where p.user_id=v_uid and coalesce(p.is_suspended,false)=false) then
    raise exception 'Compte suspendu ou profil introuvable.' using errcode='42501';
  end if;

  -- Idempotence : un double clic / retry réseau ne débite jamais deux fois.
  select * into v_ticket from public.klsbet_virtual_tickets
    where user_id=v_uid and request_id=p_request_id;
  if found then
    select balance into v_wallet_balance from public.cash_wallets where user_id=v_uid;
    return jsonb_build_object('ok',true,'duplicate',true,'ticket_id',v_ticket.id,
      'stake',v_ticket.stake,'combined_odds',v_ticket.combined_odds,
      'potential_payout',v_ticket.potential_payout,'balance',coalesce(v_wallet_balance,0),
      'status',v_ticket.status);
  end if;

  insert into public.cash_wallets(user_id,balance) values(v_uid,0)
    on conflict(user_id) do nothing;
  select balance into v_wallet_balance from public.cash_wallets
    where user_id=v_uid for update;
  -- Recontrôle après verrouillage du portefeuille pour les requêtes simultanées.
  select * into v_ticket from public.klsbet_virtual_tickets
    where user_id=v_uid and request_id=p_request_id;
  if found then
    return jsonb_build_object('ok',true,'duplicate',true,'ticket_id',v_ticket.id,
      'stake',v_ticket.stake,'combined_odds',v_ticket.combined_odds,
      'potential_payout',v_ticket.potential_payout,'balance',v_wallet_balance,
      'status',v_ticket.status);
  end if;
  if v_wallet_balance < p_stake then
    raise exception 'Solde MGA insuffisant. Votre solde est de % Ar.', v_wallet_balance;
  end if;

  -- Parcours trié pour limiter les risques de deadlock entre coupons concurrents.
  for v_leg in
    select value from jsonb_array_elements(p_selections)
      order by value->>'matchId'
  loop
    v_match_id := nullif(v_leg->>'matchId','');
    v_market_id := nullif(v_leg->>'marketId','');
    v_selection_id := nullif(v_leg->>'selectionId','');
    if v_match_id is null or v_market_id is null or v_selection_id is null then
      raise exception 'Une sélection du coupon est incomplète.';
    end if;

    select * into v_match from public.klsbet_virtual_match_results
      where match_id=v_match_id for update;
    if not found or v_match.match_status <> 'scheduled'
       or v_match.scheduled_at is null or v_match.scheduled_at <= now() then
      raise exception 'Un match a commencé ou n’est plus disponible : %.', v_match_id;
    end if;

    v_market_data := v_match.market_data;
    if jsonb_typeof(v_market_data) = 'array' then
      select x into v_market from jsonb_array_elements(v_market_data) x
        where x->>'id'=v_market_id limit 1;
    else
      select x into v_market from jsonb_array_elements(coalesce(v_market_data->'markets','[]'::jsonb)) x
        where x->>'id'=v_market_id limit 1;
    end if;
    if v_market is null then raise exception 'Marché indisponible ou modifié.'; end if;
    select x into v_selection from jsonb_array_elements(coalesce(v_market->'selections','[]'::jsonb)) x
      where x->>'id'=v_selection_id limit 1;
    if v_selection is null then raise exception 'Cote indisponible ou modifiée.'; end if;

    v_odds := nullif(v_selection->>'odds','')::numeric;
    if v_odds is null or v_odds <= 1 or v_odds > 1000 then
      raise exception 'Cote invalide.';
    end if;
    -- La cote envoyée par le navigateur ne fait jamais autorité.
    if nullif(v_leg->>'odds','') is not null
       and abs((v_leg->>'odds')::numeric-v_odds) > 0.0005 then
      raise exception 'Une cote a changé. Veuillez actualiser votre coupon.';
    end if;

    v_combined := v_combined * v_odds;
    v_count := v_count + 1;
  end loop;

  v_payout := floor(p_stake * v_combined);
  if v_payout > 1000000000 then raise exception 'Gain potentiel supérieur à la limite autorisée.'; end if;

  insert into public.klsbet_virtual_tickets(user_id,request_id,stake,combined_odds,potential_payout)
    values(v_uid,p_request_id,p_stake,v_combined,v_payout)
    returning * into v_ticket;

  for v_leg in select value from jsonb_array_elements(p_selections) loop
    select * into v_match from public.klsbet_virtual_match_results where match_id=v_leg->>'matchId';
    v_market_data := v_match.market_data;
    if jsonb_typeof(v_market_data) = 'array' then
      select x into v_market from jsonb_array_elements(v_market_data) x where x->>'id'=v_leg->>'marketId' limit 1;
    else
      select x into v_market from jsonb_array_elements(coalesce(v_market_data->'markets','[]'::jsonb)) x where x->>'id'=v_leg->>'marketId' limit 1;
    end if;
    select x into v_selection from jsonb_array_elements(coalesce(v_market->'selections','[]'::jsonb)) x where x->>'id'=v_leg->>'selectionId' limit 1;
    insert into public.klsbet_virtual_ticket_legs(
      ticket_id,match_id,competition,home_team,away_team,market_id,market_name,
      selection_id,selection_label,odds
    ) values (
      v_ticket.id,v_match.match_id,v_match.competition,v_match.home_team,v_match.away_team,
      v_leg->>'marketId',coalesce(v_market->>'name',v_leg->>'marketId'),
      v_leg->>'selectionId',coalesce(v_selection->>'label',v_leg->>'selectionId'),
      (v_selection->>'odds')::numeric
    );
  end loop;

  update public.cash_wallets set balance=balance-p_stake,updated_at=now()
    where user_id=v_uid returning balance into v_new_balance;
  insert into public.klsbet_virtual_wallet_ledger(user_id,ticket_id,entry_type,amount,balance_after)
    values(v_uid,v_ticket.id,'bet_debit',p_stake,v_new_balance);

  return jsonb_build_object('ok',true,'duplicate',false,'ticket_id',v_ticket.id,
    'stake',p_stake,'combined_odds',v_combined,'potential_payout',v_payout,
    'balance',v_new_balance,'status','pending');
end;
$$;

revoke all on function public.klsbet_virtual_v4_place_bet(uuid,bigint,jsonb) from public, anon;
grant execute on function public.klsbet_virtual_v4_place_bet(uuid,bigint,jsonb) to authenticated;

-- Historique des tickets de l'utilisateur connecté.
create or replace function public.klsbet_virtual_v4_my_tickets(p_limit integer default 50)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',t.id,'stake',t.stake,'combined_odds',t.combined_odds,
    'potential_payout',t.potential_payout,'status',t.status,'created_at',t.created_at,
    'legs',(select coalesce(jsonb_agg(jsonb_build_object(
      'match_id',l.match_id,'competition',l.competition,'home_team',l.home_team,
      'away_team',l.away_team,'market',l.market_name,'selection',l.selection_label,
      'odds',l.odds,'match_status',m.match_status,'home_score',m.home_score,'away_score',m.away_score
    ) order by l.id),'[]'::jsonb)
    from public.klsbet_virtual_ticket_legs l
    left join public.klsbet_virtual_match_results m on m.match_id=l.match_id
    where l.ticket_id=t.id)
  ) order by t.created_at desc),'[]'::jsonb)
  from (
    select * from public.klsbet_virtual_tickets
    where user_id=auth.uid()
    order by created_at desc
    limit greatest(1,least(coalesce(p_limit,50),100))
  ) t
  where auth.uid() is not null;
$$;
revoke all on function public.klsbet_virtual_v4_my_tickets(integer) from public, anon;
grant execute on function public.klsbet_virtual_v4_my_tickets(integer) to authenticated;

commit;
