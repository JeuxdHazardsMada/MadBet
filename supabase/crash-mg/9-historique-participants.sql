-- À exécuter après 8-crash-stats.sql : heure des tours et participants restants.
begin;
do $$ declare d text := pg_get_functiondef('public.mb_crash_state(text)'::regprocedure);
begin
  if position('select round_no,point,seed,seed_hash from' in d)=0 then raise exception 'mb_crash_state inattendue.'; end if;
  execute replace(replace(d,'select round_no,point,seed,seed_hash from','select round_no,point,seed,seed_hash,starts_at from'),
    'order by round_no desc limit 20) h','order by round_no desc limit 30) h');
end $$;

create or replace function public.mb_crash_extra(p_game text) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare v_round uuid;
begin
  if auth.uid() is null then raise exception 'Authentification requise.'; end if;
  select id into v_round from public.mb_crash_rounds where game=p_game order by round_no desc limit 1;
  return jsonb_build_object(
    'totals',(select jsonb_build_object('players',count(distinct user_id),'staked',coalesce(sum(stake),0),'won',coalesce(sum(payout),0),
       'remaining',count(distinct user_id)-count(distinct user_id) filter (where payout>0))
       from public.mb_crash_bets where round_id=v_round),
    'bets',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select 'Joueur '||left(md5(user_id::text),5) as player,stake,status,multiplier
       from public.mb_crash_bets where round_id=v_round order by stake desc limit 20) x),
    'chat',(select coalesce(jsonb_agg(to_jsonb(y) order by y.id),'[]') from (select id,'Joueur '||left(md5(user_id::text),5) as player,body
       from public.mb_crash_chat where game=p_game order by id desc limit 30) y));
end $f$;
commit;
