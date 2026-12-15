-- KLSBET Foot Virtuel V10 : 10 compétitions, calendrier continu sans doublon d'équipes au même coup d'envoi.
-- À exécuter une seule fois dans Supabase SQL Editor après le pack V9.
begin;

-- Étendre la liste des compétitions autorisées dans le pool d'équipes.
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid='public.klsbet_virtual_v7_team_pool'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%competition_id%' loop
    execute format('alter table public.klsbet_virtual_v7_team_pool drop constraint %I',c.conname);
  end loop;
end $$;
alter table public.klsbet_virtual_v7_team_pool add constraint klsbet_virtual_v7_team_pool_competition_check
check (competition_id in ('ucl','world_cup','premier_league','la_liga','serie_a','bundesliga','ligue_1','uel','mls','liga_portugal'));

insert into public.klsbet_virtual_v7_team_pool(team_id,competition_id,team_name,players) values
('epl-arsenal','premier_league','Arsenal',array['David Raya','William Saliba','Ben White','Declan Rice','Martin Ødegaard','Bukayo Saka']),
('epl-liverpool','premier_league','Liverpool',array['Alisson Becker','Virgil van Dijk','Ibrahima Konaté','Alexis Mac Allister','Dominik Szoboszlai','Mohamed Salah']),
('epl-city','premier_league','Manchester City',array['Ederson','Rúben Dias','John Stones','Rodri','Phil Foden','Erling Haaland']),
('epl-chelsea','premier_league','Chelsea',array['Robert Sánchez','Reece James','Levi Colwill','Enzo Fernández','Cole Palmer','Nicolas Jackson']),
('epl-united','premier_league','Manchester United',array['André Onana','Lisandro Martínez','Harry Maguire','Bruno Fernandes','Kobbie Mainoo','Rasmus Højlund']),
('epl-tottenham','premier_league','Tottenham',array['Guglielmo Vicario','Cristian Romero','Micky van de Ven','James Maddison','Dejan Kulusevski','Son Heung-min']),
('laliga-real','la_liga','Real Madrid',array['Thibaut Courtois','Antonio Rüdiger','Éder Militão','Federico Valverde','Jude Bellingham','Vinícius Júnior']),
('laliga-barca','la_liga','FC Barcelona',array['Marc-André ter Stegen','Ronald Araújo','Pedri','Gavi','Lamine Yamal','Robert Lewandowski']),
('laliga-atleti','la_liga','Atlético Madrid',array['Jan Oblak','José Giménez','Koke','Rodrigo De Paul','Antoine Griezmann','Álvaro Morata']),
('laliga-sevilla','la_liga','Sevilla',array['Ørjan Nyland','Sergio Ramos','Loïc Badé','Ivan Rakitić','Lucas Ocampos','Youssef En-Nesyri']),
('laliga-sociedad','la_liga','Real Sociedad',array['Álex Remiro','Robin Le Normand','Hamari Traoré','Mikel Merino','Takefusa Kubo','Mikel Oyarzabal']),
('laliga-betis','la_liga','Real Betis',array['Rui Silva','Germán Pezzella','Marc Roca','Isco','Nabil Fekir','Ayoze Pérez']),
('seriea-inter','serie_a','Inter Milan',array['Yann Sommer','Alessandro Bastoni','Benjamin Pavard','Hakan Çalhanoğlu','Nicolò Barella','Lautaro Martínez']),
('seriea-milan','serie_a','AC Milan',array['Mike Maignan','Fikayo Tomori','Theo Hernández','Tijjani Reijnders','Rafael Leão','Christian Pulisic']),
('seriea-juve','serie_a','Juventus',array['Wojciech Szczęsny','Bremer','Danilo','Manuel Locatelli','Federico Chiesa','Dušan Vlahović']),
('seriea-napoli','serie_a','Napoli',array['Alex Meret','Amir Rrahmani','Giovanni Di Lorenzo','Stanislav Lobotka','Khvicha Kvaratskhelia','Victor Osimhen']),
('seriea-roma','serie_a','Roma',array['Rui Patrício','Gianluca Mancini','Chris Smalling','Bryan Cristante','Lorenzo Pellegrini','Paulo Dybala']),
('seriea-atalanta','serie_a','Atalanta',array['Juan Musso','Giorgio Scalvini','Berat Djimsiti','Teun Koopmeiners','Éderson','Gianluca Scamacca']),
('bundes-bayern','bundesliga','Bayern Munich',array['Manuel Neuer','Dayot Upamecano','Joshua Kimmich','Jamal Musiala','Leroy Sané','Harry Kane']),
('bundes-dortmund','bundesliga','Borussia Dortmund',array['Gregor Kobel','Mats Hummels','Nico Schlotterbeck','Emre Can','Julian Brandt','Karim Adeyemi']),
('bundes-leverkusen','bundesliga','Bayer Leverkusen',array['Lukáš Hrádecký','Jonathan Tah','Edmond Tapsoba','Granit Xhaka','Florian Wirtz','Victor Boniface']),
('bundes-leipzig','bundesliga','RB Leipzig',array['Péter Gulácsi','Willi Orbán','Mohamed Simakan','Xaver Schlager','Dani Olmo','Loïs Openda']),
('bundes-frankfurt','bundesliga','Eintracht Frankfurt',array['Kevin Trapp','Robin Koch','Tuta','Ellyes Skhiri','Mario Götze','Omar Marmoush']),
('bundes-stuttgart','bundesliga','VfB Stuttgart',array['Alexander Nübel','Waldemar Anton','Hiroki Ito','Angelo Stiller','Chris Führich','Serhou Guirassy']),
('ligue1-psg','ligue_1','Paris Saint-Germain',array['Gianluigi Donnarumma','Marquinhos','Achraf Hakimi','Vitinha','Ousmane Dembélé','Kylian Mbappé']),
('ligue1-monaco','ligue_1','AS Monaco',array['Philipp Köhn','Guillermo Maripán','Thilo Kehrer','Youssouf Fofana','Takumi Minamino','Wissam Ben Yedder']),
('ligue1-marseille','ligue_1','Olympique de Marseille',array['Pau López','Chancel Mbemba','Samuel Gigot','Jordan Veretout','Pierre-Emerick Aubameyang','Iliman Ndiaye']),
('ligue1-lille','ligue_1','Lille',array['Lucas Chevalier','Alexsandro','Bafodé Diakité','Benjamin André','Rémy Cabella','Jonathan David']),
('ligue1-lyon','ligue_1','Olympique Lyonnais',array['Anthony Lopes','Jake O’Brien','Dejan Lovren','Maxence Caqueret','Alexandre Lacazette','Rayan Cherki']),
('ligue1-nice','ligue_1','OGC Nice',array['Marcin Bułka','Jean-Clair Todibo','Dante','Khéphren Thuram','Jérémie Boga','Terem Moffi']),
('uel-roma','uel','AS Roma',array['Mile Svilar','Gianluca Mancini','Evan Ndicka','Bryan Cristante','Lorenzo Pellegrini','Paulo Dybala']),
('uel-leverkusen','uel','Bayer Leverkusen',array['Lukáš Hrádecký','Jonathan Tah','Edmond Tapsoba','Granit Xhaka','Florian Wirtz','Victor Boniface']),
('uel-westham','uel','West Ham United',array['Alphonse Areola','Kurt Zouma','Nayef Aguerd','Edson Álvarez','Lucas Paquetá','Jarrod Bowen']),
('uel-villarreal','uel','Villarreal',array['Filip Jörgensen','Raúl Albiol','Juan Foyth','Dani Parejo','Álex Baena','Gerard Moreno']),
('uel-ajax','uel','Ajax',array['Gerónimo Rulli','Jorrel Hato','Devyne Rensch','Kenneth Taylor','Brian Brobbey','Steven Bergwijn']),
('uel-porto','uel','FC Porto',array['Diogo Costa','Pepe','Iván Marcano','Alan Varela','Pepê','Evanilson']),
('mls-miami','mls','Inter Miami',array['Drake Callender','Jordi Alba','Sergio Busquets','Federico Redondo','Lionel Messi','Luis Suárez']),
('mls-la','mls','LA Galaxy',array['John McCarthy','Martín Cáceres','Maya Yoshida','Riqui Puig','Gabriel Pec','Dejan Joveljić']),
('mls-laft','mls','Los Angeles FC',array['Hugo Lloris','Aaron Long','Ryan Hollingshead','Ilie Sánchez','Denis Bouanga','Mateusz Bogusz']),
('mls-seattle','mls','Seattle Sounders',array['Stefan Frei','Yeimar Gómez','Jackson Ragen','João Paulo','Albert Rusnák','Jordan Morris']),
('mls-atlanta','mls','Atlanta United',array['Brad Guzan','Miles Robinson','Tristan Muyumba','Thiago Almada','Saba Lobjanidze','Giorgos Giakoumakis']),
('mls-columbus','mls','Columbus Crew',array['Patrick Schulte','Steven Moreira','Malte Amundsen','Darlington Nagbe','Cucho Hernández','Diego Rossi']),
('liga-benfica','liga_portugal','Benfica',array['Anatoliy Trubin','António Silva','Nicolás Otamendi','João Neves','Rafa Silva','Ángel Di María']),
('liga-porto','liga_portugal','FC Porto',array['Diogo Costa','Pepe','Pepe Aquino','Alan Varela','Pepê','Galeno']),
('liga-sporting','liga_portugal','Sporting CP',array['Antonio Adán','Gonçalo Inácio','Sebastián Coates','Morten Hjulmand','Pedro Gonçalves','Viktor Gyökeres']),
('liga-braga','liga_portugal','SC Braga',array['Matheus','José Fonte','Sikou Niakaté','João Moutinho','Ricardo Horta','Simon Banza']),
('liga-guimaraes','liga_portugal','Vitória SC',array['Bruno Varela','Jorge Fernandes','Toni Borevković','Tomás Händel','Tiago Silva','Jota Silva']),
('liga-famalicao','liga_portugal','FC Famalicão',array['Luiz Júnior','Riccieli','Enea Mihaj','Zaydou Youssouf','Gustavo Sá','Jhonder Cádiz'])
on conflict(team_id) do update set competition_id=excluded.competition_id,team_name=excluded.team_name,players=excluded.players,active=true;

