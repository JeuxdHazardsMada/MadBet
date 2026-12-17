-- MadBet v2.4.37 — always-on scheduler for SpliX MG, OriZ MG, ProteX and SkyMe MG.
-- Additive only. Auth, cash deposits/withdrawals, cash_wallets, JetAv and AviaD are untouched.
begin;

create or replace function public.madbet_v34_tick_all()
returns jsonb
language plpgsql
security definer
set search_path=''
as $f$
declare
  v_game text;
  v_round public.madbet_v30_shared_rounds%rowtype;
  v_now timestamptz;
  v_crash_at timestamptz;
  v_count integer:=0;
begin
  foreach v_game in array array['splix','oriz','protex','skyme'] loop
    v_now:=clock_timestamp();
    perform pg_advisory_xact_lock(hashtextextended('madbet-v30-round:'||v_game,0));

    select * into v_round
      from public.madbet_v30_shared_rounds
     where game=v_game and phase in ('betting','running','crashed')
     order by round_no desc limit 1 for update;

    if not found then
      insert into public.madbet_v30_shared_rounds
        (game,round_no,seed,seed_hash,crash_multiplier,betting_ends_at)
      select v_game,coalesce(max(round_no),0)+1,
        encode(extensions.gen_random_bytes(32),'hex'),'',
        1.00,v_now+interval '8 seconds'
      from public.madbet_v30_shared_rounds where game=v_game
      returning * into v_round;

      update public.madbet_v30_shared_rounds
         set seed_hash=encode(extensions.digest(convert_to(v_round.seed,'UTF8'),'sha256'),'hex'),
             crash_multiplier=public.madbet_v30_crash_point(v_round.seed)
       where id=v_round.id returning * into v_round;
    end if;

    if v_round.phase='betting' and v_now>=v_round.betting_ends_at then
      update public.madbet_v30_shared_rounds
         set phase='running',started_at=v_round.betting_ends_at
       where id=v_round.id returning * into v_round;
    end if;

    if v_round.phase='running' then
      v_crash_at:=v_round.started_at
        + public.madbet_v33_crash_elapsed(v_game,v_round.crash_multiplier)*interval '1 second';
      if v_now>=v_crash_at then
        update public.madbet_v30_shared_rounds
           set phase='crashed',crashed_at=v_crash_at
         where id=v_round.id returning * into v_round;
        update public.madbet_v30_shared_bets
           set status='lost'
         where round_id=v_round.id and status='pending';
      end if;
    end if;

    if v_round.phase='crashed' and v_now>=v_round.crashed_at+interval '5 seconds' then
      update public.madbet_v30_shared_rounds
         set phase='finished',finished_at=v_now
       where id=v_round.id;

      insert into public.madbet_v30_shared_rounds
        (game,round_no,seed,seed_hash,crash_multiplier,betting_ends_at)
      select v_game,coalesce(max(round_no),0)+1,
        encode(extensions.gen_random_bytes(32),'hex'),'',
        1.00,v_now+interval '8 seconds'
      from public.madbet_v30_shared_rounds where game=v_game
      returning * into v_round;

      update public.madbet_v30_shared_rounds
         set seed_hash=encode(extensions.digest(convert_to(v_round.seed,'UTF8'),'sha256'),'hex'),
             crash_multiplier=public.madbet_v30_crash_point(v_round.seed)
       where id=v_round.id;
    end if;
    v_count:=v_count+1;
  end loop;
  return jsonb_build_object('ok',true,'games_ticked',v_count,'ticked_at',clock_timestamp());
end;
$f$;

revoke all on function public.madbet_v34_tick_all() from public,anon,authenticated;
-- Supabase pg_cron provides a persistent server-side heartbeat, even with no players connected.
create extension if not exists pg_cron with schema pg_catalog;
do $schedule$
declare v_job bigint;
begin
  for v_job in select jobid from cron.job where jobname='madbet-v34-four-games-heartbeat'
  loop
    perform cron.unschedule(v_job);
  end loop;
  perform cron.schedule(
    'madbet-v34-four-games-heartbeat',
    '* * * * *',
    'select public.madbet_v34_tick_all();'
  );
end;
$schedule$;

commit;
