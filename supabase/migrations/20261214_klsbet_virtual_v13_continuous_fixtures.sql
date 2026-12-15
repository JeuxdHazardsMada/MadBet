-- KLSBET Foot Virtuel V13 : maintenir au moins un match à venir par compétition.
-- Les rencontres sont virtuelles/générées par KLSBET, pas des calendriers officiels.
begin;

create or replace function public.klsbet_virtual_v13_ensure_upcoming()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  c record;
  h record;
  a record;
  v_bucket bigint;
  v_match_id text;
  v_home_odds numeric;
  v_draw_odds numeric;
  v_away_odds numeric;
  v_hash bytea;
  v_created integer := 0;
begin
  if current_user not in ('service_role','postgres','supabase_admin') then
    raise exception 'Accès moteur refusé.' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('klsbet-virtual-v13-fixtures'));
  v_bucket := floor(extract(epoch from date_trunc('minute',now()))/60)::bigint;

  for c in select competition_id from public.klsbet_virtual_v7_team_pool
           where active group by competition_id order by competition_id loop
    if exists (
      select 1 from public.klsbet_virtual_match_results m
      where m.competition_id=c.competition_id and m.match_status='scheduled'
        and m.scheduled_at > now()+interval '10 seconds'
    ) then continue; end if;

    select * into h from public.klsbet_virtual_v7_team_pool
      where active and competition_id=c.competition_id order by team_id limit 1;
    select * into a from public.klsbet_virtual_v7_team_pool
      where active and competition_id=c.competition_id and team_id<>h.team_id
      order by team_id offset (v_bucket % greatest(1,(select count(*)-1 from public.klsbet_virtual_v7_team_pool where active and competition_id=c.competition_id))) limit 1;
    if h.team_id is null or a.team_id is null then continue; end if;

    v_match_id := 'klsbet-v13-'||c.competition_id||'-'||v_bucket::text;
    v_hash := decode(md5(v_match_id||':odds'),'hex');
    v_home_odds := round(1.45+get_byte(v_hash,0)::numeric/255*1.65,2);
    v_draw_odds := round(2.75+get_byte(v_hash,1)::numeric/255*1.55,2);
    v_away_odds := round(1.55+get_byte(v_hash,2)::numeric/255*1.95,2);
    insert into public.klsbet_virtual_match_results(
      match_id,competition,competition_id,home_team,away_team,home_team_id,away_team_id,
      match_status,scheduled_at,market_data,events,match_minute,result_updated_at,version
    ) values (
      v_match_id,
      case c.competition_id when 'premier_league' then 'Premier League' when 'la_liga' then 'La Liga'
        when 'serie_a' then 'Serie A' when 'bundesliga' then 'Bundesliga' when 'ligue_1' then 'Ligue 1'
        when 'ucl' then 'Ligue des Champions' when 'uel' then 'Ligue Europa' when 'mls' then 'MLS'
        when 'world_cup' then 'Coupe du Monde' when 'liga_portugal' then 'Liga Portugal'
        when 'eredivisie' then 'Eredivisie' when 'super_lig' then 'Süper Lig'
        when 'saudi_pro' then 'Saudi Pro League' when 'brasileirao' then 'Brasileirão'
        else 'Scottish Premiership' end,
      c.competition_id,h.team_name,a.team_name,h.team_id,a.team_id,
      'scheduled',now()+interval '3 minutes',
      jsonb_build_object('markets',jsonb_build_array(jsonb_build_object('id','1x2','name','Résultat du match',
        'selections',jsonb_build_array(jsonb_build_object('id','home','label','1','odds',v_home_odds),
          jsonb_build_object('id','draw','label','N','odds',v_draw_odds),
          jsonb_build_object('id','away','label','2','odds',v_away_odds))))),
      '[]'::jsonb,0,now(),1
    ) on conflict(match_id) do nothing;
    if found then v_created:=v_created+1; end if;
  end loop;
  return jsonb_build_object('ok',true,'created',v_created,'checked_at',now());
end;
$$;
revoke all on function public.klsbet_virtual_v13_ensure_upcoming() from public,anon,authenticated;
grant execute on function public.klsbet_virtual_v13_ensure_upcoming() to service_role;

select cron.unschedule(jobid) from cron.job where jobname='klsbet-virtual-v13-fixtures';
select cron.schedule('klsbet-virtual-v13-fixtures','* * * * *',
  $job$select public.klsbet_virtual_v13_ensure_upcoming();$job$);
select public.klsbet_virtual_v13_ensure_upcoming();
commit;
