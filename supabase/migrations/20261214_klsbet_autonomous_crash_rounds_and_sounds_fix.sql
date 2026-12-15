-- KLSBET: keep Aviator GM and JetX rounds advancing without connected players.
-- The one-minute cron tick catches up every elapsed round in sequence; active
-- clients still use the existing live RPCs for sub-second display updates.
-- Existing bets, wallets, payouts, seeds and settled rows are preserved.

begin;

create or replace function public.klsbet_jetx_autonomous_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_round public.klsbet_jetx_rounds;
  v_crash_time timestamptz;
  v_seed text;
  v_crash_at numeric;
  v_next_no bigint;
  v_step integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('klsbet-jetx-global-round'));

  loop
    v_step := v_step + 1;
    exit when v_step > 500;

    select jr.* into v_round
      from public.klsbet_jetx_rounds jr
     order by jr.round_no desc
     limit 1
     for update;

    if not found then
      select coalesce(max(jr.round_no), 0) + 1 into v_next_no
        from public.klsbet_jetx_rounds jr;
      v_seed := encode(extensions.gen_random_bytes(32), 'hex');
      v_crash_at := public.klsbet_jetx_crash_from_seed(v_seed);
      insert into public.klsbet_jetx_rounds
        (round_no, starts_at, seed, seed_hash, crash_at, status)
      values
        (v_next_no, v_now + interval '5 seconds', v_seed,
         encode(extensions.digest(v_seed, 'sha256'), 'hex'), v_crash_at, 'waiting');
      exit;
    end if;

    v_crash_time := v_round.starts_at
      + make_interval(secs => ln(v_round.crash_at::double precision) / 0.06);

    if v_round.status <> 'crashed' and v_now >= v_crash_time then
      update public.klsbet_jetx_rounds jr
         set status = 'crashed', crashed_at = v_crash_time
       where jr.id = v_round.id;
      update public.klsbet_jetx_bets jb
         set status = 'lost', settled_at = v_crash_time
       where jb.round_id = v_round.id and jb.status = 'active';
      continue;
    end if;

    if v_round.status = 'crashed' then
      if v_now < coalesce(v_round.crashed_at, v_crash_time) + interval '5 seconds' then
        exit;
      end if;

      v_next_no := v_round.round_no + 1;
      v_seed := encode(extensions.gen_random_bytes(32), 'hex');
      v_crash_at := public.klsbet_jetx_crash_from_seed(v_seed);
      insert into public.klsbet_jetx_rounds
        (round_no, starts_at, seed, seed_hash, crash_at, status)
      values
        (v_next_no, coalesce(v_round.crashed_at, v_crash_time) + interval '5 seconds',
         v_seed, encode(extensions.digest(v_seed, 'sha256'), 'hex'), v_crash_at, 'waiting');
      continue;
    end if;

    if v_round.status = 'waiting' and v_now >= v_round.starts_at then
      update public.klsbet_jetx_rounds jr
         set status = 'flying'
       where jr.id = v_round.id;
    end if;
    exit;
  end loop;
end;
$$;

create or replace function public.klsbet_aviator_autonomous_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_round public.klsbet_aviator_rounds;
  v_crash_time timestamptz;
  v_crash_at numeric(12,2);
  v_step integer := 0;
begin
  perform pg_advisory_xact_lock(hashtext('klsbet-aviator-global-round'));

  loop
    v_step := v_step + 1;
    exit when v_step > 500;

    select ar.* into v_round
      from public.klsbet_aviator_rounds ar
     order by ar.round_no desc
     limit 1
     for update;

    if not found then
      v_crash_at := greatest(1.01, least(1000,
        floor((0.99 / (1 - random())) * 100) / 100));
      insert into public.klsbet_aviator_rounds(starts_at, crash_at, status)
      values(v_now + interval '5 seconds', v_crash_at, 'waiting')
      returning * into v_round;
      insert into public.klsbet_aviator_bets(round_id, user_id, slot, stake)
        select v_round.id, p.user_id, p.slot, p.stake
          from public.klsbet_aviator_pending_bets p
        on conflict (round_id, user_id, slot) do nothing;
      delete from public.klsbet_aviator_pending_bets;
      exit;
    end if;

    v_crash_time := v_round.starts_at
      + make_interval(secs => ln(v_round.crash_at::double precision) / 0.115);

    if v_round.status <> 'crashed' and v_now >= v_crash_time then
      update public.klsbet_aviator_rounds ar
         set status = 'crashed', crashed_at = v_crash_time
       where ar.id = v_round.id;
      update public.klsbet_aviator_bets ab
         set status = 'lost', settled_at = v_crash_time
       where ab.round_id = v_round.id and ab.status = 'active';
      continue;
    end if;

    if v_round.status = 'crashed' then
      -- Preserve the existing three-second result display plus five-second
      -- preparation window before the next round begins.
      if v_now < coalesce(v_round.crashed_at, v_crash_time) + interval '8 seconds' then
        exit;
      end if;
      v_crash_at := greatest(1.01, least(1000,
        floor((0.99 / (1 - random())) * 100) / 100));
      insert into public.klsbet_aviator_rounds(starts_at, crash_at, status)
      values(coalesce(v_round.crashed_at, v_crash_time) + interval '8 seconds', v_crash_at, 'waiting')
      returning * into v_round;
      insert into public.klsbet_aviator_bets(round_id, user_id, slot, stake)
        select v_round.id, p.user_id, p.slot, p.stake
          from public.klsbet_aviator_pending_bets p
        on conflict (round_id, user_id, slot) do nothing;
      delete from public.klsbet_aviator_pending_bets;
      continue;
    end if;

    if v_round.status = 'waiting' and v_now >= v_round.starts_at then
      update public.klsbet_aviator_rounds ar
         set status = 'flying'
       where ar.id = v_round.id;
    end if;
    exit;
  end loop;
end;
$$;

create or replace function public.klsbet_autonomous_crash_games_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.klsbet_jetx_autonomous_tick();
  perform public.klsbet_aviator_autonomous_tick();
end;
$$;

revoke all on function public.klsbet_jetx_autonomous_tick() from public, anon, authenticated;
revoke all on function public.klsbet_aviator_autonomous_tick() from public, anon, authenticated;
revoke all on function public.klsbet_autonomous_crash_games_tick() from public, anon, authenticated;

-- Install/update one server-side schedule. pg_cron runs once per minute and
-- the tick functions replay any missed round transitions in chronological order.
do $$
begin
  if to_regclass('cron.job') is not null then
    execute 'select cron.unschedule(jobid) from cron.job where jobname = ''klsbet-autonomous-crash-games''';
    execute $schedule$
      select cron.schedule(
        'klsbet-autonomous-crash-games',
        '* * * * *',
        'select public.klsbet_autonomous_crash_games_tick();'
      )
    $schedule$;
  else
    raise notice 'pg_cron is not enabled. Enable the pg_cron extension, then rerun this migration to activate autonomous rounds.';
  end if;
end;
$$;

commit;
