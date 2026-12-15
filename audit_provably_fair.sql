-- KLSBET Aviator Provably Fair — READ-ONLY AUDIT
-- Run in Supabase SQL Editor as project owner.
-- This script does not modify tables, functions, triggers, wallets, or bets.

-- 1) Per-round integrity audit. Expected: zero rows.
with proof_material as (
  select
    p.round_id, p.round_no, p.server_seed, p.server_seed_hash,
    p.client_seed, p.nonce, p.distribution_version,
    r.status, r.crash_at,
    encode(extensions.digest(convert_to(p.server_seed, 'UTF8'), 'sha256'), 'hex') as recalculated_hash,
    encode(extensions.hmac(
      convert_to(p.client_seed || ':' || p.nonce::text, 'UTF8'),
      decode(p.server_seed, 'hex'), 'sha256'
    ), 'hex') as hmac_hex
  from private.klsbet_aviator_round_proofs p
  left join public.klsbet_aviator_rounds r on r.id = p.round_id
), derived as (
  select *,
    ('x' || substr(hmac_hex, 1, 14))::bit(56)::bigint as roll
  from proof_material
), expected as (
  select *, mod(roll, 1000000)::integer as bucket,
    case
      when mod(roll, 1000000) < 650000 then (101 + mod(roll / 1000000, 99))::numeric / 100
      when mod(roll, 1000000) < 900000 then (200 + mod(roll / 1000000, 300))::numeric / 100
      when mod(roll, 1000000) < 990000 then (500 + mod(roll / 1000000, 500))::numeric / 100
      when mod(roll, 1000000) < 999000 then (1000 + mod(roll / 1000000, 4000))::numeric / 100
      else (5000 + mod(roll / 1000000, 95001))::numeric / 100
    end as expected_crash_at
  from derived
)
select round_no, round_id, status,
  server_seed_hash, recalculated_hash,
  crash_at as stored_crash_at, expected_crash_at,
  case
    when status is null then 'ROUND_MISSING'
    when lower(server_seed_hash) <> recalculated_hash then 'HASH_MISMATCH'
    when status = 'crashed' and crash_at <> expected_crash_at then 'CRASH_RESULT_MISMATCH'
    when distribution_version <> 'v2-65-25-9-0.9-0.1' then 'UNKNOWN_DISTRIBUTION_VERSION'
    else 'OK'
  end as audit_result
from expected
where status is null
   or lower(server_seed_hash) <> recalculated_hash
   or (status = 'crashed' and crash_at <> expected_crash_at)
   or distribution_version <> 'v2-65-25-9-0.9-0.1'
order by round_no desc;

-- 2) Coverage and distribution report. Counts are observed history, not a guarantee
-- that a small sample will match theoretical percentages exactly.
with proof_material as (
  select p.round_id, p.round_no, p.server_seed, p.client_seed, p.nonce,
    r.status,
    encode(extensions.hmac(
      convert_to(p.client_seed || ':' || p.nonce::text, 'UTF8'),
      decode(p.server_seed, 'hex'), 'sha256'
    ), 'hex') as hmac_hex
  from private.klsbet_aviator_round_proofs p
  join public.klsbet_aviator_rounds r on r.id = p.round_id
), buckets as (
  select *, mod(('x' || substr(hmac_hex, 1, 14))::bit(56)::bigint, 1000000)::integer as bucket
  from proof_material
)
select
  count(*) as rounds_with_proof,
  count(*) filter (where status = 'crashed') as completed_rounds,
  count(*) filter (where status <> 'crashed') as not_yet_completed_rounds,
  count(*) filter (where bucket < 650000) as band_65_percent,
  count(*) filter (where bucket >= 650000 and bucket < 900000) as band_25_percent,
  count(*) filter (where bucket >= 900000 and bucket < 990000) as band_9_percent,
  count(*) filter (where bucket >= 990000 and bucket < 999000) as band_0_9_percent,
  count(*) filter (where bucket >= 999000) as band_0_1_percent
from buckets;

-- 3) Rounds without a corresponding proof. Expected: zero rows for rounds
-- created after the Provably Fair migration was successfully installed.
select r.round_no, r.id, r.status, r.created_at
from public.klsbet_aviator_rounds r
left join private.klsbet_aviator_round_proofs p on p.round_id = r.id
where p.round_id is null
order by r.round_no desc
limit 100;

-- 4) Duplicate proof nonces / round numbers. Expected: zero rows.
select round_no, count(*) as proof_count
from private.klsbet_aviator_round_proofs
group by round_no
having count(*) > 1
order by round_no desc;
