-- KLSBET PATCH 7 — PROVABLY FAIR PROOF RETENTION
-- Prevent ordinary SQL DELETE/TRUNCATE operations from removing proof rows.
-- This migration does not change RNG, crash_at, wallets, bets or cashout.
-- Apply after PATCH 1 (proof table) and PATCH 5 (immutability), if installed.

begin;

-- Defense in depth: client-facing roles and the service role receive no
-- destructive privileges on the private proof ledger.
revoke all on table private.klsbet_aviator_round_proofs
  from public, anon, authenticated, service_role;
revoke all on schema private from public, anon, authenticated;

-- Row-level guard also blocks deletes performed through privileged functions
-- that run with a role subject to triggers. Table owners/superusers can still
-- disable triggers; this is not protection against a fully privileged DBA.
create or replace function private.klsbet_aviator_guard_proof_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  raise exception 'Preuve Provably Fair conservée : suppression interdite.';
end;
$function$;

revoke all on function private.klsbet_aviator_guard_proof_delete()
  from public, anon, authenticated, service_role;

drop trigger if exists klsbet_aviator_proof_no_delete
  on private.klsbet_aviator_round_proofs;
create trigger klsbet_aviator_proof_no_delete
before delete on private.klsbet_aviator_round_proofs
for each row execute function private.klsbet_aviator_guard_proof_delete();

commit;

-- POST-INSTALL CHECK 1: expected one non-internal DELETE trigger.
select t.tgname, pg_get_triggerdef(t.oid) as trigger_definition
from pg_trigger t
where t.tgrelid = 'private.klsbet_aviator_round_proofs'::regclass
  and not t.tgisinternal
  and t.tgname = 'klsbet_aviator_proof_no_delete';

-- POST-INSTALL CHECK 2: expected zero rows for destructive grants to API roles.
select grantee, privilege_type
from information_schema.role_table_grants
where table_schema = 'private'
  and table_name = 'klsbet_aviator_round_proofs'
  and grantee in ('anon', 'authenticated', 'service_role', 'public')
  and privilege_type in ('DELETE', 'TRUNCATE');

-- Note: PostgreSQL does not expose TRUNCATE in role_table_grants consistently
-- across versions. Check effective privileges explicitly; expected false/false.
select
  has_table_privilege('anon', 'private.klsbet_aviator_round_proofs', 'DELETE') as anon_can_delete,
  has_table_privilege('authenticated', 'private.klsbet_aviator_round_proofs', 'DELETE') as authenticated_can_delete,
  has_table_privilege('service_role', 'private.klsbet_aviator_round_proofs', 'DELETE') as service_role_can_delete,
  has_table_privilege('anon', 'private.klsbet_aviator_round_proofs', 'TRUNCATE') as anon_can_truncate,
  has_table_privilege('authenticated', 'private.klsbet_aviator_round_proofs', 'TRUNCATE') as authenticated_can_truncate,
  has_table_privilege('service_role', 'private.klsbet_aviator_round_proofs', 'TRUNCATE') as service_role_can_truncate;
