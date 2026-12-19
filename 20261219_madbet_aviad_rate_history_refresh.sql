-- MadBet AviaD MG : réappliquer le taux serveur à 0,07 et synchroniser les preuves.
-- À exécuter dans Supabase SQL Editor après les autres migrations AviaD.
begin;

create or replace function public.klsbet_game_rate(p_game text)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case when lower(trim(coalesce(p_game,''))) = 'aviator'
    then 0.07::numeric else 0.06::numeric end;
$$;

create or replace function public.klsbet_aviator_list_proofs(p_limit integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare v_result jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'round_id',id,
    'round_no',round_no,
    'status','crashed',
    'crash_at',crash_at,
    'server_seed_hash',server_seed_hash,
    'created_at',starts_at
  ) order by round_no desc),'[]'::jsonb)
  into v_result
  from (
    select * from public.klsbet_game_rounds
    where game='aviator'
      and starts_at + (ln(crash_at::double precision)/0.07::double precision)*interval '1 second' + interval '3 seconds' <= now()
    order by round_no desc
    limit greatest(1,least(coalesce(p_limit,30),100))
  ) r;
  return v_result;
end;
$function$;

create or replace function public.klsbet_aviator_get_proof(p_round_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare r public.klsbet_game_rounds%rowtype; v_revealed boolean;
begin
  select * into r from public.klsbet_game_rounds where id=p_round_id and game='aviator';
  if not found then return jsonb_build_object('available',false,'message','Preuve introuvable.'); end if;
  v_revealed := now() >= r.starts_at + (ln(r.crash_at::double precision)/0.07::double precision)*interval '1 second' + interval '3 seconds';
  return jsonb_build_object(
    'available',true,
    'revealed',v_revealed,
    'round_id',r.id,
    'round_no',r.round_no,
    'server_seed_hash',r.server_seed_hash,
    'client_seed',r.client_seed,
    'nonce',r.nonce,
    'server_seed',case when v_revealed then r.server_seed else null end,
    'crash_at',case when v_revealed then r.crash_at else null end
  );
end;
$function$;

revoke all on function public.klsbet_game_rate(text) from public,anon,authenticated;
revoke all on function public.klsbet_aviator_list_proofs(integer), public.klsbet_aviator_get_proof(uuid) from public,anon;
grant execute on function public.klsbet_aviator_list_proofs(integer), public.klsbet_aviator_get_proof(uuid) to authenticated;

commit;
