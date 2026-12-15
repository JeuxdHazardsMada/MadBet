-- KLSBET Foot Virtuel V1 — fondation des matchs partagés.
-- Cette V1 ne crée PAS de paris et ne touche PAS aux portefeuilles MGA.
-- À appliquer après les migrations Foot Virtuel déjà présentes dans le projet.

begin;

-- Étend la table de résultats partagés déjà présente dans le projet.
alter table public.klsbet_virtual_match_results
  add column if not exists competition_id text,
  add column if not exists home_team_id text,
  add column if not exists away_team_id text,
  add column if not exists market_data jsonb not null default '{}'::jsonb,
  add column if not exists events jsonb not null default '[]'::jsonb,
  add column if not exists match_minute integer not null default 0,
  add column if not exists version integer not null default 1;

alter table public.klsbet_virtual_match_results
  drop constraint if exists klsbet_virtual_match_minute_check;
alter table public.klsbet_virtual_match_results
  add constraint klsbet_virtual_match_minute_check
  check (match_minute between 0 and 120);

create index if not exists klsbet_virtual_matches_schedule_idx
  on public.klsbet_virtual_match_results(match_status, scheduled_at asc);

create index if not exists klsbet_virtual_matches_competition_idx
  on public.klsbet_virtual_match_results(competition_id, scheduled_at asc);

-- Journal des événements de match : buts, cartons et événements affichables.
create table if not exists public.klsbet_virtual_match_events (
  id bigint generated always as identity primary key,
  match_id text not null references public.klsbet_virtual_match_results(match_id) on delete cascade,
  event_minute integer not null check (event_minute between 0 and 120),
  event_type text not null check (event_type in ('goal','yellow_card','red_card','period_start','half_time','full_time')),
  team_side text check (team_side in ('home','away')),
  player_name text,
  description text,
  created_at timestamptz not null default now()
);

create index if not exists klsbet_virtual_match_events_match_idx
  on public.klsbet_virtual_match_events(match_id, event_minute asc, id asc);

alter table public.klsbet_virtual_match_events enable row level security;
revoke all on public.klsbet_virtual_match_events from anon, authenticated;
grant select, insert, update, delete on public.klsbet_virtual_match_events to service_role;

-- Les utilisateurs authentifiés peuvent consulter les matchs communs.
-- L'écriture reste réservée au backend de confiance / service_role.
alter table public.klsbet_virtual_match_results enable row level security;
revoke all on public.klsbet_virtual_match_results from anon, authenticated;
grant select on public.klsbet_virtual_match_results to authenticated;
grant select, insert, update, delete on public.klsbet_virtual_match_results to service_role;

drop policy if exists klsbet_virtual_matches_authenticated_read on public.klsbet_virtual_match_results;
create policy klsbet_virtual_matches_authenticated_read
  on public.klsbet_virtual_match_results
  for select to authenticated
  using (true);

-- Lecture des matchs à venir et en direct, avec événements associés.
create or replace function public.klsbet_virtual_v1_get_matches(p_status text default 'all', p_limit integer default 100)
returns table (
  match_id text,
  competition text,
  competition_id text,
  home_team text,
  away_team text,
  match_status text,
  home_score integer,
  away_score integer,
  scheduled_at timestamptz,
  started_at timestamptz,
  finished_at timestamptz,
  match_minute integer,
  market_data jsonb,
  events jsonb,
  result_updated_at timestamptz
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    m.match_id, m.competition, m.competition_id, m.home_team, m.away_team,
    m.match_status, m.home_score, m.away_score, m.scheduled_at,
    m.started_at, m.finished_at, m.match_minute, m.market_data,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'minute', e.event_minute,
        'type', e.event_type,
        'team', e.team_side,
        'player', e.player_name,
        'description', e.description
      ) order by e.event_minute, e.id)
      from public.klsbet_virtual_match_events e
      where e.match_id = m.match_id
    ), '[]'::jsonb),
    m.result_updated_at
  from public.klsbet_virtual_match_results m
  where auth.uid() is not null
    and (
      p_status = 'all'
      or (p_status = 'upcoming' and m.match_status = 'scheduled')
      or (p_status = 'live' and m.match_status = 'live')
      or (p_status = 'finished' and m.match_status = 'finished')
    )
  order by
    case when m.match_status = 'live' then 0 else 1 end,
    m.scheduled_at asc nulls last
  limit greatest(1, least(coalesce(p_limit, 100), 200));
$$;

revoke all on function public.klsbet_virtual_v1_get_matches(text, integer) from public, anon;
grant execute on function public.klsbet_virtual_v1_get_matches(text, integer) to authenticated;

commit;
