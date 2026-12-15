-- KLSBET Foot Virtuel V9 — moteur unique, événements cohérents et statistiques.
-- Dependances obligatoires :
--   1) schema KLSBET existant (profiles, cash_wallets, auth.users)
--   2) 20261213_klsbet_virtual_shared_results_readonly.sql
--   3) migrations V1, V4, V5 et V6 de ce pack
-- Les rencontres, scores et événements sont générés par le moteur virtuel KLSBET.
-- Ils ne sont PAS des calendriers/resultats officiels de competitions reelles.

begin;

create table if not exists public.klsbet_virtual_v7_team_pool (
  team_id text primary key,
  competition_id text not null check (competition_id in ('ucl','world_cup')),
  team_name text not null,
  players text[] not null check (cardinality(players) >= 5),
  active boolean not null default true
);

alter table public.klsbet_virtual_v7_team_pool enable row level security;
revoke all on public.klsbet_virtual_v7_team_pool from public, anon, authenticated;
grant select, insert, update, delete on public.klsbet_virtual_v7_team_pool to service_role;

insert into public.klsbet_virtual_v7_team_pool(team_id,competition_id,team_name,players) values
('ucl-real-madrid','ucl','Real Madrid',array['Thibaut Courtois','Antonio Rüdiger','Éder Militão','Federico Valverde','Jude Bellingham','Vinícius Júnior','Rodrygo']),
('ucl-man-city','ucl','Manchester City',array['Ederson','Rúben Dias','John Stones','Rodri','Kevin De Bruyne','Phil Foden','Erling Haaland']),
('ucl-bayern','ucl','Bayern Munich',array['Manuel Neuer','Dayot Upamecano','Joshua Kimmich','Jamal Musiala','Leroy Sané','Harry Kane','Thomas Müller']),
('ucl-psg','ucl','Paris Saint-Germain',array['Gianluigi Donnarumma','Marquinhos','Achraf Hakimi','Vitinha','Ousmane Dembélé','Bradley Barcola','Gonçalo Ramos']),
('ucl-barcelona','ucl','FC Barcelona',array['Marc-André ter Stegen','Ronald Araújo','Pedri','Gavi','Frenkie de Jong','Lamine Yamal','Robert Lewandowski']),
('ucl-liverpool','ucl','Liverpool',array['Alisson Becker','Virgil van Dijk','Trent Alexander-Arnold','Alexis Mac Allister','Dominik Szoboszlai','Mohamed Salah','Darwin Núñez']),
('ucl-arsenal','ucl','Arsenal',array['David Raya','William Saliba','Ben White','Declan Rice','Martin Ødegaard','Bukayo Saka','Gabriel Jesus']),
('ucl-inter','ucl','Inter Milan',array['Yann Sommer','Alessandro Bastoni','Benjamin Pavard','Hakan Çalhanoğlu','Nicolò Barella','Lautaro Martínez','Marcus Thuram']),
('ucl-dortmund','ucl','Borussia Dortmund',array['Gregor Kobel','Mats Hummels','Nico Schlotterbeck','Emre Can','Julian Brandt','Karim Adeyemi','Niclas Füllkrug']),
('ucl-atletico','ucl','Atlético Madrid',array['Jan Oblak','José Giménez','Axel Witsel','Koke','Rodrigo De Paul','Antoine Griezmann','Álvaro Morata']),
('ucl-juventus','ucl','Juventus',array['Wojciech Szczęsny','Bremer','Danilo','Manuel Locatelli','Adrien Rabiot','Federico Chiesa','Dušan Vlahović']),
('ucl-acmilan','ucl','AC Milan',array['Mike Maignan','Fikayo Tomori','Theo Hernández','Tijjani Reijnders','Rafael Leão','Christian Pulisic','Olivier Giroud']),
('ucl-porto','ucl','FC Porto',array['Diogo Costa','Pepe','Pepe Aquino','Alan Varela','Pepê','Galeno','Evanilson']),
('ucl-benfica','ucl','Benfica',array['Anatoliy Trubin','António Silva','Nicolás Otamendi','João Neves','Rafa Silva','Ángel Di María','Arthur Cabral']),
('ucl-ajax','ucl','Ajax',array['Gerónimo Rulli','Jorrel Hato','Devyne Rensch','Kenneth Taylor','Steven Berghuis','Brian Brobbey','Steven Bergwijn']),
('ucl-napoli','ucl','Napoli',array['Alex Meret','Amir Rrahmani','Giovanni Di Lorenzo','Stanislav Lobotka','Piotr Zieliński','Khvicha Kvaratskhelia','Victor Osimhen']),
('wc-argentina','world_cup','Argentine',array['Emiliano Martínez','Cristian Romero','Nicolás Otamendi','Enzo Fernández','Alexis Mac Allister','Lionel Messi','Lautaro Martínez']),
('wc-france','world_cup','France',array['Mike Maignan','William Saliba','Dayot Upamecano','Aurélien Tchouaméni','Antoine Griezmann','Kylian Mbappé','Ousmane Dembélé']),
('wc-brazil','world_cup','Brésil',array['Alisson Becker','Marquinhos','Éder Militão','Casemiro','Bruno Guimarães','Vinícius Júnior','Rodrygo']),
('wc-england','world_cup','Angleterre',array['Jordan Pickford','John Stones','Harry Maguire','Declan Rice','Jude Bellingham','Bukayo Saka','Harry Kane']),
('wc-portugal','world_cup','Portugal',array['Diogo Costa','Rúben Dias','Pepe','Bruno Fernandes','Bernardo Silva','Rafael Leão','Cristiano Ronaldo']),
('wc-spain','world_cup','Espagne',array['Unai Simón','Aymeric Laporte','Dani Carvajal','Rodri','Pedri','Lamine Yamal','Álvaro Morata']),
('wc-germany','world_cup','Allemagne',array['Marc-André ter Stegen','Antonio Rüdiger','Jonathan Tah','İlkay Gündoğan','Florian Wirtz','Jamal Musiala','Kai Havertz']),
('wc-netherlands','world_cup','Pays-Bas',array['Bart Verbruggen','Virgil van Dijk','Nathan Aké','Frenkie de Jong','Tijjani Reijnders','Cody Gakpo','Memphis Depay']),
('wc-morocco','world_cup','Maroc',array['Yassine Bounou','Achraf Hakimi','Nayef Aguerd','Sofyan Amrabat','Hakim Ziyech','Brahim Díaz','Youssef En-Nesyri']),
('wc-japan','world_cup','Japon',ARRAY['Zion Suzuki','Takehiro Tomiyasu','Ko Itakura','Wataru Endo','Takefusa Kubo','Kaoru Mitoma','Ayase Ueda']::text[]),
('wc-senegal','world_cup','Sénégal',array['Édouard Mendy','Kalidou Koulibaly','Moussa Niakhaté','Idrissa Gueye','Sadio Mané','Ismaïla Sarr','Nicolas Jackson']),
('wc-usa','world_cup','États-Unis',ARRAY['Matt Turner','Chris Richards','Antonee Robinson','Tyler Adams','Weston McKennie','Christian Pulisic','Folarin Balogun']::text[])
on conflict(team_id) do update set
  competition_id=excluded.competition_id,
  team_name=excluded.team_name,
  players=excluded.players,
  active=true;

