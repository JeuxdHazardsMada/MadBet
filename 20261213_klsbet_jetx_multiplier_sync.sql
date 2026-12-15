-- KLSBET JetX: synchronize the displayed multiplier and server settlement.
-- Growth curve: multiplier = exp(elapsed_seconds * 0.06).
-- This matches the existing crash-time formula ln(crash_at) / 0.06.
-- Wallet balances, stakes, outcomes, and proof seeds are not rewritten.

create or replace function public.klsbet_jetx_live()
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  r public.klsbet_jetx_rounds;
  t timestamptz := clock_timestamp();
  hist jsonb;
  mult numeric;
  crash_time timestamptz;
  nplayers int;
  total bigint;
begin
  r := public.klsbet_jetx_ensure_round();
  t := clock_timestamp();
  crash_time := r.starts_at + make_interval(secs => ln(r.crash_at::double precision) / 0.06);

  if t < r.starts_at then
    mult := 1.00;
  elsif r.status = 'crashed' or t >= crash_time then
    mult := r.crash_at;
  else
    mult := least(
      r.crash_at,
      round(exp(extract(epoch from (t - r.starts_at)) * 0.06)::numeric, 2)
    );
  end if;

  select count(distinct user_id), coalesce(sum(stake), 0)
    into nplayers, total
    from public.klsbet_jetx_bets
   where round_id = r.id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'no', q.round_no,
        'startAt', q.starts_at,
        'crashAt', q.crash_at,
        'serverSeedHash', q.seed_hash,
        'serverSeed', q.seed
      ) order by q.round_no desc
    ), '[]'::jsonb
  )
    into hist
    from (
      select * from public.klsbet_jetx_rounds
       where status = 'crashed'
       order by round_no desc
       limit 30
    ) q;

  return jsonb_build_object(
    'serverTime', t,
    'current', jsonb_build_object(
      'id', r.id,
      'no', r.round_no,
      'startAt', r.starts_at,
      'status', r.status,
      'multiplier', mult,
      'crashAt', case when r.status = 'crashed' then r.crash_at else null end,
      'serverSeedHash', r.seed_hash,
      'serverSeed', case when r.status = 'crashed' then r.seed else null end,
      'elapsedMs', greatest(0, (extract(epoch from (t - r.starts_at)) * 1000)::bigint)
    ),
    'history', hist,
    'players', nplayers,
    'totalStake', total,
    'distributionTarget', jsonb_build_object(
      '1.00-1.99x', 60,
      '2.00-4.99x', 28,
      '5.00-9.99x', 9,
      '10.00x+', 3
    )
  );
end;
$$;

create or replace function public.klsbet_jetx_cashout(p_bet_id uuid, p_target numeric default null)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  u uuid := auth.uid();
  b public.klsbet_jetx_bets;
  r public.klsbet_jetx_rounds;
  t timestamptz := clock_timestamp();
  m numeric;
  pay bigint;
  bal bigint;
begin
  if u is null then raise exception 'Connexion requise.'; end if;

  select * into b
    from public.klsbet_jetx_bets
   where id = p_bet_id and user_id = u
   for update;

  if not found or b.status <> 'active' then
    raise exception 'Mise introuvable ou déjà réglée.';
  end if;

  select * into r
    from public.klsbet_jetx_rounds
   where id = b.round_id
   for update;

  if r.status = 'crashed'
     or t >= r.starts_at + make_interval(secs => ln(r.crash_at::double precision) / 0.06) then
    update public.klsbet_jetx_bets
       set status = 'lost', settled_at = t
     where id = b.id;
    select balance into bal from public.cash_wallets where user_id = u;
    return jsonb_build_object(
      'lost', true,
      'payout', 0,
      'balance', coalesce(bal, 0),
      'betId', b.id,
      'message', 'Trop tard : le tour est terminé.'
    );
  end if;

  if t < r.starts_at then raise exception 'Le tour n’a pas commencé.'; end if;

  -- Keep the payout curve exactly equal to the displayed live curve.
  m := least(
    r.crash_at,
    round(exp(extract(epoch from (t - r.starts_at)) * 0.06)::numeric, 2)
  );

  if p_target is not null and m < p_target then
    raise exception 'Le seuil auto-cashout n’est pas encore atteint.';
  end if;
  if p_target is not null then m := least(m, p_target); end if;

  pay := floor(b.stake * m);
  update public.klsbet_jetx_bets
     set status = 'cashed_out', payout = pay, cashout_multiplier = m, settled_at = t
   where id = b.id;
  update public.cash_wallets
     set balance = balance + pay, updated_at = now()
   where user_id = u
   returning balance into bal;

  return jsonb_build_object(
    'payout', pay,
    'multiplier', m,
    'balance', bal,
    'betId', b.id
  );
end;
$$;

revoke all on function public.klsbet_jetx_live() from public, anon;
revoke all on function public.klsbet_jetx_cashout(uuid, numeric) from public, anon;
grant execute on function public.klsbet_jetx_live() to authenticated;
grant execute on function public.klsbet_jetx_cashout(uuid, numeric) to authenticated;
