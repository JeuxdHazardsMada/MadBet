-- Diagnostic complémentaire : inventaire complet des tables et fonctions de jeux.
-- Exécuter dans Supabase SQL Editor et renvoyer les résultats.
select table_name, column_name, data_type, is_nullable
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;

select n.nspname as schema_name,
       p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments,
       pg_get_function_result(p.oid) as result_type
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname like 'klsbet_%'
order by p.proname;
