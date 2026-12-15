-- Exécuter ces requêtes de contrôle dans Supabase SQL Editor (rôle postgres).
select match_status, count(*) as total
from public.klsbet_virtual_match_results
group by match_status order by match_status;

select match_id, competition, home_team, away_team, match_status,
       home_score, away_score, match_minute, scheduled_at, started_at, finished_at
from public.klsbet_virtual_match_results
order by scheduled_at desc limit 30;

select e.match_id, e.event_minute, e.event_type, e.team_side, e.player_name
from public.klsbet_virtual_match_events e
order by e.created_at desc limit 50;

select * from public.klsbet_virtual_v7_engine_state;

select jobid, jobname, schedule, active
from cron.job where jobname='klsbet-virtual-engine-v7';

select j.jobname, r.status, r.start_time, r.end_time, r.return_message
from cron.job j join cron.job_run_details r using(jobid)
where j.jobname='klsbet-virtual-engine-v7'
order by r.start_time desc limit 10;
