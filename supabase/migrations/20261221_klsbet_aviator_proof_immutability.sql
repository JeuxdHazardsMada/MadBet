-- KLSBET PATCH 5 — Protect committed Aviator outcomes and proof records.
-- This migration does NOT change RNG, round creation, bets, wallets or cashout.
-- Apply only after PATCH 1 (proof table + prepare/store triggers) is installed.

begin;

-- Once a round is inserted, its committed outcome must never be rewritten.
-- Existing game RPCs only update status/crashed_at, so those operations remain valid.
create or replace function private.klsbet_aviator_guard_round_outcome()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.crash_at is distinct from old.crash_at then
    raise exception 'Résultat Aviator verrouillé : crash_at ne peut pas être modifié.';
  end if;
  if new.round_no is distinct from old.round_no then
    raise exception 'Numéro de tour verrouillé : round_no ne peut pas être modifié.';
  end if;
  return new;
end;
$function$;

revoke all on function private.klsbet_aviator_guard_round_outcome() from public, anon, authenticated;
drop trigger if exists klsbet_aviator_round_outcome_immutable on public.klsbet_aviator_rounds;
create trigger klsbet_aviator_round_outcome_immutable
before update of crash_at, round_no on public.klsbet_aviator_rounds
for each row execute function private.klsbet_aviator_guard_round_outcome();

-- A proof is append-only: no authenticated client or application role may
-- rewrite the seed, commitment, nonce, client seed or distribution version.
create or replace function private.klsbet_aviator_guard_proof_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  raise exception 'Preuve Provably Fair verrouillée : modification interdite.';
end;
$function$;

revoke all on function private.klsbet_aviator_guard_proof_update() from public, anon, authenticated;
drop trigger if exists klsbet_aviator_proof_immutable on private.klsbet_aviator_round_proofs;
create trigger klsbet_aviator_proof_immutable
before update on private.klsbet_aviator_round_proofs
for each row execute function private.klsbet_aviator_guard_proof_update();

commit;

-- POST-INSTALL CHECKS (run separately in Supabase SQL Editor):
-- 1) Confirm both guards exist:
-- select n.nspname, c.relname, t.tgname
-- from pg_trigger t
-- join pg_class c on c.oid=t.tgrelid
-- join pg_namespace n on n.oid=c.relnamespace
-- where not t.tgisinternal
--   and t.tgname in ('klsbet_aviator_round_outcome_immutable','klsbet_aviator_proof_immutable');
-- Expected: 2 rows.
-- 2) Confirm proof rows are not directly exposed to client roles:
-- select grantee, privilege_type
-- from information_schema.role_table_grants
-- where table_schema='private' and table_name='klsbet_aviator_round_proofs'
--   and grantee in ('anon','authenticated','public');
-- Expected: 0 rows.
