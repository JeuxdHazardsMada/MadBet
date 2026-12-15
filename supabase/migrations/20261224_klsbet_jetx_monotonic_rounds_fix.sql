-- KLSBET JetX: monotonic shared rounds and monotonic client snapshots.
-- Repairs the epoch-bucket implementation from the later real-money migration,
-- which divided epoch seconds by 25000 and could revisit/overlap round numbers.
-- Keeps existing rounds and bets; does not touch wallet, stake, payout, or settlement rows.
begin;

create or replace function public.klsbet_jetx_ensure_round()
returns public.klsbet_jetx_rounds
language plpgsql security definer set search_path=''
as $$
declare
  v_round public.klsbet_jetx_rounds;
  v_now timestamptz := clock_timestamp();
  v_seed text;
  v_crash_at numeric;
  v_crash_time timestamptz;
  v_next_start timestamptz;
  v_next_no bigint;
begin
  perform pg_advisory_xact_lock(hashtext('klsbet-jetx-global-round'));

  -- Close any round whose deterministic crash time has passed.
  update public.klsbet_jetx_rounds as jr
     set status='crashed',
         crashed_at=jr.starts_at + make_interval(secs => ln(jr.crash_at::double precision) / 0.06)
   where jr.status <> 'crashed'
     and jr.starts_at + make_interval(secs => ln(jr.crash_at::double precision) / 0.06) <= v_now;

  -- Settle all active wagers from crashed rounds exactly once.
  update public.klsbet_jetx_bets as jb
     set status='lost', settled_at=coalesce(jr.crashed_at, v_now)
    from public.klsbet_jetx_rounds as jr
   where jb.round_id=jr.id and jb.status='active' and jr.status='crashed';

  select jr.* into v_round
    from public.klsbet_jetx_rounds as jr
   order by jr.round_no desc limit 1 for update;

  if not found then
    v_next_no := floor(extract(epoch from v_now))::bigint;
    v_next_start := v_now + interval '5 seconds';
  elsif v_round.status='crashed' then
    v_next_no := v_round.round_no + 1;
    v_next_start := greatest(v_now, coalesce(v_round.crashed_at, v_now)) + interval '5 seconds';
  else
    -- A waiting or flying round remains the one shared active round.
    v_crash_time := v_round.starts_at
      + make_interval(secs => ln(v_round.crash_at::double precision) / 0.06);
    if v_round.status <> 'crashed' and v_now >= v_crash_time then
      update public.klsbet_jetx_rounds as jr
         set status='crashed', crashed_at=v_crash_time
       where jr.id=v_round.id returning jr.* into v_round;
      update public.klsbet_jetx_bets as jb
         set status='lost', settled_at=v_crash_time
       where jb.round_id=v_round.id and jb.status='active';
      v_next_no := v_round.round_no + 1;
      v_next_start := greatest(v_now, v_crash_time) + interval '5 seconds';
    else
      if v_round.status='waiting' and v_now >= v_round.starts_at then
        update public.klsbet_jetx_rounds as jr set status='flying'
         where jr.id=v_round.id returning jr.* into v_round;
      end if;
      return v_round;
    end if;
  end if;

  v_seed := encode(extensions.gen_random_bytes(32), 'hex');
  v_crash_at := public.klsbet_jetx_crash_from_seed(v_seed);
  insert into public.klsbet_jetx_rounds
    (round_no, starts_at, seed, seed_hash, crash_at, status)
  values
    (v_next_no, v_next_start, v_seed,
     encode(extensions.digest(v_seed, 'sha256'), 'hex'), v_crash_at, 'waiting')
  returning * into v_round;

  return v_round;
end;
$$;

create or replace function public.klsbet_jetx_live()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_round public.klsbet_jetx_rounds;
  v_now timestamptz;
  v_history jsonb;
  v_multiplier numeric;
  v_crash_time timestamptz;
  v_players int;
  v_total bigint;
