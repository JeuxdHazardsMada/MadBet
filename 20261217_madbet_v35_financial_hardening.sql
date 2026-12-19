-- MadBet v2.4.39 — durcissement comptable des mises Crash partagées.
-- Migration additive : aucun changement des soldes existants, Auth, dépôts/retraits,
-- cash_wallets, JetAv, AviaD ou autres jeux.
begin;

create table if not exists public.madbet_v35_crash_wallet_ledger (
  id bigint generated always as identity primary key,
  -- IDs volontairement sans FK : le journal reste conservé sans bloquer
  -- les procédures de suppression de compte déjà gérées par Auth.
  bet_id uuid not null,
  round_id uuid not null,
  user_id uuid not null,
  game text not null check (game in ('skyme','oriz','protex','splix')),
  entry_type text not null check (entry_type in ('stake_debit','payout_credit')),
  amount bigint not null check (amount > 0),
  balance_after bigint not null check (balance_after >= 0),
  created_at timestamptz not null default clock_timestamp(),
  constraint madbet_v35_ledger_bet_type_unique unique (bet_id, entry_type)
);

create index if not exists madbet_v35_ledger_user_recent
  on public.madbet_v35_crash_wallet_ledger(user_id, created_at desc);
create index if not exists madbet_v35_ledger_round
  on public.madbet_v35_crash_wallet_ledger(round_id, entry_type);

alter table public.madbet_v35_crash_wallet_ledger enable row level security;
revoke all on public.madbet_v35_crash_wallet_ledger from public, anon, authenticated;

-- Mise : débit + ticket + écriture comptable dans une seule transaction SQL.
create or replace function public.madbet_v30_place_bet(p_game text,p_slot smallint,p_stake bigint)
returns jsonb
language plpgsql security definer set search_path=''
as $f$
declare
  v_uid uuid:=auth.uid();
  v_r public.madbet_v30_shared_rounds%rowtype;
  v_balance bigint;
  v_b public.madbet_v30_shared_bets%rowtype;
begin
  if v_uid is null then raise exception 'Authentification requise.'; end if;
  if p_game not in ('skyme','oriz','protex','splix') or p_slot not in (1,2) then
    raise exception 'Paramètres invalides.';
  end if;
  if p_stake is null or p_stake<1000 or p_stake>100000 then
    raise exception 'Mise autorisée : 1 000 à 100 000 MGA.';
  end if;
  if not exists(select 1 from public.profiles p where p.user_id=v_uid and coalesce(p.is_suspended,false)=false) then
    raise exception 'Compte introuvable ou suspendu.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('madbet-v30-round:'||p_game,0));
  select * into v_r
    from public.madbet_v30_shared_rounds
   where game=p_game and phase='betting' and clock_timestamp()<betting_ends_at
   order by round_no desc limit 1 for update;
  if not found then raise exception 'Les paris sont fermés pour ce tour.'; end if;

  if exists(select 1 from public.madbet_v30_shared_bets
             where round_id=v_r.id and user_id=v_uid and slot=p_slot) then
    raise exception 'Mise déjà placée sur cet emplacement.';
  end if;

  select balance into v_balance
    from public.cash_wallets where user_id=v_uid for update;
  if not found then raise exception 'Portefeuille MGA introuvable.'; end if;
  if v_balance<p_stake then raise exception 'Solde MGA insuffisant.'; end if;

  update public.cash_wallets
     set balance=balance-p_stake, updated_at=clock_timestamp()
   where user_id=v_uid and balance>=p_stake
   returning balance into v_balance;
  if v_balance is null then raise exception 'Solde MGA insuffisant.'; end if;

  insert into public.madbet_v30_shared_bets(round_id,game,user_id,slot,stake)
  values(v_r.id,p_game,v_uid,p_slot,p_stake) returning * into v_b;

  insert into public.madbet_v35_crash_wallet_ledger
    (bet_id,round_id,user_id,game,entry_type,amount,balance_after)
  values(v_b.id,v_r.id,v_uid,p_game,'stake_debit',p_stake,v_balance);

  return jsonb_build_object('success',true,'bet_id',v_b.id,'round_id',v_r.id,
    'round_no',v_r.round_no,'slot',p_slot,'stake',p_stake,'balance',v_balance);
end;
$f$;

