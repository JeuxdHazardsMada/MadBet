-- MADBET / FOOT VIRTUEL — diagnostic en lecture seule
-- Exécuter dans Supabase > SQL Editor puis transmettre les résultats.

-- 1) Vérifier les fonctions utilisées par l'application et le moteur.
select p.proname as function_name,
       pg_get_function_identity_arguments(p.oid) as arguments
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in (
    'klsbet_virtual_v1_get_matches',
    'klsbet_virtual_v4_place_bet',
    'klsbet_virtual_v7_engine_tick',
    'klsbet_virtual_v10_sync_live_events',
    'madbet_game_is_enabled'
  )
order by p.proname;

-- 2) Vérifier si le cron du moteur virtuel est actif.
select jobid, jobname, schedule, command, active
from cron.job
where jobname ilike '%virtual%'
order by jobid;

-- 3) Compter les matchs par statut.
select match_status, count(*) as total
from public.klsbet_virtual_match_results
group by match_status
order by match_status;

-- 4) Voir les rencontres programmées et en cours les plus récentes.
select match_id, competition, home_team, away_team, match_status,
       home_score, away_score, match_minute, scheduled_at, started_at
from public.klsbet_virtual_match_results
where match_status in ('scheduled', 'live')
order by scheduled_at
limit 40;

-- 5) Vérifier que les événements sont bien enregistrés.
select event_type, count(*) as total
from public.klsbet_virtual_match_events
group by event_type
order by event_type;
