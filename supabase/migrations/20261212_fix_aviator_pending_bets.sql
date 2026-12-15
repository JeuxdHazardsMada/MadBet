-- Correctif ciblé : rattacher les mises en attente dès qu'un nouveau tour
-- est disponible, même si ce tour a été créé par une autre session.
-- Aucun solde n'est débité ici : les mises en attente ont déjà été réservées.

create or replace function public.klsbet_aviator_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_round public.klsbet_aviator_rounds;
  v_now timestamptz := clock_timestamp();
  v_bets jsonb;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise.';
  end if;

  if not exists (
    select 1 from public.profiles
    where user_id = auth.uid() and is_suspended = false
  ) then
    raise exception 'Compte suspendu ou profil introuvable.';
  end if;

  perform pg_advisory_xact_lock(hashtext('klsbet-aviator-global-round'));

  select * into v_round
  from public.klsbet_aviator_rounds
  order by round_no desc
  limit 1
  for update;

  if not found
     or (v_round.status = 'crashed'
         and v_round.crashed_at is not null
         and v_now > v_round.crashed_at + interval '3 seconds') then
    insert into public.klsbet_aviator_rounds(starts_at, crash_at, status)
    values (
      v_now + interval '5 seconds',
      greatest(1.01, least(1000, floor((0.99 / (1 - random())) * 100) / 100)),
      'waiting'
    )
    returning * into v_round;
  end if;

  -- Réconciliation à chaque appel : les mises de slot one ET two sont
  -- transférées au tour waiting courant, même si une autre session l'a créé.
  if v_round.status = 'waiting' and v_now < v_round.starts_at then
    with moved as (
      insert into public.klsbet_aviator_bets(round_id, user_id, slot, stake)
      select v_round.id, p.user_id, p.slot, p.stake
      from public.klsbet_aviator_pending_bets p
      on conflict (round_id, user_id, slot) do nothing
      returning user_id, slot
    )
    delete from public.klsbet_aviator_pending_bets p
    using moved m
    where p.user_id = m.user_id and p.slot = m.slot;
  end if;

  if v_round.status <> 'crashed'
     and v_now >= v_round.starts_at
       + make_interval(secs => ln(v_round.crash_at::double precision) / 0.115) then
    update public.klsbet_aviator_rounds
    set status = 'crashed', crashed_at = v_now
    where id = v_round.id
    returning * into v_round;

    update public.klsbet_aviator_bets
    set status = 'lost', settled_at = v_now
    where round_id = v_round.id and status = 'active';
  end if;

  if v_round.status = 'waiting' and v_now >= v_round.starts_at then
    update public.klsbet_aviator_rounds
    set status = 'flying'
    where id = v_round.id
    returning * into v_round;
  end if;

  select coalesce(jsonb_agg(x.bet_json), '[]'::jsonb)
  into v_bets
  from (
    select jsonb_build_object(
      'slot', b.slot,
      'id', b.id,
      'stake', b.stake,
      'status', b.status,
      'payout', b.payout,
      'cashout_multiplier', b.cashout_multiplier
    ) as bet_json
    from public.klsbet_aviator_bets b
    where b.round_id = v_round.id and b.user_id = auth.uid()

    union all

    select jsonb_build_object(
      'slot', p.slot,
      'id', p.id,
      'stake', p.stake,
      'status', 'pending',
      'payout', 0,
      'cashout_multiplier', null,
      'queued', true
    ) as bet_json
    from public.klsbet_aviator_pending_bets p
    where p.user_id = auth.uid()
  ) x;

  return jsonb_build_object(
    'round_id', v_round.id,
    'round_no', v_round.round_no,
    'starts_at', v_round.starts_at,
    'status', v_round.status,
    'crash_at', case when v_round.status = 'crashed' then v_round.crash_at else null end,
    'crashed_at', v_round.crashed_at,
    'bets', v_bets
  );
end;
$$;

revoke all on function public.klsbet_aviator_state() from public, anon;
grant execute on function public.klsbet_aviator_state() to authenticated;