-- Replace the single engine entry point; wallet and ticket settlement remain unchanged.
create or replace function public.klsbet_virtual_v7_engine_tick()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_bucket bigint := floor(extract(epoch from date_trunc('minute', now())) / 60)::bigint;
  v_comp_id text; v_comp_name text; v_home_team record; v_away_team record; v_live_match record;
  v_team_count integer; v_home_idx integer; v_away_idx integer; v_match_id text; v_slot integer;
  v_schedule timestamptz; v_home_odds numeric(10,2); v_draw_odds numeric(10,2); v_away_odds numeric(10,2);
  v_hash bytea; v_created integer := 0; v_started integer := 0; v_finished integer := 0;
  v_settlement jsonb; v_initial boolean; v_try integer;
  v_comp_ids text[] := array['premier_league','la_liga','serie_a','bundesliga','ligue_1','ucl','uel','mls','world_cup','liga_portugal'];
begin
  if current_user not in ('postgres','service_role','supabase_admin') then raise exception 'Accès moteur refusé.' using errcode='42501'; end if;

  -- Finish at 120 seconds: emit all minute-90 events first, then lock final score.
  for v_live_match in select m.match_id from public.klsbet_virtual_match_results m
    where m.match_status='live' and m.started_at <= now()-interval '120 seconds' for update
  loop
    perform public.klsbet_virtual_v9_emit_events(v_live_match.match_id,90);
    update public.klsbet_virtual_match_results m set match_status='finished',match_minute=90,
      home_score=(select count(*)::integer from public.klsbet_virtual_match_events e where e.match_id=m.match_id and e.event_type='goal' and e.team_side='home'),
      away_score=(select count(*)::integer from public.klsbet_virtual_match_events e where e.match_id=m.match_id and e.event_type='goal' and e.team_side='away'),
      finished_at=now(),result_updated_at=now(),version=coalesce(m.version,1)+1
    where m.match_id=v_live_match.match_id and m.match_status='live';
    v_finished:=v_finished+1;
  end loop;

  update public.klsbet_virtual_match_results set match_minute=least(89,greatest(1,floor(extract(epoch from(now()-started_at))*0.75)::integer)),
    result_updated_at=now(),version=coalesce(version,1)+1
  where match_status='live' and started_at>now()-interval '120 seconds';
  for v_live_match in select match_id,match_minute from public.klsbet_virtual_match_results where match_status='live' loop
    perform public.klsbet_virtual_v9_emit_events(v_live_match.match_id,v_live_match.match_minute);
    update public.klsbet_virtual_match_results m set
      home_score=(select count(*)::integer from public.klsbet_virtual_match_events e where e.match_id=m.match_id and e.event_type='goal' and e.team_side='home'),
      away_score=(select count(*)::integer from public.klsbet_virtual_match_events e where e.match_id=m.match_id and e.event_type='goal' and e.team_side='away'),
      result_updated_at=now(),version=coalesce(m.version,1)+1 where m.match_id=v_live_match.match_id;
  end loop;

  update public.klsbet_virtual_match_results set match_status='live',started_at=coalesce(started_at,now()),match_minute=1,
    home_score=0,away_score=0,result_updated_at=now(),version=coalesce(version,1)+1
  where match_status='scheduled' and scheduled_at<=now(); get diagnostics v_started=row_count;

  select not exists(select 1 from public.klsbet_virtual_match_results) into v_initial;
  -- Four fixtures every minute, distributed across ten competitions.
  for v_slot in 1..4 loop
    v_comp_id:=v_comp_ids[1+mod(v_bucket+v_slot,cardinality(v_comp_ids))];
    v_comp_name:=case v_comp_id when 'premier_league' then 'Premier League' when 'la_liga' then 'La Liga'
      when 'serie_a' then 'Serie A' when 'bundesliga' then 'Bundesliga' when 'ligue_1' then 'Ligue 1'
      when 'ucl' then 'Ligue des Champions' when 'uel' then 'Ligue Europa' when 'mls' then 'MLS'
      when 'world_cup' then 'Coupe du Monde' else 'Liga Portugal' end;
    select count(*) into v_team_count from public.klsbet_virtual_v7_team_pool where competition_id=v_comp_id and active;
    if v_team_count<2 then continue; end if;
    v_schedule:=case when v_initial and v_slot=1 then date_trunc('minute',now())-interval '1 second'
      else date_trunc('minute',now())+make_interval(mins=>v_slot) end;
    v_home_idx:=mod(v_bucket+v_slot,v_team_count); v_away_idx:=mod(v_home_idx+1+mod(v_bucket,v_team_count-1),v_team_count);
    -- Rotate the pair until neither club is already scheduled at this exact kickoff.
    for v_try in 0..v_team_count-1 loop
      v_home_idx:=mod(v_bucket+v_slot+v_try,v_team_count); v_away_idx:=mod(v_home_idx+1+mod(v_bucket,v_team_count-1),v_team_count);
      select * into v_home_team from public.klsbet_virtual_v7_team_pool where competition_id=v_comp_id and active order by team_id offset v_home_idx limit 1;
      select * into v_away_team from public.klsbet_virtual_v7_team_pool where competition_id=v_comp_id and active order by team_id offset v_away_idx limit 1;
      exit when not exists(select 1 from public.klsbet_virtual_match_results m where m.match_status in ('scheduled','live')
        and m.scheduled_at=v_schedule and (m.home_team_id in (v_home_team.team_id,v_away_team.team_id) or m.away_team_id in (v_home_team.team_id,v_away_team.team_id)));
    end loop;
    if v_home_team.team_id is null or v_away_team.team_id is null or v_home_team.team_id=v_away_team.team_id then continue; end if;
    if exists(select 1 from public.klsbet_virtual_match_results m where m.match_status in ('scheduled','live') and m.scheduled_at=v_schedule
      and (m.home_team_id in (v_home_team.team_id,v_away_team.team_id) or m.away_team_id in (v_home_team.team_id,v_away_team.team_id))) then continue; end if;

    v_match_id:='klsbet-v10-'||v_bucket::text||'-'||v_slot::text; v_hash:=decode(md5(v_match_id||':odds'),'hex');
    v_home_odds:=round(1.45+get_byte(v_hash,0)::numeric/255*1.65,2);
    v_draw_odds:=round(2.75+get_byte(v_hash,1)::numeric/255*1.55,2);
    v_away_odds:=round(1.55+get_byte(v_hash,2)::numeric/255*1.95,2);
    insert into public.klsbet_virtual_match_results(match_id,competition,competition_id,home_team,away_team,home_team_id,away_team_id,
      match_status,home_score,away_score,scheduled_at,market_data,events,match_minute,result_updated_at,version)
    values(v_match_id,v_comp_name,v_comp_id,v_home_team.team_name,v_away_team.team_name,v_home_team.team_id,v_away_team.team_id,
      'scheduled',null,null,v_schedule,jsonb_build_object('markets',jsonb_build_array(jsonb_build_object('id','1x2','name','Résultat du match',
      'selections',jsonb_build_array(jsonb_build_object('id','home','label','1','odds',v_home_odds),jsonb_build_object('id','draw','label','N','odds',v_draw_odds),
      jsonb_build_object('id','away','label','2','odds',v_away_odds))))),'[]'::jsonb,0,now(),1) on conflict(match_id) do nothing;
    if found then v_created:=v_created+1; end if;
  end loop;

  update public.klsbet_virtual_match_results set match_status='live',started_at=coalesce(started_at,now()),match_minute=1,
    home_score=0,away_score=0,result_updated_at=now(),version=coalesce(version,1)+1
  where match_status='scheduled' and scheduled_at<=now();
  update public.klsbet_virtual_v7_engine_state set last_tick_at=now(),last_created_count=v_created,last_finished_count=v_finished,updated_at=now() where singleton=true;
  v_settlement:=public.klsbet_virtual_v5_settle_finished_tickets(200);
  return jsonb_build_object('ok',true,'created',v_created,'started',v_started,'finished',v_finished,'settlement',v_settlement,'tick_at',now());
end; $$;
revoke all on function public.klsbet_virtual_v7_engine_tick() from public,anon,authenticated;
grant execute on function public.klsbet_virtual_v7_engine_tick() to service_role;
commit;
