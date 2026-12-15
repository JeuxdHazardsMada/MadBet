-- KLSBET Foot Virtuel V6
-- Synchronisation Realtime + règlement automatique des tickets terminés.
-- Prérequis : migrations V1, V4 et V5 déjà appliquées.
-- Exécuter ce script avec le rôle postgres depuis Supabase SQL Editor.

begin;

-- Supabase Cron utilise pg_cron. L'extension peut déjà être activée dans le projet.
create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

-- Un seul job nommé : une nouvelle exécution de cette migration met à jour le job.
-- La fonction V5 ne traite que les tickets dont tous les matchs sont terminés/annulés.
select cron.schedule(
  'klsbet-virtual-ticket-settlement-v6',
  '* * * * *',
  $job$select public.klsbet_virtual_v5_settle_finished_tickets(100);$job$
);

-- Active les changements Realtime pour les matchs et événements, si la publication
-- Supabase standard existe. Si elle n'existe pas, le frontend garde le polling 15 s.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'klsbet_virtual_match_results'
    ) then
      alter publication supabase_realtime add table public.klsbet_virtual_match_results;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'klsbet_virtual_match_events'
    ) then
      alter publication supabase_realtime add table public.klsbet_virtual_match_events;
    end if;
  end if;
end;
$$;

commit;

-- Contrôle du job après installation :
-- select jobid, jobname, schedule, command, active
-- from cron.job where jobname = 'klsbet-virtual-ticket-settlement-v6';
-- Contrôle des dernières exécutions :
-- select j.jobname, r.status, r.start_time, r.end_time, r.return_message
-- from cron.job j join cron.job_run_details r using (jobid)
-- where j.jobname = 'klsbet-virtual-ticket-settlement-v6'
-- order by r.start_time desc limit 10;