-- Cashout : verrouille le ticket et le portefeuille, puis crédite une seule fois.
-- Un nouvel appel après un cashout réussi retourne le reçu déjà enregistré sans nouveau crédit.
create or replace function public.madbet_v33_cashout(p_bet_id uuid)
returns jsonb
language plpgsql security definer set search_path=''
as $f$
declare
  v_uid uuid:=auth.uid();
  v_b public.madbet_v30_shared_bets%rowtype;
  v_r public.madbet_v30_shared_rounds%rowtype;
  v_round_id uuid;
  v_game text;
  v_now timestamptz;
  v_crash_at timestamptz;
  v_mult numeric(12,2);
  v_pay bigint;
  v_balance bigint;
  v_receipt public.madbet_v35_crash_wallet_ledger%rowtype;
begin
  if v_uid is null then raise exception 'Authentification requise.'; end if;
  if p_bet_id is null then raise exception 'Mise invalide.'; end if;

  select b.round_id,b.game into v_round_id,v_game
    from public.madbet_v30_shared_bets b
   where b.id=p_bet_id and b.user_id=v_uid;
  if not found then raise exception 'Mise introuvable.'; end if;

  perform pg_advisory_xact_lock(hashtextextended('madbet-v30-round:'||v_game,0));
  select * into v_r from public.madbet_v30_shared_rounds where id=v_round_id for update;
  select * into v_b from public.madbet_v30_shared_bets
   where id=p_bet_id and user_id=v_uid for update;
  if not found then raise exception 'Mise introuvable.'; end if;

  if v_b.status='cashed_out' then
    select * into v_receipt from public.madbet_v35_crash_wallet_ledger
     where bet_id=v_b.id and entry_type='payout_credit';
    select balance into v_balance from public.cash_wallets where user_id=v_uid;
    return jsonb_build_object('success',true,'replayed',true,'lost',false,
      'multiplier',v_b.cashout_multiplier,'payout',v_b.payout,
      'balance',v_balance,'round_no',v_r.round_no,'ledger_id',v_receipt.id);
  elsif v_b.status='lost' then
    return jsonb_build_object('success',true,'replayed',true,'lost',true,'payout',0,
      'message','Le tour est terminé.');
  elsif v_b.status<>'pending' then
    raise exception 'État de mise invalide.';
  end if;

  v_now:=clock_timestamp();
  if v_r.phase='betting' then raise exception 'Le tour n’a pas encore commencé.'; end if;
  v_crash_at:=v_r.started_at
    + public.madbet_v33_crash_elapsed(v_game,v_r.crash_multiplier)*interval '1 second';
  if v_r.phase<>'running' or v_now>=v_crash_at then
    update public.madbet_v30_shared_bets set status='lost' where id=v_b.id and status='pending';
    return jsonb_build_object('success',true,'lost',true,'payout',0,
      'message','Le tour est terminé.');
  end if;

  v_mult:=least(v_r.crash_multiplier,
    public.madbet_v33_multiplier(v_game,extract(epoch from (v_now-v_r.started_at))));
  v_pay:=least(10000000::bigint,floor(v_b.stake*v_mult)::bigint);
  if v_pay<=0 then raise exception 'Montant de paiement invalide.'; end if;

  -- Le statut et le crédit sont atomiques : si une étape échoue, tout est annulé.
  update public.madbet_v30_shared_bets
     set status='cashed_out',cashout_multiplier=v_mult,payout=v_pay,cashed_out_at=v_now
   where id=v_b.id and status='pending';
  if not found then raise exception 'Mise déjà réglée.'; end if;

  update public.cash_wallets
     set balance=balance+v_pay,updated_at=clock_timestamp()
   where user_id=v_uid
   returning balance into v_balance;
  if v_balance is null then raise exception 'Portefeuille introuvable; paiement annulé.'; end if;

  insert into public.madbet_v35_crash_wallet_ledger
    (bet_id,round_id,user_id,game,entry_type,amount,balance_after)
  values(v_b.id,v_r.id,v_uid,v_game,'payout_credit',v_pay,v_balance)
  returning * into v_receipt;

  return jsonb_build_object('success',true,'replayed',false,'lost',false,
    'multiplier',v_mult,'payout',v_pay,'balance',v_balance,
    'round_no',v_r.round_no,'ledger_id',v_receipt.id);
end;
$f$;

-- L'ancienne RPC de cashout v30 utilise une formule antérieure. Le frontend actif
-- appelle v33 : on retire l'accès client à l'ancienne voie pour empêcher son contournement.
revoke all on function public.madbet_v30_cashout(uuid) from public,anon,authenticated;
revoke all on function public.madbet_v30_place_bet(text,smallint,bigint) from public,anon;
revoke all on function public.madbet_v33_cashout(uuid) from public,anon;
grant execute on function public.madbet_v30_place_bet(text,smallint,bigint) to authenticated;
grant execute on function public.madbet_v33_cashout(uuid) to authenticated;

commit;
