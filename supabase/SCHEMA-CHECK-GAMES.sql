-- Alefaso ao Supabase SQL Editor ary alefaso eto ny valiny.
-- Ity dia fanamarinana vakiana fotsiny: tsy manova na mamafa data.
SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name IN (
    'profiles', 'cash_wallets', 'cash_transactions'
  )
ORDER BY table_name, ordinal_position;

-- Lisitry ny fonctions RPC efa misy mifandraika amin'ireo jeux.
SELECT n.nspname AS schema_name,
       p.proname AS function_name,
       pg_get_function_identity_arguments(p.oid) AS arguments
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname LIKE 'klsbet_%'
  AND (p.proname LIKE '%keno%' OR p.proname LIKE '%minos%'
       OR p.proname LIKE '%jetx%' OR p.proname LIKE '%aviator%')
ORDER BY p.proname;
