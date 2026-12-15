-- KLSBET / MadBet — diagnostic en lecture seule
-- À exécuter dans Supabase > SQL Editor. Ce script ne modifie aucune donnée.

-- 1) Tables et colonnes liées aux jeux, paris, portefeuilles et transactions.
select c.table_name, c.ordinal_position, c.column_name, c.data_type,
       c.udt_name, c.is_nullable, c.column_default
from information_schema.columns c
where c.table_schema = 'public'
  and (
    c.table_name ilike '%aviator%' or c.table_name ilike '%jetx%'
    or c.table_name ilike '%minos%' or c.table_name ilike '%keno%'
    or c.table_name ilike '%virtual%' or c.table_name ilike '%wallet%'
    or c.table_name ilike '%bet%' or c.table_name ilike '%cash%'
    or c.table_name = 'profiles'
  )
order by c.table_name, c.ordinal_position;

-- 2) Toutes les signatures et types de retour des RPC KLSBET.
select n.nspname as schema_name, p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments,
       pg_get_function_result(p.oid) as result_type,
       p.prosecdef as security_definer,
       p.provolatile as volatility
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname like 'klsbet_%'
order by p.proname, arguments;

-- 3) Définitions exactes des fonctions existantes appelées par l'application.
-- Copier les résultats complets, en particulier les fonctions de jeux et Admin.
select p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments,
       pg_get_functiondef(p.oid) as function_definition
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname = any (array[
    'klsbet_my_admin_access', 'klsbet_admin_overview',
    'klsbet_admin_users', 'klsbet_admin_users_page',
    'klsbet_admin_audit_log', 'klsbet_admin_cash_requests',
    'klsbet_admin_review_cash_request', 'klsbet_admin_update_user',
    'klsbet_keno_play', 'klsbet_keno_history', 'klsbet_keno_analytics',
    'klsbet_minos_start', 'klsbet_minos_pick', 'klsbet_minos_cashout',
    'klsbet_minos_history', 'klsbet_minos_analytics',
    'klsbet_aviator_state', 'klsbet_aviator_place_bet',
    'klsbet_aviator_cashout', 'klsbet_aviator_my_bets',
    'klsbet_aviator_list_proofs', 'klsbet_aviator_get_proof',
    'klsbet_jetx_live', 'klsbet_jetx_place_bet', 'klsbet_jetx_cashout',
    'klsbet_jetx_my_bets', 'klsbet_jetx_my_active_bet', 'klsbet_jetx_bets',
    'klsbet_virtual_my_bets_with_results', 'klsbet_virtual_v1_get_matches',
    'klsbet_virtual_v4_place_bet', 'klsbet_virtual_v10_sync_live_events'
  ])
order by p.proname, arguments;

-- 4) Contraintes et index des tables de jeu / wallet / transaction.
select tc.table_name, tc.constraint_name, tc.constraint_type,
       kcu.column_name, ccu.table_name as foreign_table_name,
       ccu.column_name as foreign_column_name
from information_schema.table_constraints tc
left join information_schema.key_column_usage kcu
  on tc.constraint_schema = kcu.constraint_schema
 and tc.constraint_name = kcu.constraint_name
left join information_schema.constraint_column_usage ccu
  on ccu.constraint_schema = tc.constraint_schema
 and ccu.constraint_name = tc.constraint_name
where tc.constraint_schema = 'public'
  and (tc.table_name ilike '%aviator%' or tc.table_name ilike '%jetx%'
    or tc.table_name ilike '%minos%' or tc.table_name ilike '%keno%'
    or tc.table_name ilike '%virtual%' or tc.table_name ilike '%wallet%'
    or tc.table_name ilike '%bet%' or tc.table_name ilike '%cash%'
    or tc.table_name = 'profiles')
order by tc.table_name, tc.constraint_type, tc.constraint_name;

-- 5) Politiques RLS des tables concernées.
select schemaname, tablename, policyname, permissive,
       roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and (tablename ilike '%aviator%' or tablename ilike '%jetx%'
    or tablename ilike '%minos%' or tablename ilike '%keno%'
    or tablename ilike '%virtual%' or tablename ilike '%wallet%'
    or tablename ilike '%bet%' or tablename ilike '%cash%'
    or tablename = 'profiles')
order by tablename, policyname;
