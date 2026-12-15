-- KLSBET Aviator GM — provably-fair commitment layer
-- Creates a cryptographic server seed per round, publishes its SHA-256
-- commitment, derives the crash point deterministically, and exposes a verifier.
-- Existing bets, wallets, cashout functions and round timing are not changed.
-- Requires pgcrypto in the extensions schema.

begin;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.klsbet_aviator_round_proofs (
  round_id uuid primary key references public.klsbet_aviator_rounds(id) on delete cascade,
  round_no bigint not null unique,
  server_seed text not null,
  server_seed_hash text not null,
  client_seed text not null,
  nonce bigint not null,
  distribution_version text not null default 'v2-65-25-9-0.9-0.1',
  created_at timestamptz not null default now()
);

revoke all on private.klsbet_aviator_round_proofs from public, anon, authenticated;

-- BEFORE trigger: set only the outcome. Do not insert the proof row here:
-- the parent round does not exist yet, so its foreign key would fail.
create or replace function private.klsbet_aviator_prepare_round()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_seed text;
  v_client_seed constant text := 'KLSBET-AVIATOR-GM-PUBLIC-V1';
  v_digest bytea;
  v_roll bigint;
  v_bucket integer;
  v_offset integer;
begin
  v_seed := encode(extensions.gen_random_bytes(32), 'hex');
  v_digest := extensions.hmac(
    convert_to(v_client_seed || ':' || new.round_no::text, 'UTF8'),
    decode(v_seed, 'hex'),
    'sha256'
  );
  v_roll := ('x' || substr(encode(v_digest, 'hex'), 1, 14))::bit(56)::bigint;
  v_bucket := mod(v_roll, 1000000)::integer;

  if v_bucket < 650000 then
    v_offset := mod(v_roll / 1000000, 99)::integer;
    new.crash_at := (101 + v_offset)::numeric / 100;
  elsif v_bucket < 900000 then
    v_offset := mod(v_roll / 1000000, 300)::integer;
    new.crash_at := (200 + v_offset)::numeric / 100;
  elsif v_bucket < 990000 then
    v_offset := mod(v_roll / 1000000, 500)::integer;
    new.crash_at := (500 + v_offset)::numeric / 100;
  elsif v_bucket < 999000 then
    v_offset := mod(v_roll / 1000000, 4000)::integer;
    new.crash_at := (1000 + v_offset)::numeric / 100;
  else
    v_offset := mod(v_roll / 1000000, 95001)::integer;
    new.crash_at := (5000 + v_offset)::numeric / 100;
  end if;

  return new;
end;
$function$;

revoke all on function private.klsbet_aviator_prepare_round() from public, anon, authenticated;

-- AFTER trigger: parent round now exists, so the proof row's FK is valid.
create or replace function private.klsbet_aviator_store_round_proof()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_seed text;
  v_client_seed constant text := 'KLSBET-AVIATOR-GM-PUBLIC-V1';
begin
  -- Recompute the same seed is impossible; the BEFORE trigger stores it
  -- temporarily in a transaction-local setting for this AFTER trigger.
  v_seed := current_setting('klsbet.aviator_server_seed', true);
  if v_seed is null or v_seed = '' then
    raise exception 'Provably Fair seed manquant pour le tour %', new.round_no;
  end if;

  insert into private.klsbet_aviator_round_proofs(
    round_id, round_no, server_seed, server_seed_hash,
    client_seed, nonce, distribution_version
  ) values (
    new.id,
    new.round_no,
    v_seed,
    encode(extensions.digest(convert_to(v_seed, 'UTF8'), 'sha256'), 'hex'),
    v_client_seed,
    new.round_no,
    'v2-65-25-9-0.9-0.1'
  );

  perform set_config('klsbet.aviator_server_seed', '', true);
  return new;
end;
$function$;

revoke all on function private.klsbet_aviator_store_round_proof() from public, anon, authenticated;

-- Replace prepare function to retain seed transaction-locally for AFTER trigger.
create or replace function private.klsbet_aviator_prepare_round()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_seed text;
  v_client_seed constant text := 'KLSBET-AVIATOR-GM-PUBLIC-V1';
  v_digest bytea;
  v_roll bigint;
  v_bucket integer;
  v_offset integer;
begin
  v_seed := encode(extensions.gen_random_bytes(32), 'hex');
  perform set_config('klsbet.aviator_server_seed', v_seed, true);
  v_digest := extensions.hmac(
    convert_to(v_client_seed || ':' || new.round_no::text, 'UTF8'),
    decode(v_seed, 'hex'),
    'sha256'
  );
  v_roll := ('x' || substr(encode(v_digest, 'hex'), 1, 14))::bit(56)::bigint;
  v_bucket := mod(v_roll, 1000000)::integer;

  if v_bucket < 650000 then
    v_offset := mod(v_roll / 1000000, 99)::integer;
    new.crash_at := (101 + v_offset)::numeric / 100;
  elsif v_bucket < 900000 then
    v_offset := mod(v_roll / 1000000, 300)::integer;
    new.crash_at := (200 + v_offset)::numeric / 100;
  elsif v_bucket < 990000 then
    v_offset := mod(v_roll / 1000000, 500)::integer;
    new.crash_at := (500 + v_offset)::numeric / 100;
  elsif v_bucket < 999000 then
    v_offset := mod(v_roll / 1000000, 4000)::integer;
    new.crash_at := (1000 + v_offset)::numeric / 100;
  else
    v_offset := mod(v_roll / 1000000, 95001)::integer;
    new.crash_at := (5000 + v_offset)::numeric / 100;
  end if;
  return new;
end;
$function$;

drop trigger if exists klsbet_aviator_provably_fair_before_insert on public.klsbet_aviator_rounds;
drop trigger if exists klsbet_aviator_provably_fair_after_insert on public.klsbet_aviator_rounds;

create trigger klsbet_aviator_provably_fair_before_insert
before insert on public.klsbet_aviator_rounds
for each row execute function private.klsbet_aviator_prepare_round();

create trigger klsbet_aviator_provably_fair_after_insert
after insert on public.klsbet_aviator_rounds
for each row execute function private.klsbet_aviator_store_round_proof();

-- Players can see the commitment while live; server seed is disclosed only
-- after status='crashed'. Older rounds correctly report unavailable.
create or replace function public.klsbet_aviator_get_proof(p_round_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_round public.klsbet_aviator_rounds;
  v_proof private.klsbet_aviator_round_proofs;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise.';
  end if;

  select * into v_round
  from public.klsbet_aviator_rounds
  where id = p_round_id;
  if not found then
    raise exception 'Tour introuvable.';
  end if;

  select * into v_proof
  from private.klsbet_aviator_round_proofs
  where round_id = p_round_id;
  if not found then
    return jsonb_build_object('available', false, 'message', 'Preuve indisponible pour ce tour ancien.');
  end if;

  return jsonb_build_object(
    'available', true,
    'round_no', v_proof.round_no,
    'server_seed_hash', v_proof.server_seed_hash,
    'client_seed', v_proof.client_seed,
    'nonce', v_proof.nonce,
    'distribution_version', v_proof.distribution_version,
    'crash_at', case when v_round.status = 'crashed' then v_round.crash_at else null end,
    'server_seed', case when v_round.status = 'crashed' then v_proof.server_seed else null end,
    'revealed', (v_round.status = 'crashed')
  );
end;
$function$;

revoke all on function public.klsbet_aviator_get_proof(uuid) from public, anon;
grant execute on function public.klsbet_aviator_get_proof(uuid) to authenticated;

commit;
