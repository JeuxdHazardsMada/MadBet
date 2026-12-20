-- MadBet Native Blackjack. Additive migration: uses existing cash_wallets/cash_transactions.
-- Server-only action RPC; the browser never supplies cards or outcomes.
begin;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.madbet_blackjack_hands (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete restrict,
  reference text not null unique,
  stake bigint not null check (stake between 400 and 500000),
  deck_cards smallint[] not null,
  deck_index smallint not null default 5 check (deck_index between 1 and 313),
  player_cards smallint[] not null,
  dealer_cards smallint[] not null,
  status text not null check (status in ('active','blackjack','won','lost','push','bust')),
  payout bigint not null default 0 check (payout >= 0),
  net_result bigint not null default 0,
  balance_after bigint not null check (balance_after >= 0),
  created_at timestamptz not null default clock_timestamp(),
  settled_at timestamptz
);
create index if not exists madbet_blackjack_user_recent_idx
  on public.madbet_blackjack_hands(user_id, created_at desc);

create table if not exists public.madbet_blackjack_actions (
  id bigint generated always as identity primary key,
  hand_reference text not null references public.madbet_blackjack_hands(reference) on delete cascade,
  action_id text not null,
  response jsonb not null,
  created_at timestamptz not null default clock_timestamp(),
  unique(hand_reference, action_id)
);

alter table public.madbet_blackjack_hands enable row level security;
alter table public.madbet_blackjack_actions enable row level security;
revoke all on public.madbet_blackjack_hands from public, anon, authenticated;
revoke all on public.madbet_blackjack_actions from public, anon, authenticated;
grant select on public.madbet_blackjack_hands to authenticated;
drop policy if exists madbet_blackjack_select_own on public.madbet_blackjack_hands;
create policy madbet_blackjack_select_own on public.madbet_blackjack_hands
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.madbet_blackjack_total(p_cards smallint[])
returns integer language plpgsql immutable set search_path = '' as $function$
declare v_total integer := 0; v_aces integer := 0; v_card integer;
begin
  foreach v_card in array p_cards loop
    if v_card < 0 or v_card > 311 then raise exception 'Carte Blackjack invalide.'; end if;
    if mod(v_card,13)=0 then v_total:=v_total+11; v_aces:=v_aces+1;
    elsif mod(v_card,13)>=9 then v_total:=v_total+10;
    else v_total:=v_total+mod(v_card,13)+1; end if;
  end loop;
  while v_total>21 and v_aces>0 loop v_total:=v_total-10; v_aces:=v_aces-1; end loop;
  return v_total;
end;
$function$;