create table if not exists public.klsbet_virtual_v7_engine_state (
  singleton boolean primary key default true check(singleton),
  last_tick_at timestamptz,
  last_created_count integer not null default 0,
  last_finished_count integer not null default 0,
  updated_at timestamptz not null default now()
);
insert into public.klsbet_virtual_v7_engine_state(singleton)
values(true) on conflict(singleton) do nothing;
alter table public.klsbet_virtual_v7_engine_state enable row level security;
revoke all on public.klsbet_virtual_v7_engine_state from public, anon, authenticated;

-- V8: identifiant idempotent pour chaque événement généré par le moteur.
alter table public.klsbet_virtual_match_events
  add column if not exists engine_event_key text;
create unique index if not exists klsbet_virtual_match_events_engine_key_uidx
  on public.klsbet_virtual_match_events(engine_event_key)
  where engine_event_key is not null;

create or replace function public.klsbet_virtual_v9_emit_events(
  p_match_id text,
  p_current_minute integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match record;
  v_players text[];
  v_goal_count integer;
  v_yellow_count integer;
  v_red_count integer;
  v_i integer;
  v_event_minute integer;
  v_side text;
  v_key text;
  v_player text;
begin
  select match_id, home_team_id, away_team_id
    into v_match
  from public.klsbet_virtual_match_results
  where match_id = p_match_id;
  if not found then return; end if;

  -- Buts déterministes, révélés uniquement lorsque leur minute est atteinte.
  foreach v_side in array array['home','away'] loop
    if v_side = 'home' then
      select players into v_players from public.klsbet_virtual_v7_team_pool where team_id=v_match.home_team_id;
    else
      select players into v_players from public.klsbet_virtual_v7_team_pool where team_id=v_match.away_team_id;
    end if;
    v_goal_count := mod(get_byte(decode(md5(p_match_id||':'||v_side||':goals'),'hex'),0),4);
    for v_i in 1..v_goal_count loop
      v_key := p_match_id||':goal:'||v_side||':'||v_i;
      v_event_minute := 5 + mod(get_byte(decode(md5(v_key||':minute'),'hex'),0),81);
      if v_event_minute <= greatest(0,least(90,p_current_minute)) then
        v_player := case when coalesce(cardinality(v_players),0)>0
          then v_players[1+mod(get_byte(decode(md5(v_key||':player'),'hex'),0),cardinality(v_players))]
          else 'Joueur' end;
        insert into public.klsbet_virtual_match_events(
          match_id,event_minute,event_type,team_side,player_name,description,engine_event_key
        ) values(p_match_id,v_event_minute,'goal',v_side,v_player,'But',v_key)
        on conflict (engine_event_key) where engine_event_key is not null do nothing;
      end if;
    end loop;
  end loop;

  -- Cartons jaunes: 1 à 4 par rencontre, répartis entre les deux équipes.
  v_yellow_count := 1 + mod(get_byte(decode(md5(p_match_id||':yellow-count'),'hex'),0),4);
  for v_i in 1..v_yellow_count loop
    v_key := p_match_id||':yellow:'||v_i;
    v_event_minute := 8 + mod(get_byte(decode(md5(v_key||':minute'),'hex'),0),80);
    if v_event_minute <= greatest(0,least(90,p_current_minute)) then
      v_side := case when mod(get_byte(decode(md5(v_key||':side'),'hex'),0),2)=0 then 'home' else 'away' end;
      if v_side='home' then
        select players into v_players from public.klsbet_virtual_v7_team_pool where team_id=v_match.home_team_id;
      else
        select players into v_players from public.klsbet_virtual_v7_team_pool where team_id=v_match.away_team_id;
      end if;
      v_player := case when coalesce(cardinality(v_players),0)>0
        then v_players[1+mod(get_byte(decode(md5(v_key||':player'),'hex'),0),cardinality(v_players))]
        else 'Joueur' end;
      insert into public.klsbet_virtual_match_events(
        match_id,event_minute,event_type,team_side,player_name,description,engine_event_key
      ) values(p_match_id,v_event_minute,'yellow_card',v_side,v_player,'Carton jaune',v_key)
      on conflict (engine_event_key) where engine_event_key is not null do nothing;
    end if;
  end loop;

  -- Carton rouge occasionnel, déterministe et identique pour tous les comptes.
  if mod(get_byte(decode(md5(p_match_id||':red-card'),'hex'),0),3)=0 then
    v_key := p_match_id||':red:1';
    v_event_minute := 25 + mod(get_byte(decode(md5(v_key||':minute'),'hex'),0),61);
    if v_event_minute <= greatest(0,least(90,p_current_minute)) then
      v_side := case when mod(get_byte(decode(md5(v_key||':side'),'hex'),0),2)=0 then 'home' else 'away' end;
      if v_side='home' then
        select players into v_players from public.klsbet_virtual_v7_team_pool where team_id=v_match.home_team_id;
      else
        select players into v_players from public.klsbet_virtual_v7_team_pool where team_id=v_match.away_team_id;
      end if;
      v_player := case when coalesce(cardinality(v_players),0)>0
        then v_players[1+mod(get_byte(decode(md5(v_key||':player'),'hex'),0),cardinality(v_players))]
        else 'Joueur' end;
      insert into public.klsbet_virtual_match_events(
        match_id,event_minute,event_type,team_side,player_name,description,engine_event_key
      ) values(p_match_id,v_event_minute,'red_card',v_side,v_player,'Carton rouge',v_key)
      on conflict (engine_event_key) where engine_event_key is not null do nothing;
    end if;
  end if;

  if p_current_minute >= 90 then
    insert into public.klsbet_virtual_match_events(
      match_id,event_minute,event_type,description,engine_event_key
    ) values(p_match_id,90,'full_time','Fin du match',p_match_id||':full_time')
    on conflict (engine_event_key) where engine_event_key is not null do nothing;
  end if;
end;
$$;

revoke all on function public.klsbet_virtual_v9_emit_events(text,integer) from public, anon, authenticated;
grant execute on function public.klsbet_virtual_v9_emit_events(text,integer) to service_role;

create or replace function public.klsbet_virtual_v7_engine_tick()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bucket bigint := floor(extract(epoch from date_trunc('minute', now())) / 60)::bigint;
  v_comp_id text;
  v_comp_name text;
  v_home_team record;
  v_away_team record;
  v_live_match record;
  v_team_count integer;
  v_home_idx integer;
  v_away_idx integer;
  v_match_id text;
  v_slot integer;
  v_schedule timestamptz;
  v_home_odds numeric(10,2);
  v_draw_odds numeric(10,2);
  v_away_odds numeric(10,2);
  v_hash bytea;
  v_created integer := 0;
  v_started integer := 0;
  v_finished integer := 0;
  v_settlement jsonb;
  v_initial boolean;
begin
  if current_user not in ('postgres','service_role','supabase_admin') then
    raise exception 'Accès moteur refusé.' using errcode='42501';
  end if;

  -- Les matchs live durent environ deux minutes réelles (90 minutes virtuelles).
  -- Avant la clôture, on révèle tous les événements jusqu'à la 90e minute.
  for v_live_match in
    select m.match_id
    from public.klsbet_virtual_match_results m
    where m.match_status='live'
      and m.started_at <= now() - interval '2 minutes'
    for update
  loop
    perform public.klsbet_virtual_v9_emit_events(v_live_match.match_id,90);
    update public.klsbet_virtual_match_results m
       set match_status='finished', match_minute=90,
           home_score=(select count(*)::integer from public.klsbet_virtual_match_events e where e.match_id=m.match_id and e.event_type='goal' and e.team_side='home'),
           away_score=(select count(*)::integer from public.klsbet_virtual_match_events e where e.match_id=m.match_id and e.event_type='goal' and e.team_side='away'),
           finished_at=now(), result_updated_at=now(), version=coalesce(m.version,1)+1
     where m.match_id=v_live_match.match_id and m.match_status='live';
    v_finished := v_finished+1;
  end loop;

  -- Avancement du score et des événements pendant le direct.
  update public.klsbet_virtual_match_results
     set match_minute=least(89,greatest(1,floor(extract(epoch from (now()-started_at))*0.75)::integer)),
         result_updated_at=now(), version=coalesce(version,1)+1
   where match_status='live';

  for v_live_match in
    select match_id,match_minute
    from public.klsbet_virtual_match_results
    where match_status='live'
  loop
    perform public.klsbet_virtual_v9_emit_events(v_live_match.match_id,v_live_match.match_minute);
    update public.klsbet_virtual_match_results m
       set home_score=(select count(*)::integer from public.klsbet_virtual_match_events e where e.match_id=m.match_id and e.event_type='goal' and e.team_side='home'),
           away_score=(select count(*)::integer from public.klsbet_virtual_match_events e where e.match_id=m.match_id and e.event_type='goal' and e.team_side='away'),
           result_updated_at=now(), version=coalesce(m.version,1)+1
     where m.match_id=v_live_match.match_id;
  end loop;

  -- Démarrage des rencontres arrivées à l'heure.
  update public.klsbet_virtual_match_results
     set match_status='live', started_at=coalesce(started_at,now()),
         match_minute=1, home_score=0, away_score=0,
         result_updated_at=now(), version=coalesce(version,1)+1
   where match_status='scheduled' and scheduled_at <= now();
  get diagnostics v_started = row_count;

  select not exists(select 1 from public.klsbet_virtual_match_results) into v_initial;

  -- Quatre nouvelles rencontres par minute pour conserver un calendrier à venir.
  for v_slot in 1..4 loop
    v_comp_id := case when mod(v_bucket+v_slot,2)=0 then 'ucl' else 'world_cup' end;
    v_comp_name := case when v_comp_id='ucl' then 'Ligue des Champions' else 'Coupe du Monde' end;
    select count(*) into v_team_count from public.klsbet_virtual_v7_team_pool
      where competition_id=v_comp_id and active;
    if v_team_count < 2 then continue; end if;
    v_home_idx := mod(v_bucket+v_slot,v_team_count);
    v_away_idx := mod(v_home_idx+1+mod(v_bucket,v_team_count-1),v_team_count);
    select * into v_home_team from public.klsbet_virtual_v7_team_pool
      where competition_id=v_comp_id and active order by team_id offset v_home_idx limit 1;
    select * into v_away_team from public.klsbet_virtual_v7_team_pool
      where competition_id=v_comp_id and active order by team_id offset v_away_idx limit 1;
    if v_home_team.team_id is null or v_away_team.team_id is null or v_home_team.team_id=v_away_team.team_id then continue; end if;

    v_match_id := 'klsbet-v9-'||v_bucket::text||'-'||v_slot::text;
    v_schedule := case
      when v_initial and v_slot=1 then now()-interval '1 second'
      else now()+make_interval(mins => v_slot)
    end;
    v_hash := decode(md5(v_match_id||':odds'),'hex');
    v_home_odds := round(1.45 + get_byte(v_hash,0)::numeric/255*1.65,2);
    v_draw_odds := round(2.75 + get_byte(v_hash,1)::numeric/255*1.55,2);
    v_away_odds := round(1.55 + get_byte(v_hash,2)::numeric/255*1.95,2);

    insert into public.klsbet_virtual_match_results(
      match_id,competition,competition_id,home_team,away_team,
      home_team_id,away_team_id,match_status,home_score,away_score,
      scheduled_at,market_data,events,match_minute,result_updated_at,version
    ) values (
      v_match_id,v_comp_name,v_comp_id,v_home_team.team_name,v_away_team.team_name,
      v_home_team.team_id,v_away_team.team_id,'scheduled',null,null,
      v_schedule,
      jsonb_build_object('markets',jsonb_build_array(
        jsonb_build_object('id','1x2','name','Résultat du match','selections',jsonb_build_array(
          jsonb_build_object('id','home','label','1','odds',v_home_odds),
          jsonb_build_object('id','draw','label','N','odds',v_draw_odds),
          jsonb_build_object('id','away','label','2','odds',v_away_odds)
        ))
      )),
      '[]'::jsonb,0,now(),1
    ) on conflict(match_id) do nothing;
    if found then v_created := v_created+1; end if;
  end loop;

  -- Démarrage immédiat si un match a été programmé à l'instant.
  update public.klsbet_virtual_match_results
     set match_status='live', started_at=coalesce(started_at,now()),
         match_minute=1, home_score=0, away_score=0,
         result_updated_at=now(), version=coalesce(version,1)+1
   where match_status='scheduled' and scheduled_at <= now();

  update public.klsbet_virtual_v7_engine_state
     set last_tick_at=now(), last_created_count=v_created,
         last_finished_count=v_finished, updated_at=now()
   where singleton=true;

  v_settlement := public.klsbet_virtual_v5_settle_finished_tickets(200);

  return jsonb_build_object('ok',true,'created',v_created,'started',v_started,
    'finished',v_finished,'settlement',v_settlement,'tick_at',now());
end;
$$;

revoke all on function public.klsbet_virtual_v7_engine_tick() from public, anon, authenticated;
grant execute on function public.klsbet_virtual_v7_engine_tick() to service_role;

-- Un seul job moteur, réinstallable sans créer de doublons.
-- Aucun GRANT/REVOKE sur le schema cron : les permissions Supabase
-- existantes sont conservees pour eviter l'erreur 2BP01.
-- pg_cron doit deja etre active par la migration V6.
-- Ne pas recreer l'extension ici : Supabase gere ses privileges internes.
select cron.unschedule(jobid)
from cron.job
where jobname in ('klsbet-virtual-engine-v7','klsbet-virtual-engine-v8','klsbet-virtual-engine-v9');

select cron.schedule(
  'klsbet-virtual-engine-v9',
  '* * * * *',
  $job$select public.klsbet_virtual_v7_engine_tick();$job$
);


-- Vérification :
-- select match_status, count(*) from public.klsbet_virtual_match_results group by match_status;
-- select * from public.klsbet_virtual_v7_engine_state;
-- select jobid, jobname, schedule, active from cron.job where jobname='klsbet-virtual-engine-v7';
-- select * from cron.job_run_details where jobid=(select jobid from cron.job where jobname='klsbet-virtual-engine-v7') order by start_time desc limit 10;

-- Contrôles après installation (lecture seule) :
-- select match_status, count(*) from public.klsbet_virtual_match_results group by match_status;
-- select event_type, count(*) from public.klsbet_virtual_match_events group by event_type order by event_type;
-- select match_id, home_team, away_team, match_status, home_score, away_score, match_minute, scheduled_at
-- from public.klsbet_virtual_match_results where match_status in ('scheduled','live') order by scheduled_at;


-- V9 : statistiques agrégées et buteurs, en lecture seule.
create or replace view public.klsbet_virtual_v9_match_statistics
with (security_invoker = true) as
select
  m.match_id, m.home_team, m.away_team, m.match_status,
  m.home_score, m.away_score,
  count(e.id) filter (where e.event_type = 'goal')::integer as total_goals,
  count(e.id) filter (where e.event_type = 'yellow_card')::integer as yellow_cards,
  count(e.id) filter (where e.event_type = 'red_card')::integer as red_cards,
  count(e.id) filter (where e.event_type = 'goal' and e.team_side = 'home')::integer as home_goals,
  count(e.id) filter (where e.event_type = 'goal' and e.team_side = 'away')::integer as away_goals,
  m.match_minute, m.result_updated_at
from public.klsbet_virtual_match_results m
left join public.klsbet_virtual_match_events e on e.match_id = m.match_id
group by m.match_id, m.home_team, m.away_team, m.match_status,
         m.home_score, m.away_score, m.match_minute, m.result_updated_at;

create or replace view public.klsbet_virtual_v9_top_scorers
with (security_invoker = true) as
select e.match_id, e.team_side, e.player_name, count(*)::integer as goals
from public.klsbet_virtual_match_events e
where e.event_type = 'goal' and e.player_name is not null
group by e.match_id, e.team_side, e.player_name;

grant select on public.klsbet_virtual_v9_match_statistics to authenticated, service_role;
grant select on public.klsbet_virtual_v9_top_scorers to authenticated, service_role;

commit;
