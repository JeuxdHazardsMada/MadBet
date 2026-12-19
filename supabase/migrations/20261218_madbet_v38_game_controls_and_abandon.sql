-- MadBet v2.5.0 — contrôles administrateur des jeux + abandon explicite à la navigation.
-- Additif : aucun changement des soldes, Auth, dépôts/retraits ou moteurs de tours.
begin;

-- Distribution bornée et documentée pour les nouveaux tours Crash partagés.
-- Pour x entre 1 et 20, P(crash >= x)=0.99/x (RTP théorique 99% avant arrondi);
-- les résultats supérieurs à 20x sont plafonnés à 20x, sans manipulation par joueur.
-- Les tours déjà créés conservent leur crash_multiplier stocké.
create or replace function public.madbet_v30_crash_point(p_seed text)
returns numeric language plpgsql immutable security definer set search_path = '' as $fn$
declare v bytea; v_u numeric; v_point numeric;
begin
 if p_seed is null or p_seed='' then raise exception 'Seed invalide.'; end if;
 v:=extensions.digest(convert_to(p_seed,'UTF8'),'sha256');
 v_u:=((get_byte(v,0)::numeric*16777216)+(get_byte(v,1)::numeric*65536)+
       (get_byte(v,2)::numeric*256)+get_byte(v,3)::numeric)/4294967296;
 if v_u < 0.01 then return 1.00; end if;
 v_point:=floor((0.99/(1-v_u))*100)/100;
 return greatest(1.00,least(20.00,v_point));
end;
$fn$;

create table if not exists public.madbet_game_controls (
  game_key text primary key,
  game_label text not null,
  engine_ready boolean not null default false,
  server_guarded boolean not null default false,
  is_active boolean not null default true,
  maintenance_message text not null default 'Jeu en cours de mise à jour. Merci de revenir bientôt.',
  updated_at timestamptz not null default clock_timestamp(),
  updated_by uuid
);
alter table public.madbet_game_controls enable row level security;
revoke all on public.madbet_game_controls from public, anon, authenticated;
insert into public.madbet_game_controls(game_key,game_label,engine_ready) values
 ('aviator','Aviator GM',true),('jetx','JetX',true),('skyme','SkyMe MG',true),('oriz','OriZ MG',true),
 ('protex','ProteX',true),('splix','SpliX MG',true),('kenod','KenoD MG',true),('minos','MinoS MG',true),
 ('foot-virtuel','Foot Virtuel',true),('split-x','Split X',false),('chicken-highway','Chicken Highway',false),
 ('infinity-crash','Infinity Crash',false),('aviashow','AviaShow',false),('nebula-crash','Nebula Crash',false),
 ('balloonx','BalloonX',false),('air-boss','Air Boss',false),('rocketon','Rocketon',false),
 ('dont-crash', 'Don''t Crash', false),
('helicopterx', 'HelicopterX', false),
('spaceman', 'Spaceman', false),
 ('cricketx','CricketX',false),('limbo-rider','Limbo Rider',false)
on conflict(game_key) do nothing;

create or replace function public.madbet_game_is_enabled(p_game text)
returns jsonb language sql stable security definer set search_path = '' as $fn$
 select jsonb_build_object('game',c.game_key,'label',c.game_label,'active',coalesce(c.is_active,true),
   'message',case when coalesce(c.is_active,true) then null else c.maintenance_message end)
 from (select lower(coalesce(p_game,'')) as game_key) q
 left join public.madbet_game_controls c on c.game_key=q.game_key;
$fn$;

create or replace function public.madbet_admin_game_controls()
returns jsonb language plpgsql stable security definer set search_path = '' as $fn$
begin
 if not public.klsbet_cash_is_admin() then raise exception 'Accès administrateur requis.'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('game_key',game_key,'game_label',game_label,'engine_ready',engine_ready,'server_guarded',server_guarded,
   'is_active',is_active,'maintenance_message',maintenance_message) order by game_label)
   from public.madbet_game_controls),'[]'::jsonb);
end;
$fn$;

create or replace function public.madbet_admin_set_game_active(p_game text,p_active boolean)
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_row public.madbet_game_controls%rowtype;
begin
 if not public.klsbet_cash_is_admin() then raise exception 'Accès administrateur requis.'; end if;
 if p_active is null then raise exception 'État du jeu invalide.'; end if;
 update public.madbet_game_controls set is_active=p_active,updated_at=clock_timestamp(),updated_by=auth.uid()
  where game_key=lower(p_game) returning * into v_row;
 if not found then raise exception 'Jeu inconnu.'; end if;
 insert into public.klsbet_admin_audit_logs(actor_user_id,action,details)
 values(auth.uid(),'game_toggle',jsonb_build_object('game',v_row.game_key,'active',v_row.is_active));
 return jsonb_build_object('game_key',v_row.game_key,'is_active',v_row.is_active,'game_label',v_row.game_label);
