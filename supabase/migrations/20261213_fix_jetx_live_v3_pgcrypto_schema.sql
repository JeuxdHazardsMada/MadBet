-- KLSBET JetX FIX V3: qualify pgcrypto functions when search_path is empty.
-- Also retain the V2 fix for the ambiguous round reference.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
do $$
declare v_schema text;
begin
  select n.nspname into v_schema
  from pg_extension e join pg_namespace n on n.oid=e.extnamespace
  where e.extname='pgcrypto';
  if v_schema is distinct from 'extensions' then
    alter extension pgcrypto set schema extensions;
  end if;
end;
$$;

-- KLSBET JetX: fix the ambiguity in BOTH klsbet_jetx_ensure_round()
-- and klsbet_jetx_live(). The earlier patch replaced only the live function;
-- the nested ensure_round() still had a PL/pgSQL variable named r and SQL
-- table aliases named r, which can trigger: column reference "r.id" is ambiguous.

create or replace function public.klsbet_jetx_ensure_round()
returns public.klsbet_jetx_rounds
language plpgsql
security definer
set search_path=''
as $$
declare
  v_round public.klsbet_jetx_rounds;
  v_round_no bigint;
  v_now timestamptz := clock_timestamp();
  v_seed text;
  v_crash_at numeric;
  v_crash_time timestamptz;
begin
  perform pg_advisory_xact_lock(hashtext('klsbet-jetx-global-round'));

  update public.klsbet_jetx_rounds as jr
  set status='crashed',
      crashed_at=jr.starts_at + make_interval(secs => ln(jr.crash_at::double precision) / 0.06)
  where jr.status <> 'crashed'
    and jr.starts_at + make_interval(secs => ln(jr.crash_at::double precision) / 0.06) <= v_now;

  update public.klsbet_jetx_bets as jb
  set status='lost', settled_at=coalesce(jr.crashed_at, v_now)
  from public.klsbet_jetx_rounds as jr
  where jb.round_id=jr.id
    and jb.status='active'
    and jr.status='crashed';

  v_round_no := floor(extract(epoch from v_now) / 90)::bigint;
  select jr.* into v_round
  from public.klsbet_jetx_rounds as jr
  where jr.round_no=v_round_no
  for update;

  if not found then
    v_seed := encode(extensions.gen_random_bytes(32), 'hex');
    v_crash_at := public.klsbet_jetx_crash_from_seed(v_seed);
    insert into public.klsbet_jetx_rounds
      (round_no, starts_at, seed, seed_hash, crash_at, status)
    values
      (v_round_no, to_timestamp(v_round_no * 90) + interval '5 seconds',
       v_seed, encode(extensions.digest(v_seed, 'sha256'), 'hex'), v_crash_at, 'waiting')
    returning * into v_round;
  end if;

  v_crash_time := v_round.starts_at
    + make_interval(secs => ln(v_round.crash_at::double precision) / 0.06);

  if v_round.status <> 'crashed' and v_now >= v_crash_time then
    update public.klsbet_jetx_rounds as jr
    set status='crashed', crashed_at=v_crash_time
    where jr.id=v_round.id
    returning jr.* into v_round;

    update public.klsbet_jetx_bets as jb
    set status='lost', settled_at=v_crash_time
    where jb.round_id=v_round.id and jb.status='active';
  elsif v_round.status='waiting' and v_now >= v_round.starts_at then
    update public.klsbet_jetx_rounds as jr
    set status='flying'
    where jr.id=v_round.id
    returning jr.* into v_round;
  end if;

  return v_round;
end;
$$;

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
    + make_interval(secs => ln(v_round.crash_at::double precision) / 0.06);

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
        ) order by h.round_no desc
      ), '[]'::jsonb
    ) into v_history
  from (
    select jr.round_no, jr.starts_at, jr.crash_at, jr.seed_hash, jr.seed
    from public.klsbet_jetx_rounds as jr
    where jr.status='crashed'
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
      'crashAt', case when v_round.status='crashed' then v_round.crash_at else null end,
      'serverSeedHash', v_round.seed_hash,
      'serverSeed', case when v_round.status='crashed' then v_round.seed else null end,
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

revoke all on function public.klsbet_jetx_ensure_round() from public, anon, authenticated;
revoke all on function public.klsbet_jetx_live() from public, anon;
grant execute on function public.klsbet_jetx_live() to authenticated;
