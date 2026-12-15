-- Résultats partagés Foot Virtuel, affichés dans Mes Paris.
-- Cette migration ne crée aucun pari et ne débite/crédite aucun portefeuille.

create table if not exists public.klsbet_virtual_match_results (
  match_id text primary key,
  competition text not null,
  home_team text not null,
  away_team text not null,
  match_status text not null default 'scheduled'
    check (match_status in ('scheduled', 'live', 'finished', 'cancelled')),
  home_score integer,
  away_score integer,
  scheduled_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  result_updated_at timestamptz not null default now(),
  check ((home_score is null and away_score is null) or (home_score >= 0 and away_score >= 0)),
  check (match_status <> 'finished' or (home_score is not null and away_score is not null and finished_at is not null))
);

create index if not exists klsbet_virtual_results_status_time_idx
  on public.klsbet_virtual_match_results(match_status, scheduled_at desc);

alter table public.klsbet_virtual_match_results enable row level security;
revoke all on public.klsbet_virtual_match_results from anon, authenticated;
grant select, insert, update, delete on public.klsbet_virtual_match_results to service_role;

-- Écriture réservée au backend de confiance (service role), jamais au navigateur.
-- Le client authentifié ne peut lire que ses propres tickets via la fonction ci-dessous.
create or replace function public.klsbet_virtual_my_bets_with_results(p_limit integer default 100)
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
  settled_at timestamptz,
  match_status text,
  home_score integer,
  away_score integer,
  result_updated_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select b.id, b.match_id, b.competition, b.home_team, b.away_team,
         b.market, b.selection, b.odds, b.stake, b.potential_payout,
         b.payout, b.status, b.created_at, b.settled_at,
         r.match_status, r.home_score, r.away_score, r.result_updated_at
  from public.klsbet_virtual_bets b
  left join public.klsbet_virtual_match_results r on r.match_id = b.match_id
  where auth.uid() is not null and b.user_id = auth.uid()
  order by b.created_at desc
  limit greatest(1, least(coalesce(p_limit, 100), 100));
$$;

revoke all on function public.klsbet_virtual_my_bets_with_results(integer) from public, anon;
grant execute on function public.klsbet_virtual_my_bets_with_results(integer) to authenticated;
