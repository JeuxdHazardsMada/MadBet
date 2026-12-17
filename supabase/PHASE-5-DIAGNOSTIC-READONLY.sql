-- MADBET MG — PHASE 5 : DIAGNOSTIC READ-ONLY
-- Prérequis : migrations v30, v33, v34 et v35 appliquées.
-- Ce fichier ne crée/modifie/supprime aucune donnée et ne touche aucun portefeuille.
-- Exécuter dans Supabase > SQL Editor, puis examiner chaque résultat.

-- 1) Intégrité des preuves des manches terminées (SHA-256 du seed révélé).
select
  game,
  round_no,
  phase,
  seed_hash as published_hash,
  encode(extensions.digest(convert_to(seed, 'UTF8'), 'sha256'), 'hex') as recalculated_hash,
  case
    when phase <> 'finished' then 'INFO: manche non clôturée'
    when seed_hash = encode(extensions.digest(convert_to(seed, 'UTF8'), 'sha256'), 'hex') then 'OK'
    else 'ERREUR: HASH DIFFERENT'
  end as diagnostic,
  finished_at
from public.madbet_v30_shared_rounds
where game in ('splix', 'oriz', 'protex', 'skyme')
order by game, round_no desc
limit 120;

-- 2) Nombre de manches actives par jeu : une seule est attendue.
select
  g.game,
  count(r.id) filter (where r.phase in ('betting', 'running', 'crashed')) as active_rounds,
  coalesce(string_agg(r.round_no::text || ':' || r.phase, ', ' order by r.round_no desc)
    filter (where r.phase in ('betting', 'running', 'crashed')), 'aucune') as active_round_details,
  case
    when count(r.id) filter (where r.phase in ('betting', 'running', 'crashed')) = 1 then 'OK'
    when count(r.id) filter (where r.phase in ('betting', 'running', 'crashed')) = 0 then 'ALERTE: aucune manche active'
    else 'ERREUR: plusieurs manches actives'
  end as diagnostic
from (values ('splix'), ('oriz'), ('protex'), ('skyme')) as g(game)
left join public.madbet_v30_shared_rounds r on r.game = g.game
group by g.game
order by g.game;

-- 3) Cohérence des tickets avec les écritures du ledger v35.
-- Les tickets antérieurs à la première écriture du ledger sont signalés comme historiques.
with ledger_start as (
  select min(created_at) as first_ledger_at
  from public.madbet_v35_crash_wallet_ledger
), ledger_by_bet as (
  select
    bet_id,
    count(*) filter (where entry_type = 'stake_debit') as stake_entries,
    coalesce(sum(amount) filter (where entry_type = 'stake_debit'), 0) as stake_amount,
    count(*) filter (where entry_type = 'payout_credit') as payout_entries,
    coalesce(sum(amount) filter (where entry_type = 'payout_credit'), 0) as payout_amount
  from public.madbet_v35_crash_wallet_ledger
  group by bet_id
)
select
  b.id as bet_id,
  b.game,
  b.status,
  b.stake,
  b.payout,
  coalesce(l.stake_entries, 0) as stake_ledger_entries,
  coalesce(l.stake_amount, 0) as ledger_stake_amount,
  coalesce(l.payout_entries, 0) as payout_ledger_entries,
  coalesce(l.payout_amount, 0) as ledger_payout_amount,
  case
    when ls.first_ledger_at is null then 'INDETERMINE: ledger vide'
    when b.placed_at < ls.first_ledger_at
      and coalesce(l.stake_entries, 0) = 0 then 'HISTORIQUE: avant le premier ledger'
    when coalesce(l.stake_entries, 0) <> 1 or coalesce(l.stake_amount, 0) <> b.stake
      then 'ERREUR: debit stake absent ou incoherent'
    when b.status = 'cashed_out'
      and (coalesce(l.payout_entries, 0) <> 1 or coalesce(l.payout_amount, 0) <> b.payout)
      then 'ERREUR: credit payout absent ou incoherent'
    when b.status <> 'cashed_out' and coalesce(l.payout_entries, 0) <> 0
      then 'ERREUR: credit payout inattendu'
    else 'OK'
  end as diagnostic
from public.madbet_v30_shared_bets b
cross join ledger_start ls
left join ledger_by_bet l on l.bet_id = b.id
order by b.placed_at desc
limit 300;

-- 4) Tickets encore pending alors que leur manche est déjà crashée ou terminée.
select
  b.id as bet_id,
  b.game,
  b.status,
  r.round_no,
  r.phase as round_phase,
  b.stake,
  b.placed_at,
  case
    when b.status = 'pending' and r.phase in ('crashed', 'finished')
      then 'ERREUR: ticket pending après clôture'
    else 'OK'
  end as diagnostic
from public.madbet_v30_shared_bets b
join public.madbet_v30_shared_rounds r on r.id = b.round_id
where b.status = 'pending' and r.phase in ('crashed', 'finished')
order by b.placed_at desc
limit 200;

-- 5) Cohérence des gains enregistrés : payout = min(plafond, floor(stake * multiplicateur)).
select
  id as bet_id,
  game,
  stake,
  cashout_multiplier,
  payout,
  least(10000000::bigint, floor(stake * cashout_multiplier)::bigint) as expected_payout,
  case
    when status <> 'cashed_out' then 'INFO: ticket non encaissé'
    when cashout_multiplier is null then 'ERREUR: multiplicateur absent'
    when payout = least(10000000::bigint, floor(stake * cashout_multiplier)::bigint) then 'OK'
    else 'ERREUR: payout incoherent'
  end as diagnostic
from public.madbet_v30_shared_bets
where game in ('splix', 'oriz', 'protex', 'skyme')
order by placed_at desc
limit 300;

-- 6) Portefeuilles négatifs (aucun solde ne devrait être inférieur à zéro).
select user_id, balance, updated_at,
  'ERREUR: solde negatif' as diagnostic
from public.cash_wallets
where balance < 0
order by updated_at desc;
