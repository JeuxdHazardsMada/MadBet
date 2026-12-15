-- Historique Foot Virtuel par utilisateur (lecture seule côté client).
-- Aucun endpoint client d'insertion, aucun débit/crédit de portefeuille.
create table if not exists public.klsbet_virtual_bets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  match_id text not null,
  competition text not null,
  home_team text not null,
  away_team text not null,
  market text not null,
  selection text not null,
  odds numeric(10,3) not null check (odds > 1),
  stake bigint not null check (stake between 1000 and 10000),
  potential_payout bigint not null check (potential_payout >= 0),
  payout bigint not null default 0 check (payout >= 0),
  status text not null default 'pending' check (status in ('pending','won','lost','void')),
  created_at timestamptz not null default now(),
  settled_at timestamptz
);

create index if not exists klsbet_virtual_bets_user_created_idx
  on public.klsbet_virtual_bets(user_id, created_at desc);

alter table public.klsbet_virtual_bets enable row level security;
revoke all on public.klsbet_virtual_bets from anon, authenticated;

create or replace function public.klsbet_virtual_my_bets(p_limit integer default 100)
returns table (
  id uuid,
  match_id text,
  competition text,
  home_team text,
  away_team text,
  market text,
  selection text,
  odds numeric,
  stake bigint,
  potential_payout bigint,
  payout bigint,
  status text,
  created_at timestamptz,
  settled_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select b.id, b.match_id, b.competition, b.home_team, b.away_team,
         b.market, b.selection, b.odds, b.stake, b.potential_payout,
         b.payout, b.status, b.created_at, b.settled_at
  from public.klsbet_virtual_bets b
  where auth.uid() is not null and b.user_id = auth.uid()
  order by b.created_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 100));
$$;

revoke all on function public.klsbet_virtual_my_bets(integer) from public, anon;
grant execute on function public.klsbet_virtual_my_bets(integer) to authenticated;
