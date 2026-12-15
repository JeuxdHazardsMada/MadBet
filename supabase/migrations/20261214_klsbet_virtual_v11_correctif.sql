-- KLSBET Foot Virtuel V11 : 10 compétitions, calendrier continu sans doublon d'équipes au même coup d'envoi.
-- À exécuter une seule fois dans Supabase SQL Editor après le pack V9.
begin;

-- Étendre la liste des compétitions autorisées dans le pool d'équipes.
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid='public.klsbet_virtual_v7_team_pool'::regclass and contype='c' and pg_get_constraintdef(oid) ilike '%competition_id%' loop
    execute format('alter table public.klsbet_virtual_v7_team_pool drop constraint %I',c.conname);
  end loop;
end $$;
alter table public.klsbet_virtual_v7_team_pool add constraint klsbet_virtual_v7_team_pool_competition_check
check (competition_id in ('ucl','world_cup','premier_league','la_liga','serie_a','bundesliga','ligue_1','uel','mls','liga_portugal','eredivisie','super_lig','saudi_pro','brasileirao','scottish_premiership'));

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

-- Cinq compétitions supplémentaires (30 clubs) : plus de dix compétitions disponibles.
,('ered-ajax','eredivisie','Ajax',array['Remko Pasveer','Jorrel Hato','Devyne Rensch','Kenneth Taylor','Steven Berghuis','Brian Brobbey'])
,('ered-psv','eredivisie','PSV Eindhoven',array['Walter Benítez','Olivier Boscagli','Jerdy Schouten','Joey Veerman','Guus Til','Luuk de Jong'])
,('ered-feyenoord','eredivisie','Feyenoord',array['Justin Bijlow','Lutsharel Geertruida','David Hancko','Quinten Timber','Calvin Stengs','Santiago Giménez'])
,('ered-twente','eredivisie','FC Twente',array['Lars Unnerstall','Mees Hilgers','Gijs Smal','Michal Sadílek','Sem Steijn','Ricky van Wolfswinkel'])
,('ered-az','eredivisie','AZ Alkmaar',array['Mathew Ryan','Bruno Martins Indi','Riechedly Bazoer','Jordy Clasie','Sven Mijnans','Vangelis Pavlidis'])
,('ered-utrecht','eredivisie','FC Utrecht',array['Vasilios Barkas','Mike van der Hoorn','Nick Viergever','Can Bozdogan','Jens Toornstra','Sam Lammers'])
,('tur-galatasaray','super_lig','Galatasaray',array['Fernando Muslera','Davinson Sánchez','Abdülkerim Bardakcı','Lucas Torreira','Dries Mertens','Mauro Icardi'])
,('tur-fenerbahce','super_lig','Fenerbahçe',array['Dominik Livaković','Jayden Oosterwolde','Alexander Djiku','Fred','Sebastian Szymański','Edin Džeko'])
,('tur-besiktas','super_lig','Beşiktaş',array['Mert Günok','Omar Colley','Necip Uysal','Gedson Fernandes','Rashica','Cenk Tosun'])
,('tur-trabzon','super_lig','Trabzonspor',array['Uğurcan Çakır','Stefano Denswil','Jens Stryger Larsen','Okay Yokuşlu','Abdülkadir Ömür','Paul Onuachu'])
,('tur-basaksehir','super_lig','İstanbul Başakşehir',array['Volkan Babacan','Duarte','Leo Dubois','Mahmut Tekdemir','Berkay Özcan','Krzysztof Piątek'])
,('tur-adana','super_lig','Adana Demirspor',array['Shahrudin Mahammadaliyev','Semih Güler','Abdurrahim Dursun','Yusuf Erdoğan','Emre Akbaba','M' || chr(39) || 'Baye Niang'])
,('saudi-hilal','saudi_pro','Al-Hilal',array['Yassine Bounou','Kalidou Koulibaly','Ali Al-Bulaihi','Rúben Neves','Sergej Milinković-Savić','Aleksandar Mitrović'])
,('saudi-nassr','saudi_pro','Al-Nassr',array['David Ospina','Aymeric Laporte','Alex Telles','Marcelo Brozović','Sadio Mané','Cristiano Ronaldo'])
,('saudi-ittihad','saudi_pro','Al-Ittihad',array['Marcelo Grohe','Ahmed Hegazi','Luiz Felipe','N''Golo Kanté','Fabinho','Karim Benzema'])
,('saudi-ahli','saudi_pro','Al-Ahli',array['Édouard Mendy','Roger Ibañez','Merih Demiral','Franck Kessié','Riyad Mahrez','Roberto Firmino'])
,('saudi-shabab','saudi_pro','Al-Shabab',array['Kim Seung-gyu','Iago Santos','Hassan Tambakti','Éver Banega','Vitinho','Habib Diallo'])
,('saudi-taawoun','saudi_pro','Al-Taawoun',array['Mailson','Andrei Girotto','Flávio','Álvaro Medrán','Musa Barrow','João Pedro'])
,('bra-flamengo','brasileirao','Flamengo',array['Agustín Rossi','Léo Pereira','Fabrício Bruno','Gerson','Arrascaeta','Pedro'])
,('bra-palmeiras','brasileirao','Palmeiras',array['Weverton','Gustavo Gómez','Murilo','Zé Rafael','Raphael Veiga','Rony'])
,('bra-fluminense','brasileirao','Fluminense',array['Fábio','Nino','Felipe Melo','André','Ganso','Germán Cano'])
,('bra-botafogo','brasileirao','Botafogo',array['Lucas Perri','Adryelson','Victor Cuesta','Tchê Tchê','Eduardo','Tiquinho Soares'])
,('bra-sao-paulo','brasileirao','São Paulo',array['Rafael','Arboleda','Lucas Beraldo','Pablo Maia','Lucas Moura','Jonathan Calleri'])
,('bra-corinthians','brasileirao','Corinthians',array['Cássio','Gil','Fábio Santos','Maycon','Renato Augusto','Yuri Alberto'])
,('sco-celtic','scottish_premiership','Celtic',array['Joe Hart','Cameron Carter-Vickers','Liam Scales','Callum McGregor','Matt O''Riley','Kyogo Furuhashi'])
,('sco-rangers','scottish_premiership','Rangers',array['Jack Butland','Connor Goldson','James Tavernier','John Lundstram','Todd Cantwell','Cyriel Dessers'])
,('sco-hearts','scottish_premiership','Heart of Midlothian',array['Zander Clark','Kye Rowles','Stephen Kingsley','Beni Baningime','Cameron Devlin','Lawrence Shankland'])
,('sco-aberdeen','scottish_premiership','Aberdeen',array['Kelle Roos','Slobodan Rubežić','Jack MacKenzie','Graeme Shinnie','Leighton Clarkson','Bojan Miovski'])
,('sco-hibs','scottish_premiership','Hibernian',array['David Marshall','Paul Hanlon','Rocky Bushiri','Joe Newell','Martin Boyle','Dylan Vente'])
,('sco-motherwell','scottish_premiership','Motherwell',array['Liam Kelly','Bevis Mugabi','Dan Casey','Lennon Miller','Blair Spittal','Theo Bair'])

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
  v_comp_ids text[] := array['premier_league','la_liga','serie_a','bundesliga','ligue_1','ucl','uel','mls','world_cup','liga_portugal','eredivisie','super_lig','saudi_pro','brasileirao','scottish_premiership'];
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
  -- Four fixtures are created every minute, distributed across fifteen competitions.
  for v_slot in 1..4 loop
    v_comp_id:=v_comp_ids[1+mod(v_bucket+v_slot,cardinality(v_comp_ids))];
    v_comp_name:=case v_comp_id when 'premier_league' then 'Premier League' when 'la_liga' then 'La Liga'
      when 'serie_a' then 'Serie A' when 'bundesliga' then 'Bundesliga' when 'ligue_1' then 'Ligue 1'
      when 'ucl' then 'Ligue des Champions' when 'uel' then 'Ligue Europa' when 'mls' then 'MLS'
      when 'world_cup' then 'Coupe du Monde' when 'liga_portugal' then 'Liga Portugal'
      when 'eredivisie' then 'Eredivisie' when 'super_lig' then 'Süper Lig' when 'saudi_pro' then 'Saudi Pro League'
      when 'brasileirao' then 'Brasileirão' else 'Scottish Premiership' end;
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
        and m.scheduled_at=v_schedule and (m.home_team_id in (v_home_team.team_id,v_away_team.team_id) or m.away_team_id in (v_home_team.team_id,v_away_team.team_id) or m.home_team in (v_home_team.team_name,v_away_team.team_name) or m.away_team in (v_home_team.team_name,v_away_team.team_name)));
    end loop;
    if v_home_team.team_id is null or v_away_team.team_id is null or v_home_team.team_id=v_away_team.team_id then continue; end if;
    if exists(select 1 from public.klsbet_virtual_match_results m where m.match_status in ('scheduled','live') and m.scheduled_at=v_schedule
      and (m.home_team_id in (v_home_team.team_id,v_away_team.team_id) or m.away_team_id in (v_home_team.team_id,v_away_team.team_id) or m.home_team in (v_home_team.team_name,v_away_team.team_name) or m.away_team in (v_home_team.team_name,v_away_team.team_name))) then continue; end if;

    v_match_id:='klsbet-v11-'||v_bucket::text||'-'||v_slot::text; v_hash:=decode(md5(v_match_id||':odds'),'hex');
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

