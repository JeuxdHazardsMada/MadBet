-- KLSBET PATCH 9 — AUDIT FINAL EN LECTURE SEULE
-- Exécuter les blocs SELECT séparément dans Supabase SQL Editor.
-- Aucun INSERT / UPDATE / DELETE / ALTER / DROP n'est effectué.
-- Les anciens tours antérieurs au PATCH 1 peuvent légitimement ne pas avoir de preuve.

-- A) Vérifier la présence des triggers attendus après PATCH 1, 5 et 7.
SELECT n.nspname AS schema_name, c.relname AS table_name, t.tgname AS trigger_name,
       pg_get_triggerdef(t.oid) AS definition
FROM pg_trigger t
JOIN pg_class c ON c.oid=t.tgrelid
JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE NOT t.tgisinternal
  AND ((n.nspname='public' AND c.relname='klsbet_aviator_rounds'
        AND t.tgname IN ('klsbet_aviator_provably_fair_before_insert',
                         'klsbet_aviator_provably_fair_after_insert',
                         'klsbet_aviator_round_outcome_immutable'))
    OR (n.nspname='private' AND c.relname='klsbet_aviator_round_proofs'
        AND t.tgname IN ('klsbet_aviator_proof_immutable','klsbet_aviator_proof_no_delete')))
ORDER BY schema_name, table_name, trigger_name;
-- Attendu si tous les patches SQL sont installés : 5 lignes.

-- B) Vérifier que les API roles ne peuvent pas lire ou modifier directement les preuves.
SELECT role_name,
       has_table_privilege(role_name, 'private.klsbet_aviator_round_proofs', 'SELECT') AS can_select,
       has_table_privilege(role_name, 'private.klsbet_aviator_round_proofs', 'INSERT') AS can_insert,
       has_table_privilege(role_name, 'private.klsbet_aviator_round_proofs', 'UPDATE') AS can_update,
       has_table_privilege(role_name, 'private.klsbet_aviator_round_proofs', 'DELETE') AS can_delete,
       has_table_privilege(role_name, 'private.klsbet_aviator_round_proofs', 'TRUNCATE') AS can_truncate
FROM (VALUES ('anon'),('authenticated'),('service_role')) AS roles(role_name);
-- Attendu : false partout pour les trois rôles API. Les fonctions SECURITY DEFINER restent le chemin contrôlé.

-- C) Vérifier que chaque preuve a un hash SHA-256 cohérent et un crash point cohérent.
-- Attendu : zéro ligne. Utilise la même clé HMAC binaire (decode(seed,'hex')) et le même calcul que PATCH 1.
WITH material AS (
  SELECT p.round_id,p.round_no,p.server_seed,p.server_seed_hash,p.client_seed,p.nonce,
         r.status,r.crash_at,
         encode(extensions.digest(convert_to(p.server_seed,'UTF8'),'sha256'),'hex') AS hash_calc,
         encode(extensions.hmac(convert_to(p.client_seed||':'||p.nonce::text,'UTF8'),
                                decode(p.server_seed,'hex'),'sha256'),'hex') AS mac
  FROM private.klsbet_aviator_round_proofs p
  JOIN public.klsbet_aviator_rounds r ON r.id=p.round_id
), roll AS (
  SELECT *,('x'||substr(mac,1,14))::bit(56)::bigint AS n FROM material
), expected AS (
  SELECT *,
    CASE
      WHEN mod(n,1000000)<650000 THEN (101+mod(n/1000000,99))::numeric/100
      WHEN mod(n,1000000)<900000 THEN (200+mod(n/1000000,300))::numeric/100
      WHEN mod(n,1000000)<990000 THEN (500+mod(n/1000000,500))::numeric/100
      WHEN mod(n,1000000)<999000 THEN (1000+mod(n/1000000,4000))::numeric/100
      ELSE (5000+mod(n/1000000,95001))::numeric/100
    END AS crash_calc
  FROM roll
)
SELECT round_no,round_id,status,server_seed_hash,hash_calc,crash_at,crash_calc,
       CASE WHEN server_seed_hash IS DISTINCT FROM hash_calc THEN 'HASH_MISMATCH'
            ELSE 'CRASH_MISMATCH' END AS issue
FROM expected
WHERE server_seed_hash IS DISTINCT FROM hash_calc
   OR (status='crashed' AND crash_at IS DISTINCT FROM crash_calc)
ORDER BY round_no DESC;

-- D) Identifier les tours sans preuve. Examiner uniquement ceux créés APRÈS l'installation du PATCH 1.
SELECT r.round_no,r.id AS round_id,r.status,r.created_at
FROM public.klsbet_aviator_rounds r
LEFT JOIN private.klsbet_aviator_round_proofs p ON p.round_id=r.id
WHERE p.round_id IS NULL
ORDER BY r.round_no DESC
LIMIT 200;

-- E) Vérifier l'unicité et les champs obligatoires. Attendu : zéro ligne.
SELECT round_no,count(*) AS proof_count
FROM private.klsbet_aviator_round_proofs
GROUP BY round_no HAVING count(*)<>1
UNION ALL
SELECT round_no,0
FROM private.klsbet_aviator_round_proofs
WHERE server_seed IS NULL OR server_seed_hash IS NULL
   OR client_seed IS NULL OR nonce IS NULL;

-- F) Vérifier l'accès aux RPCs prévues. Attendu : authenticated=true, anon=false.
SELECT routine_name,
       has_function_privilege('authenticated', 'public.'||routine_name||'(uuid)', 'EXECUTE') AS authenticated_can_execute,
       has_function_privilege('anon', 'public.'||routine_name||'(uuid)', 'EXECUTE') AS anon_can_execute
FROM (VALUES ('klsbet_aviator_get_proof')) AS f(routine_name);
