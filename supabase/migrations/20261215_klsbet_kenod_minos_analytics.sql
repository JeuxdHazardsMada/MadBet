-- KLSBET 2.4.11: analytics personnelles et historiques détaillés KenoD/MinoS.
-- Les statistiques sont calculées depuis les parties réelles de l'utilisateur connecté.
-- Cette migration ne modifie ni le RNG, ni les mises, ni les paiements.

create index if not exists klsbet_keno_created_idx
  on public.klsbet_keno_draws(created_at desc);
create index if not exists klsbet_minos_created_idx
  on public.klsbet_minos_games(created_at desc);

create or replace function public.klsbet_keno_analytics(p_days integer default 30)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); d integer := least(greatest(coalesce(p_days,30),1),365);
  result jsonb;
begin
  if u is null then raise exception 'Connexion requise.'; end if;
  with scoped as (
    select * from public.klsbet_keno_draws
    where user_id=u and created_at >= now() - make_interval(days => d)
  ), freq as (
    select n as number, count(*)::integer as appearances
    from scoped cross join lateral unnest(drawn_numbers) n
    group by n
  ), allnums as (
    select g as number, coalesce(f.appearances,0) as appearances
    from generate_series(1,40) g left join freq f on f.number=g
  )
  select jsonb_build_object(
    'period_days',d,
    'total_games',(select count(*) from scoped),
    'total_stake',(select coalesce(sum(stake),0) from scoped),
    'total_payout',(select coalesce(sum(payout),0) from scoped),
    'net_result',(select coalesce(sum(payout-stake),0) from scoped where status in ('won','lost')),
    'average_matches',(select round(avg(matches)::numeric,2) from scoped),
    'average_multiplier',(select round(avg(multiplier)::numeric,4) from scoped),
    'total_matches',(select coalesce(sum(matches),0) from scoped),
    'frequencies',(select coalesce(jsonb_agg(jsonb_build_object('number',number,'appearances',appearances) order by number),'[]'::jsonb) from allnums),
    'recent',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'created_at',created_at,'matches',matches,'stake',stake,'payout',payout,'drawn_numbers',drawn_numbers) order by created_at desc),'[]'::jsonb) from (select * from scoped order by created_at desc limit 10) x)
  ) into result;
  return result;
end; $$;

create or replace function public.klsbet_keno_history(p_limit integer default 10,p_offset integer default 0)
returns setof jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  return query
  select jsonb_build_object(
    'id',d.id,'created_at',d.created_at,'selected_numbers',d.selected_numbers,
    'drawn_numbers',d.drawn_numbers,'matches',d.matches,'stake',d.stake,
    'multiplier',d.multiplier,'payout',d.payout,'balance_after',d.balance_after,
    'client_seed',d.client_seed,'nonce',d.nonce,'server_seed',d.server_seed,
    'server_seed_hash',d.server_seed_hash,'algorithm',d.algorithm
  ) from public.klsbet_keno_draws d
  where d.user_id=auth.uid() order by d.created_at desc
  limit least(greatest(coalesce(p_limit,10),1),50) offset greatest(coalesce(p_offset,0),0);
end; $$;

create or replace function public.klsbet_minos_analytics(p_days integer default 30)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  u uuid := auth.uid(); d integer := least(greatest(coalesce(p_days,30),1),365);
  result jsonb;
begin
  if u is null then raise exception 'Connexion requise.'; end if;
  with scoped as (
    select * from public.klsbet_minos_games
    where user_id=u and created_at >= now() - make_interval(days => d)
  )
  select jsonb_build_object(
    'period_days',d,
    'total_games',(select count(*) from scoped),
    'won_games',(select count(*) from scoped where status='won'),
    'lost_games',(select count(*) from scoped where status='lost'),
    'active_games',(select count(*) from scoped where status='active'),
    'total_stake',(select coalesce(sum(stake),0) from scoped),
    'total_payout',(select coalesce(sum(payout),0) from scoped),
    'net_result',(select coalesce(sum(payout-stake),0) from scoped where status in ('won','lost')),
    'win_rate',(select case when count(*) filter(where status in ('won','lost'))=0 then 0 else round(100.0*count(*) filter(where status='won')/count(*) filter(where status in ('won','lost')),2) end from scoped),
    'average_multiplier',(select round(avg(multiplier) filter(where status='won')::numeric,3) from scoped),
    'average_opened',(select round(avg(cardinality(opened_cells))::numeric,2) from scoped),
    'average_duration_seconds',(select round(avg(extract(epoch from (finished_at-created_at)))::numeric,1) from scoped where finished_at is not null),
    'recent',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'created_at',created_at,'finished_at',finished_at,'status',status,'stake',stake,'mine_count',mine_count,'opened_cells',opened_cells,'opened_count',cardinality(opened_cells),'multiplier',multiplier,'payout',payout,'balance_after',balance_after,'server_seed_hash',server_seed_hash) order by created_at desc),'[]'::jsonb) from (select * from scoped order by created_at desc limit 10) x)
  ) into result;
  return result;
end; $$;

create or replace function public.klsbet_minos_history(p_limit integer default 10,p_offset integer default 0)
returns setof jsonb language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  return query select jsonb_build_object(
    'id',g.id,'created_at',g.created_at,'updated_at',g.updated_at,'finished_at',g.finished_at,
    'mine_count',g.mine_count,'opened_count',cardinality(g.opened_cells),'opened_cells',g.opened_cells,
    'mine_cells',case when g.status <> 'active' then g.mine_cells else null end,
    'status',g.status,'stake',g.stake,'multiplier',g.multiplier,'payout',g.payout,
    'balance_after',g.balance_after,'client_seed',g.client_seed,'nonce',g.nonce,
    'server_seed',case when g.status <> 'active' then g.server_seed else null end,
    'server_seed_hash',g.server_seed_hash
  ) from public.klsbet_minos_games g where g.user_id=auth.uid()
  order by g.created_at desc limit least(greatest(coalesce(p_limit,10),1),50) offset greatest(coalesce(p_offset,0),0);
end; $$;

revoke all on function public.klsbet_keno_analytics(integer) from public,anon;
revoke all on function public.klsbet_minos_analytics(integer) from public,anon;
revoke all on function public.klsbet_keno_history(integer,integer) from public,anon;
revoke all on function public.klsbet_minos_history(integer,integer) from public,anon;
grant execute on function public.klsbet_keno_analytics(integer) to authenticated;
grant execute on function public.klsbet_minos_analytics(integer) to authenticated;
grant execute on function public.klsbet_keno_history(integer,integer) to authenticated;
grant execute on function public.klsbet_minos_history(integer,integer) to authenticated;
