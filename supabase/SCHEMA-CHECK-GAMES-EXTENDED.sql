-- Exécuter dans Supabase SQL Editor et transmettre le résultat.
-- Inventaire des tables et colonnes nécessaires pour réparer les RPC de jeu sans deviner.
select table_name, column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema='public'
  and (table_name ilike '%aviator%' or table_name ilike '%jetx%'
    or table_name ilike '%minos%' or table_name ilike '%keno%'
    or table_name ilike '%wallet%' or table_name ilike '%bet%')
order by table_name, ordinal_position;

select n.nspname as schema_name, p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments,
       pg_get_function_result(p.oid) as result_type
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname like 'klsbet_%'
order by p.proname;
