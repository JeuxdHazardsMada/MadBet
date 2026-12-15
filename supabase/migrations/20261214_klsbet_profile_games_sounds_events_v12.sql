-- KLSBET ciblé : Mes Paris, événements Foot Virtuel en temps réel.
-- Ne modifie ni wallet, ni tickets, ni règlement des paris.
begin;

create or replace function public.klsbet_jetx_my_bets(p_limit integer default 100)
returns table (
  id uuid,
  round_no bigint,
  stake bigint,
  status text,
  payout bigint,
  cashout_multiplier numeric,
  created_at timestamptz,
  settled_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, r.round_no, b.stake, b.status, b.payout,
         b.cashout_multiplier, b.created_at, b.settled_at
  from public.klsbet_jetx_bets b
  join public.klsbet_jetx_rounds r on r.id=b.round_id
  where auth.uid() is not null and b.user_id=auth.uid()
  order by b.created_at desc
  limit greatest(1,least(coalesce(p_limit,100),100));
$$;
revoke all on function public.klsbet_jetx_my_bets(integer) from public,anon;
grant execute on function public.klsbet_jetx_my_bets(integer) to authenticated;

create or replace function public.klsbet_virtual_v10_sync_live_events(p_match_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_match record;
  v_minute integer;
  v_home_score integer;
  v_away_score integer;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  perform pg_advisory_xact_lock(hashtext('klsbet-v10-event:'||coalesce(p_match_id,'')));
  select match_id,match_status,started_at,home_score,away_score
    into v_match
  from public.klsbet_virtual_match_results
  where match_id=p_match_id;
  if not found then raise exception 'Match introuvable.'; end if;
  if v_match.match_status <> 'live' or v_match.started_at is null then
    return jsonb_build_object('ok',true,'status',v_match.match_status);
  end if;
  -- Le client ne choisit jamais la minute : elle est calculée côté serveur à partir du démarrage réel.
  v_minute := greatest(0,least(90,floor(extract(epoch from (clock_timestamp()-v_match.started_at))*0.75)::integer));
  perform public.klsbet_virtual_v9_emit_events(p_match_id,v_minute);
  select count(*) filter(where event_type='goal' and team_side='home')::integer,
         count(*) filter(where event_type='goal' and team_side='away')::integer
    into v_home_score,v_away_score
  from public.klsbet_virtual_match_events where match_id=p_match_id;
  update public.klsbet_virtual_match_results
     set home_score=coalesce(v_home_score,0),
         away_score=coalesce(v_away_score,0),
         match_minute=greatest(coalesce(match_minute,0),v_minute),
         result_updated_at=clock_timestamp()
   where match_id=p_match_id and match_status='live'
     and (coalesce(match_minute,0) < v_minute
       or home_score is distinct from coalesce(v_home_score,0)
       or away_score is distinct from coalesce(v_away_score,0));
  return jsonb_build_object('ok',true,'minute',v_minute,'home_score',coalesce(v_home_score,0),'away_score',coalesce(v_away_score,0));
end;
$$;
revoke all on function public.klsbet_virtual_v10_sync_live_events(text) from public,anon;
grant execute on function public.klsbet_virtual_v10_sync_live_events(text) to authenticated,service_role;

commit;
