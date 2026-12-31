begin;
create table public.mb_crash_chat(id bigint generated always as identity primary key,
  game text not null references public.mb_crash_games, user_id uuid not null,
  body text not null check (char_length(body) between 1 and 120), created_at timestamptz not null default now());
alter table public.mb_crash_chat enable row level security;
revoke all on public.mb_crash_chat from public, anon, authenticated;

create function public.mb_crash_extra(p_game text) returns jsonb
language plpgsql security definer set search_path='' as $f$
begin
  if auth.uid() is null then raise exception 'Authentification requise.'; end if;
  return jsonb_build_object(
    'bets',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (
      select 'Joueur '||left(md5(b.user_id::text),5) as player,b.stake,b.status,b.multiplier from public.mb_crash_bets b
      where b.round_id=(select id from public.mb_crash_rounds where game=p_game order by round_no desc limit 1)
      order by b.stake desc limit 20) x),
    'chat',(select coalesce(jsonb_agg(to_jsonb(y) order by y.id),'[]') from (
      select id,'Joueur '||left(md5(user_id::text),5) as player,body from public.mb_crash_chat
      where game=p_game order by id desc limit 30) y));
end $f$;

create function public.mb_crash_say(p_game text,p_body text) returns void
language plpgsql security definer set search_path='' as $f$
declare u uuid:=auth.uid();
begin
  if not exists(select 1 from public.profiles where user_id=u and coalesce(is_suspended,false)=false) then
    raise exception 'Compte introuvable ou suspendu.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mb-chat:'||u,0));
  if exists(select 1 from public.mb_crash_chat where user_id=u and created_at>clock_timestamp()-interval '3 seconds') then
    raise exception 'Patientez avant d’envoyer un autre message.'; end if;
  insert into public.mb_crash_chat(game,user_id,body,created_at) values(p_game,u,btrim(p_body),clock_timestamp());
end $f$;

create function public.mb_crash_admin_set(p_game text,p_active boolean,p_min bigint,p_max bigint) returns void
language plpgsql security definer set search_path='' as $f$
begin
  if not coalesce(public.klsbet_cash_is_admin(),false) then raise exception 'Accès administrateur requis.'; end if;
  update public.mb_crash_games set active=p_active,min_stake=p_min,max_stake=p_max where game=p_game;
  if not found then raise exception 'Jeu inconnu.'; end if;
end $f$;

revoke all on function public.mb_crash_extra(text), public.mb_crash_say(text,text), public.mb_crash_admin_set(text,boolean,bigint,bigint) from public, anon;
grant execute on function public.mb_crash_extra(text), public.mb_crash_say(text,text), public.mb_crash_admin_set(text,boolean,bigint,bigint) to authenticated;
commit;
