-- KLSBET PATCH 6 — READ-ONLY PROVABLY FAIR INTEGRITY VERIFICATION
-- No INSERT/UPDATE/DELETE/DDL. Run each SELECT separately in Supabase SQL Editor.
-- Requires PATCH 1 proof table and pgcrypto functions in schema extensions.

-- QUERY 1: verify every stored seed hash, HMAC-derived crash point and commitment.
-- Expected: zero rows. Only completed rounds are checked for crash_at equality.
WITH material AS (
  SELECT
    p.round_id,
    p.round_no,
    p.server_seed,
    p.server_seed_hash,
    p.client_seed,
    p.nonce,
    r.status,
    r.crash_at,
    encode(extensions.digest(convert_to(p.server_seed, 'UTF8'), 'sha256'), 'hex') AS calculated_seed_hash,
    encode(
      extensions.hmac(
        convert_to(p.client_seed || ':' || p.nonce::text, 'UTF8'),
        decode(p.server_seed, 'hex'),
        'sha256'
      ),
      'hex'
    ) AS hmac_hex
  FROM private.klsbet_aviator_round_proofs p
  JOIN public.klsbet_aviator_rounds r ON r.id = p.round_id
), rolls AS (
  SELECT *, ('x' || substr(hmac_hex, 1, 14))::bit(56)::bigint AS roll
  FROM material
), expected AS (
  SELECT *, mod(roll, 1000000)::integer AS bucket,
    CASE
      WHEN mod(roll, 1000000) < 650000 THEN
        (101 + mod((roll / 1000000), 99))::numeric / 100
      WHEN mod(roll, 1000000) < 900000 THEN
        (200 + mod((roll / 1000000), 300))::numeric / 100
      WHEN mod(roll, 1000000) < 990000 THEN
        (500 + mod((roll / 1000000), 500))::numeric / 100
      WHEN mod(roll, 1000000) < 999000 THEN
        (1000 + mod((roll / 1000000), 4000))::numeric / 100
      ELSE
        (5000 + mod((roll / 1000000), 95001))::numeric / 100
    END AS calculated_crash_at
  FROM rolls
)
SELECT
  round_no,
  round_id,
  status,
  server_seed_hash,
  calculated_seed_hash,
  crash_at AS stored_crash_at,
  calculated_crash_at,
  CASE
    WHEN server_seed_hash IS DISTINCT FROM calculated_seed_hash THEN 'SEED_HASH_MISMATCH'
    WHEN status = 'crashed' AND crash_at IS DISTINCT FROM calculated_crash_at THEN 'CRASH_RESULT_MISMATCH'
    ELSE 'OK'
  END AS issue
FROM expected
WHERE server_seed_hash IS DISTINCT FROM calculated_seed_hash
   OR (status = 'crashed' AND crash_at IS DISTINCT FROM calculated_crash_at)
ORDER BY round_no DESC;

-- QUERY 2: list rounds without a proof. Older rounds created before PATCH 1
-- are expected here; review only rounds created after your PATCH 1 installation.
SELECT r.round_no, r.id AS round_id, r.status, r.created_at
FROM public.klsbet_aviator_rounds r
LEFT JOIN private.klsbet_aviator_round_proofs p ON p.round_id = r.id
WHERE p.round_id IS NULL
ORDER BY r.round_no DESC
LIMIT 200;

-- QUERY 3: verify proof metadata uniqueness and required values.
-- Expected: zero rows.
SELECT round_no, count(*) AS proof_count
FROM private.klsbet_aviator_round_proofs
GROUP BY round_no
HAVING count(*) <> 1
UNION ALL
SELECT round_no, 0 AS proof_count
FROM private.klsbet_aviator_round_proofs
WHERE server_seed IS NULL
   OR server_seed_hash IS NULL
   OR client_seed IS NULL
   OR nonce IS NULL;
