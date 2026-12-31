begin;
create or replace function public.mb_crash_extra(p_game text) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare v_round uuid;
begin
  if auth.uid() is null then raise exception 'Authentification requise.'; end if;
  select id into v_round from public.mb_crash_rounds where game=p_game order by round_no desc limit 1;
  return jsonb_build_object(
    'totals',(select jsonb_build_object('players',count(distinct user_id),'staked',coalesce(sum(stake),0),'won',coalesce(sum(payout),0))
       from public.mb_crash_bets where round_id=v_round),
    'bets',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select 'Joueur '||left(md5(user_id::text),5) as player,stake,status,multiplier
       from public.mb_crash_bets where round_id=v_round order by stake desc limit 20) x),
    'chat',(select coalesce(jsonb_agg(to_jsonb(y) order by y.id),'[]') from (select id,'Joueur '||left(md5(user_id::text),5) as player,body
       from public.mb_crash_chat where game=p_game order by id desc limit 30) y));
end $f$;
-- Casino et Grattage : désactivés tant qu'un administrateur ne les active pas.
create table public.mb_instant_games(game text primary key, active boolean not null default false);
insert into public.mb_instant_games(game) values ('roulette'),('dice'),('scratch');
alter table public.mb_instant_games enable row level security;
revoke all on public.mb_instant_games from public, anon, authenticated;
create function public.mb_instant_guard() returns trigger language plpgsql security definer set search_path='' as $f$
begin
  if not coalesce((select active from public.mb_instant_games where game=coalesce(to_jsonb(new)->>'game','scratch')),false) then
    raise exception 'Jeu désactivé.'; end if;
  return new;
end $f$;
create trigger mb_guard before insert on public.mb_casino_plays for each row execute function public.mb_instant_guard();
create trigger mb_guard before insert on public.mb_scratch_plays for each row execute function public.mb_instant_guard();
create function public.mb_instant_admin_set(p_game text,p_active boolean) returns void language plpgsql security definer set search_path='' as $f$
begin
  if not coalesce(public.klsbet_cash_is_admin(),false) then raise exception 'Accès administrateur requis.'; end if;
  update public.mb_instant_games set active=p_active where game=p_game;
  if not found then raise exception 'Jeu inconnu.'; end if;
end $f$;
revoke all on function public.mb_instant_guard(), public.mb_instant_admin_set(text,boolean) from public, anon;
grant execute on function public.mb_instant_admin_set(text,boolean) to authenticated;
commit;