-- V11 FIX: ne pas laisser les anciens résultats terminés remplir la limite RPC
-- avant les rencontres à venir. Les matchs programmés sont prioritaires.
create or replace function public.klsbet_virtual_v1_get_matches(p_status text default 'all', p_limit integer default 100)
returns table (
  match_id text, competition text, competition_id text, home_team text, away_team text,
  match_status text, home_score integer, away_score integer, scheduled_at timestamptz,
  started_at timestamptz, finished_at timestamptz, match_minute integer,
  market_data jsonb, events jsonb, result_updated_at timestamptz
)
language sql stable security definer set search_path = public, pg_temp as $$
  select m.match_id,m.competition,m.competition_id,m.home_team,m.away_team,
    m.match_status,m.home_score,m.away_score,m.scheduled_at,m.started_at,m.finished_at,
    m.match_minute,m.market_data,
    coalesce((select jsonb_agg(jsonb_build_object(
      'minute',e.event_minute,'type',e.event_type,'team',e.team_side,
      'player',e.player_name,'description',e.description
    ) order by e.event_minute,e.id)
    from public.klsbet_virtual_match_events e where e.match_id=m.match_id),'[]'::jsonb),
    m.result_updated_at
  from public.klsbet_virtual_match_results m
  where auth.uid() is not null and (
    p_status='all'
    or (p_status='upcoming' and m.match_status='scheduled')
    or (p_status='live' and m.match_status='live')
    or (p_status='finished' and m.match_status='finished')
  )
  order by case m.match_status when 'live' then 0 when 'scheduled' then 1 else 2 end,
    case when m.match_status='scheduled' then m.scheduled_at end asc nulls last,
    case when m.match_status='finished' then m.finished_at end desc nulls last
  limit greatest(1,least(coalesce(p_limit,100),200));
$$;
revoke all on function public.klsbet_virtual_v1_get_matches(text,integer) from public,anon;
grant execute on function public.klsbet_virtual_v1_get_matches(text,integer) to authenticated;

-- Keep exactly one minute scheduler, then generate fixtures immediately once.
select cron.unschedule(jobid) from cron.job
where jobname in ('klsbet-virtual-engine-v7','klsbet-virtual-engine-v8','klsbet-virtual-engine-v9','klsbet-virtual-engine-v11');
select cron.schedule('klsbet-virtual-engine-v11','* * * * *',
  $job$select public.klsbet_virtual_v7_engine_tick();$job$);
select public.klsbet_virtual_v7_engine_tick();

commit;