end;
$fn$;

create or replace function public.madbet_enforce_game_active()
returns trigger language plpgsql security definer set search_path = '' as $fn$
declare v_game text; v_enabled boolean;
begin
 v_game := case tg_table_name
  when 'klsbet_game_bets' then new.game
  when 'madbet_v30_shared_bets' then new.game
  when 'madbet_minos_games' then 'minos'
  when 'madbet_kenod_rounds' then 'kenod'
  else null end;
 if v_game is null then return new; end if;
 select is_active into v_enabled from public.madbet_game_controls where game_key=v_game;
 if coalesce(v_enabled,true)=false then
  raise exception 'Jeu en cours de mise à jour. Merci de revenir bientôt.';
 end if;
 return new;
end;
$fn$;

drop trigger if exists madbet_game_active_guard on public.klsbet_game_bets;
create trigger madbet_game_active_guard before insert on public.klsbet_game_bets
 for each row execute function public.madbet_enforce_game_active();
drop trigger if exists madbet_v30_active_guard on public.madbet_v30_shared_bets;
create trigger madbet_v30_active_guard before insert on public.madbet_v30_shared_bets
 for each row execute function public.madbet_enforce_game_active();
drop trigger if exists madbet_minos_active_guard on public.madbet_minos_games;
create trigger madbet_minos_active_guard before insert on public.madbet_minos_games
 for each row execute function public.madbet_enforce_game_active();
drop trigger if exists madbet_kenod_active_guard on public.madbet_kenod_rounds;
create trigger madbet_kenod_active_guard before insert on public.madbet_kenod_rounds
 for each row execute function public.madbet_enforce_game_active();

-- Historique paginé des tickets des quatre moteurs Crash partagés.
create or replace function public.madbet_v30_my_history_page(p_game text,p_limit integer default 10,p_offset integer default 0)
returns jsonb language sql stable security definer set search_path = '' as $fn$
 select coalesce(jsonb_agg(jsonb_build_object('bet_id',b.id,'round_no',r.round_no,'slot',b.slot,
  'stake',b.stake,'status',b.status,'multiplier',coalesce(b.cashout_multiplier,r.crash_multiplier),
  'payout',b.payout,'placed_at',b.placed_at,'seed_hash',r.seed_hash,
  'server_seed',case when r.phase='finished' then r.seed else null end,'seed_nonce',r.round_no)
  order by b.placed_at desc),'[]'::jsonb)
 from (select * from public.madbet_v30_shared_bets where user_id=auth.uid() and game=p_game
  order by placed_at desc limit greatest(1,least(coalesce(p_limit,10),30)) offset greatest(0,coalesce(p_offset,0))) b
 join public.madbet_v30_shared_rounds r on r.id=b.round_id;
$fn$;

-- Appelée par l'interface avant de quitter une page de jeu. Aucune mise n'est remboursée.
create or replace function public.madbet_abandon_active_bets()
returns jsonb language plpgsql security definer set search_path = '' as $fn$
declare v_uid uuid:=auth.uid(); v_crash integer:=0; v_virtual integer:=0; v_minos integer:=0;
begin
 if v_uid is null then raise exception 'Authentification requise.'; end if;
 update public.klsbet_game_bets set status='lost',settled_at=clock_timestamp()
  where user_id=v_uid and status='active'; get diagnostics v_crash=row_count;
 update public.madbet_v30_shared_bets set status='lost'
  where user_id=v_uid and status='pending'; get diagnostics v_virtual=row_count;
 update public.madbet_minos_games set status='lost',payout=0,settled_at=clock_timestamp()
  where user_id=v_uid and status='active'; get diagnostics v_minos=row_count;
 return jsonb_build_object('abandoned',v_crash+v_virtual+v_minos,'crash_bets',v_crash,
   'shared_bets',v_virtual,'minos_games',v_minos,'refunded',false);
end;
$fn$;

revoke all on function public.madbet_v30_crash_point(text) from public,anon,authenticated;
revoke all on function public.madbet_game_is_enabled(text) from public,anon;
revoke all on function public.madbet_admin_game_controls() from public,anon;
revoke all on function public.madbet_admin_set_game_active(text,boolean) from public,anon;
revoke all on function public.madbet_enforce_game_active() from public,anon,authenticated;
revoke all on function public.madbet_abandon_active_bets() from public,anon;
revoke all on function public.madbet_v30_my_history_page(text,integer,integer) from public,anon;
grant execute on function public.madbet_game_is_enabled(text) to authenticated;
grant execute on function public.madbet_admin_game_controls() to authenticated;
grant execute on function public.madbet_admin_set_game_active(text,boolean) to authenticated;
grant execute on function public.madbet_abandon_active_bets() to authenticated;
grant execute on function public.madbet_v30_my_history_page(text,integer,integer) to authenticated;
commit;
