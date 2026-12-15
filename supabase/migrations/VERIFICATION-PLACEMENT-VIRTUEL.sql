-- Diagnostic en lecture seule du placement Football Virtuel KLSBET.
-- A exécuter dans Supabase > SQL Editor. Ce script ne débite et ne crédite aucun compte.

-- 1) Vérifie les tables et fonctions attendues par le placement V4/V5/V7.
select item, present
from (
  values
    ('cash_wallets', to_regclass('public.cash_wallets') is not null),
    ('profiles', to_regclass('public.profiles') is not null),
    ('klsbet_virtual_match_results', to_regclass('public.klsbet_virtual_match_results') is not null),
    ('klsbet_virtual_tickets', to_regclass('public.klsbet_virtual_tickets') is not null),
    ('klsbet_virtual_ticket_legs', to_regclass('public.klsbet_virtual_ticket_legs') is not null),
    ('klsbet_virtual_wallet_ledger', to_regclass('public.klsbet_virtual_wallet_ledger') is not null),
    ('RPC klsbet_virtual_v1_get_matches(text,integer)', to_regprocedure('public.klsbet_virtual_v1_get_matches(text,integer)') is not null),
    ('RPC klsbet_virtual_v4_place_bet(uuid,bigint,jsonb)', to_regprocedure('public.klsbet_virtual_v4_place_bet(uuid,bigint,jsonb)') is not null),
    ('RPC klsbet_virtual_v5_settle_finished_tickets(integer)', to_regprocedure('public.klsbet_virtual_v5_settle_finished_tickets(integer)') is not null),
    ('RPC klsbet_virtual_v7_engine_tick()', to_regprocedure('public.klsbet_virtual_v7_engine_tick()') is not null)
) as checks(item, present);

-- 2) Nombre de matchs disponibles par statut.
select match_status, count(*) as total
from public.klsbet_virtual_match_results
group by match_status
order by match_status;

-- 3) Aperçu des matchs à venir et structure de leurs marchés/cotes.
select
  match_id,
  competition,
  home_team,
  away_team,
  scheduled_at,
  market_data
from public.klsbet_virtual_match_results
where match_status = 'scheduled'
  and scheduled_at > now()
order by scheduled_at asc
limit 10;

-- 4) Vérifie les droits d'exécution du RPC de placement pour authenticated.
select
  has_function_privilege(
    'authenticated',
    'public.klsbet_virtual_v4_place_bet(uuid,bigint,jsonb)',
    'EXECUTE'
  ) as authenticated_can_place_via_rpc;

-- NE PAS appeler manuellement le RPC de placement depuis SQL Editor :
-- auth.uid() y est généralement NULL et le test ne représente pas une session client.
-- Le test fonctionnel doit être fait avec un compte de test autorisé, en environnement staging.
