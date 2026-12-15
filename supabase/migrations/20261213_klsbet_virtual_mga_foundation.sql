-- KLSBET Foot Virtuel: fondation sécurisée, à appliquer d'abord en environnement de test.
-- Cette migration NE déverrouille PAS les mises en argent réel. Elle prépare les tables
-- partagées et le ledger. L'activation exige un backend serveur audité et une validation légale.

create table if not exists public.klsbet_virtual_matches (
  match_id text primary key,
  competition_id text not null,
  competition_name text not null,
  home_team text not null,
  away_team text not null,
  scheduled_at timestamptz not null,
  match_status text not null default 'upcoming'
    check (match_status in ('upcoming','live','finished','cancelled')),
  home_score integer,
  away_score integer,
  events jsonb not null default '[]'::jsonb,
  markets jsonb not null default '{}'::jsonb,
  result_version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((home_score is null and away_score is null) or (home_score >= 0 and away_score >= 0)),
  check (match_status <> 'finished' or (home_score is not null and away_score is not null))
);
create index if not exists klsbet_virtual_matches_status_time_idx
  on public.klsbet_virtual_matches(match_status, scheduled_at);

create table if not exists public.klsbet_virtual_bet_legs (
  id uuid primary key default gen_random_uuid(),
  bet_id uuid not null,
  match_id text not null references public.klsbet_virtual_matches(match_id),
  market_id text not null,
  selection_id text not null,
  odds numeric(10,3) not null check (odds > 1),
  created_at timestamptz not null default now(),
  unique (bet_id, match_id)
);

alter table public.klsbet_virtual_bets
  add column if not exists combined_odds numeric(12,4),
  add column if not exists idempotency_key uuid,
  add column if not exists settled_by text;
create unique index if not exists klsbet_virtual_bets_idempotency_uidx
  on public.klsbet_virtual_bets(user_id, idempotency_key)
  where idempotency_key is not null;

create table if not exists public.klsbet_virtual_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  bet_id uuid not null references public.klsbet_virtual_bets(id) on delete restrict,
  entry_type text not null check (entry_type in ('stake_debit','payout_credit','stake_refund')),
  amount bigint not null check (amount > 0),
  created_at timestamptz not null default now(),
  unique (bet_id, entry_type)
);
create index if not exists klsbet_virtual_ledger_user_idx
  on public.klsbet_virtual_ledger(user_id, created_at desc);

alter table public.klsbet_virtual_matches enable row level security;
alter table public.klsbet_virtual_bet_legs enable row level security;
alter table public.klsbet_virtual_ledger enable row level security;
revoke all on public.klsbet_virtual_matches, public.klsbet_virtual_bet_legs,
  public.klsbet_virtual_ledger from anon, authenticated;
grant select on public.klsbet_virtual_matches to authenticated;

-- Read-only matches: data is written only by trusted backend/service_role.
create policy klsbet_virtual_matches_authenticated_read
  on public.klsbet_virtual_matches for select to authenticated using (true);

-- No client-side direct writes to bets, legs, ledger or wallet.
revoke insert, update, delete on public.klsbet_virtual_bets from anon, authenticated;
revoke all on public.klsbet_virtual_bet_legs, public.klsbet_virtual_ledger from anon, authenticated;

-- Settlement function is deliberately not exposed to authenticated users.
-- A trusted, audited backend may call a future settlement routine using service_role.
