-- KLSBET JetX: fix PL/pgSQL ambiguity on the r.id reference in klsbet_jetx_live().
-- Apply this migration in Supabase SQL Editor after the existing JetX migrations.

create or replace function public.klsbet_jetx_live()
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_round public.klsbet_jetx_rounds;
  v_now timestamptz := clock_timestamp();
  v_history jsonb;
  v_multiplier numeric;
  v_crash_time timestamptz;
  v_players int;
  v_total bigint;
begin
  v_round := public.klsbet_jetx_ensure_round();

  v_crash_time := v_round.starts_at
    + make_interval(secs => ln(v_round.crash_at::double precision) / 0.0005);

  v_multiplier := case
    when v_now < v_round.starts_at then 1.00
    when v_now >= v_crash_time then v_round.crash_at
    else least(
      v_round.crash_at,
      round(exp(extract(epoch from (v_now - v_round.starts_at)) * 0.0005)::numeric, 2)
    )
  end;

  select count(distinct jb.user_id), coalesce(sum(jb.stake), 0)
    into v_players, v_total
  from public.klsbet_jetx_bets as jb
  where jb.round_id = v_round.id;

  select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'no', h.round_no,
          'startAt', h.starts_at,
          'crashAt', h.crash_at,
          'serverSeedHash', h.seed_hash,
          'serverSeed', h.seed
        )
        order by h.round_no desc
      ),
      '[]'::jsonb
    )
    into v_history
  from (
    select jr.round_no, jr.starts_at, jr.crash_at, jr.seed_hash, jr.seed
    from public.klsbet_jetx_rounds as jr
    where jr.status = 'crashed'
    order by jr.round_no desc
    limit 30
  ) as h;

  return jsonb_build_object(
    'serverTime', v_now,
    'current', jsonb_build_object(
      'id', v_round.id,
      'no', v_round.round_no,
      'startAt', v_round.starts_at,
      'status', v_round.status,
      'multiplier', v_multiplier,
      'crashAt', case when v_round.status = 'crashed' then v_round.crash_at else null end,
      'serverSeedHash', v_round.seed_hash,
      'serverSeed', case when v_round.status = 'crashed' then v_round.seed else null end,
      'elapsedMs', greatest(0, (extract(epoch from (v_now - v_round.starts_at)) * 1000)::bigint)
    ),
    'history', v_history,
    'players', v_players,
    'totalStake', v_total,
    'distributionTarget', jsonb_build_object(
      '1.00-1.99x', 60,
      '2.00-4.99x', 28,
      '5.00-9.99x', 9,
      '10.00x+', 3
    )
  );
end;
$$;

revoke all on function public.klsbet_jetx_live() from public, anon;
grant execute on function public.klsbet_jetx_live() to authenticated;