begin
  v_round := public.klsbet_jetx_ensure_round();
  v_now := clock_timestamp();
  v_crash_time := v_round.starts_at
    + make_interval(secs => ln(v_round.crash_at::double precision) / 0.06);

  v_multiplier := case
    when v_now < v_round.starts_at then 1.00
    when v_now >= v_crash_time then v_round.crash_at
    else least(v_round.crash_at,
      round(exp(extract(epoch from (v_now-v_round.starts_at)) * 0.06)::numeric, 2))
  end;

  select count(distinct jb.user_id), coalesce(sum(jb.stake),0)
    into v_players, v_total
    from public.klsbet_jetx_bets as jb where jb.round_id=v_round.id;

  select coalesce(jsonb_agg(jsonb_build_object(
      'no', h.round_no, 'startAt', h.starts_at, 'crashAt', h.crash_at,
      'serverSeedHash', h.seed_hash, 'serverSeed', h.seed
    ) order by h.round_no desc),'[]'::jsonb)
    into v_history
    from (select jr.round_no,jr.starts_at,jr.crash_at,jr.seed_hash,jr.seed
            from public.klsbet_jetx_rounds as jr
           where jr.status='crashed' order by jr.round_no desc limit 30) as h;

  return jsonb_build_object(
    'serverTime',v_now,
    'current',jsonb_build_object(
      'id',v_round.id,'no',v_round.round_no,'startAt',v_round.starts_at,
      'status',v_round.status,'multiplier',v_multiplier,
      'crashAt',case when v_round.status='crashed' then v_round.crash_at else null end,
      'serverSeedHash',v_round.seed_hash,
      'serverSeed',case when v_round.status='crashed' then v_round.seed else null end,
      'elapsedMs',greatest(0,(extract(epoch from(v_now-v_round.starts_at))*1000)::bigint)
    ),
    'history',v_history,'players',v_players,'totalStake',v_total,
    'distributionTarget',jsonb_build_object('1.00-1.99x',60,'2.00-4.99x',28,'5.00-9.99x',9,'10.00x+',3)
  );
end;
$$;

create or replace function public.klsbet_jetx_cashout(p_bet_id uuid,p_target numeric default null)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
  v_user uuid := auth.uid();
  v_bet public.klsbet_jetx_bets;
  v_round public.klsbet_jetx_rounds;
  v_now timestamptz := clock_timestamp();
  v_multiplier numeric;
  v_payout bigint;
  v_balance bigint;
  v_crash_time timestamptz;
begin
  if v_user is null then raise exception 'Connexion requise.'; end if;
  select * into v_bet from public.klsbet_jetx_bets
   where id=p_bet_id and user_id=v_user for update;
  if not found or v_bet.status<>'active' then raise exception 'Mise introuvable ou déjà réglée.'; end if;
  select * into v_round from public.klsbet_jetx_rounds where id=v_bet.round_id for update;
  v_crash_time := v_round.starts_at + make_interval(secs => ln(v_round.crash_at::double precision)/0.06);

  if v_round.status='crashed' or v_now>=v_crash_time then
    update public.klsbet_jetx_bets set status='lost',settled_at=v_now where id=v_bet.id and status='active';
    select cw.balance into v_balance from public.cash_wallets as cw where cw.user_id=v_user;
    return jsonb_build_object('lost',true,'payout',0,'balance',coalesce(v_balance,0),'betId',v_bet.id,'message','Trop tard : le tour est terminé.');
  end if;
  if v_now<v_round.starts_at then raise exception 'Le tour n’a pas commencé.'; end if;

  v_multiplier := least(v_round.crash_at,
    round(exp(extract(epoch from(v_now-v_round.starts_at))*0.06)::numeric,2));
  if p_target is not null and v_multiplier<p_target then
    raise exception 'Le seuil auto-cashout n’est pas encore atteint.';
  end if;
  if p_target is not null then v_multiplier:=least(v_multiplier,p_target); end if;
  v_payout := floor(v_bet.stake*v_multiplier);
  update public.klsbet_jetx_bets
     set status='cashed_out',payout=v_payout,cashout_multiplier=v_multiplier,settled_at=v_now
   where id=v_bet.id;
  update public.cash_wallets set balance=balance+v_payout,updated_at=now()
   where user_id=v_user returning balance into v_balance;
  return jsonb_build_object('payout',v_payout,'multiplier',v_multiplier,'balance',v_balance,'betId',v_bet.id);
end;
$$;

revoke all on function public.klsbet_jetx_ensure_round() from public,anon,authenticated;
revoke all on function public.klsbet_jetx_live() from public,anon;
revoke all on function public.klsbet_jetx_cashout(uuid,numeric) from public,anon;
grant execute on function public.klsbet_jetx_live() to authenticated;
grant execute on function public.klsbet_jetx_cashout(uuid,numeric) to authenticated;

commit;