create or replace function public.madbet_blackjack_action(
  p_user_id uuid, p_reference text, p_action_id text, p_action text, p_stake bigint default null
) returns jsonb language plpgsql security definer set search_path = '' as $function$
declare
  v_hand public.madbet_blackjack_hands%rowtype;
  v_balance bigint;
  v_card smallint;
  v_player_total integer;
  v_dealer_total integer;
  v_payout bigint := 0;
  v_net bigint := 0;
  v_response jsonb;
  v_existing jsonb;
  v_deck smallint[];
  v_player smallint[];
  v_dealer smallint[];
  v_index smallint;
  v_status text;
  v_is_natural boolean;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'Accès réservé au serveur MadBet.' using errcode='42501';
  end if;
  if p_user_id is null or p_reference is null or p_reference !~ '^[A-Za-z0-9:_-]{8,80}$'
     or p_action_id is null or p_action_id !~ '^[A-Za-z0-9:_-]{8,100}$'
     or p_action not in ('deal','hit','stand') then
    raise exception 'Paramètres Blackjack invalides.' using errcode='22023';
  end if;

  if p_action='deal' then
    if p_stake is null or p_stake<400 or p_stake>500000 then raise exception 'Mise Blackjack invalide.' using errcode='22023'; end if;
    select * into v_hand from public.madbet_blackjack_hands where reference=p_reference for update;
    if found then
      if v_hand.user_id<>p_user_id or v_hand.stake<>p_stake then raise exception 'Référence de partie déjà utilisée.'; end if;
      select response into v_existing from public.madbet_blackjack_actions where hand_reference=p_reference and action_id=p_action_id;
      if found then return v_existing; end if;
      raise exception 'Cette référence Blackjack existe déjà.';
    end if;

    select balance into v_balance from public.cash_wallets where user_id=p_user_id for update;
    if not found then raise exception 'Portefeuille MGA introuvable.'; end if;
    if v_balance<p_stake then raise exception 'Solde MGA insuffisant.' using errcode='P0001'; end if;
    v_balance:=v_balance-p_stake;
    update public.cash_wallets set balance=v_balance,updated_at=clock_timestamp() where user_id=p_user_id;
    insert into public.cash_transactions(user_id,reference,kind,method,amount,status)
      values(p_user_id,'blackjack:'||p_reference||':stake','game_bet','blackjack',p_stake,'completed');

    -- Shuffle a six-deck shoe (312 physical cards) on the server.
    select array_agg(n::smallint order by extensions.gen_random_bytes(4)) into v_deck from generate_series(0,311) n;
    v_player:=array[v_deck[1],v_deck[3]];
    v_dealer:=array[v_deck[2],v_deck[4]];
    v_index:=5;
    v_player_total:=public.madbet_blackjack_total(v_player);
    v_dealer_total:=public.madbet_blackjack_total(v_dealer);
    v_status:='active'; v_payout:=0;
    if v_player_total=21 or v_dealer_total=21 then
      if v_player_total=21 and v_dealer_total=21 then v_status:='push'; v_payout:=p_stake;
      elsif v_player_total=21 then v_status:='blackjack'; v_payout:=(p_stake*5)/2;
      else v_status:='lost'; v_payout:=0; end if;
    end if;
    v_net:=v_payout-p_stake;
    if v_status<>'active' then
      v_balance:=v_balance+v_payout;
      update public.cash_wallets set balance=v_balance,updated_at=clock_timestamp() where user_id=p_user_id;
      if v_payout>0 then insert into public.cash_transactions(user_id,reference,kind,method,amount,status)
        values(p_user_id,'blackjack:'||p_reference||':payout','game_payout','blackjack',v_payout,'completed'); end if;
    end if;
    insert into public.madbet_blackjack_hands(user_id,reference,stake,deck_cards,deck_index,player_cards,dealer_cards,status,payout,net_result,balance_after,settled_at)
      values(p_user_id,p_reference,p_stake,v_deck,v_index,v_player,v_dealer,v_status,v_payout,v_net,v_balance,case when v_status='active' then null else clock_timestamp() end);
  else
    select * into v_hand from public.madbet_blackjack_hands where reference=p_reference and user_id=p_user_id for update;
    if not found then raise exception 'Partie Blackjack introuvable.'; end if;
    select response into v_existing from public.madbet_blackjack_actions where hand_reference=p_reference and action_id=p_action_id;
    if found then return v_existing; end if;
    if v_hand.status<>'active' then raise exception 'Cette partie Blackjack est déjà terminée.'; end if;
    v_player:=v_hand.player_cards; v_dealer:=v_hand.dealer_cards; v_deck:=v_hand.deck_cards; v_index:=v_hand.deck_index;
    v_payout:=0; v_status:=v_hand.status;
    if p_action='hit' then
      if v_index>312 then raise exception 'Shoe Blackjack épuisé.'; end if;
      v_player:=array_append(v_player,v_deck[v_index]); v_index:=v_index+1;
      v_player_total:=public.madbet_blackjack_total(v_player);
      if v_player_total>21 then v_status:='bust'; v_payout:=0;
      elsif v_player_total=21 then p_action:='stand'; end if;
    end if;
    if p_action='stand' then
      v_player_total:=public.madbet_blackjack_total(v_player);
      v_dealer_total:=public.madbet_blackjack_total(v_dealer);
      while v_dealer_total<17 loop
        if v_index>312 then raise exception 'Shoe Blackjack épuisé.'; end if;
        v_dealer:=array_append(v_dealer,v_deck[v_index]); v_index:=v_index+1;
        v_dealer_total:=public.madbet_blackjack_total(v_dealer);
      end loop;
      if v_dealer_total>21 or v_player_total>v_dealer_total then v_status:='won'; v_payout:=v_hand.stake*2;
      elsif v_player_total=v_dealer_total then v_status:='push'; v_payout:=v_hand.stake;
      else v_status:='lost'; v_payout:=0; end if;
    end if;
    if v_status<>'active' then
      v_net:=v_payout-v_hand.stake;
      select balance into v_balance from public.cash_wallets where user_id=p_user_id for update;
      if v_payout>0 then
        update public.cash_wallets set balance=balance+v_payout,updated_at=clock_timestamp() where user_id=p_user_id returning balance into v_balance;
        insert into public.cash_transactions(user_id,reference,kind,method,amount,status)
          values(p_user_id,'blackjack:'||p_reference||':payout','game_payout','blackjack',v_payout,'completed');
      end if;
    else
      v_balance:=v_hand.balance_after;
      v_net:=-v_hand.stake;
    end if;
    update public.madbet_blackjack_hands set player_cards=v_player,dealer_cards=v_dealer,deck_index=v_index,
      status=v_status,payout=v_payout,net_result=v_net,balance_after=v_balance,
      settled_at=case when v_status='active' then null else clock_timestamp() end
      where reference=p_reference;
  end if;

  select * into v_hand from public.madbet_blackjack_hands where reference=p_reference;
  v_response:=jsonb_build_object('success',true,'reference',p_reference,'action',p_action,
    'playerCards',v_hand.player_cards,'dealerCards',v_hand.dealer_cards,
    'playerTotal',public.madbet_blackjack_total(v_hand.player_cards),
    'dealerTotal',case when v_hand.status='active' then null else public.madbet_blackjack_total(v_hand.dealer_cards) end,
    'status',v_hand.status,'stake',v_hand.stake,'payout',v_hand.payout,
    'netResult',v_hand.net_result,'balance',v_hand.balance_after,'finished',v_hand.status<>'active');
  insert into public.madbet_blackjack_actions(hand_reference,action_id,response) values(p_reference,p_action_id,v_response);
  return v_response;
end;
$function$;

revoke all on function public.madbet_blackjack_total(smallint[]) from public,anon,authenticated;
revoke all on function public.madbet_blackjack_action(uuid,text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.madbet_blackjack_action(uuid,text,text,text,bigint) to service_role;
commit;
