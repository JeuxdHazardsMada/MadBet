-- Historique paginé des paris Aviator du seul utilisateur connecté.
create or replace function public.klsbet_aviator_my_bets(p_limit integer default 5, p_offset integer default 0)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_limit,5),5));
  v_offset integer := greatest(0, coalesce(p_offset,0));
  v_items jsonb;
  v_total bigint;
begin
  if v_uid is null then raise exception 'Connexion requise.'; end if;
  select count(*) into v_total
  from public.klsbet_aviator_bets b
  where b.user_id = v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', q.id,
    'game_title', 'AVIATOR GM',
    'round_no', q.round_no,
    'stake', q.stake,
    'payout', q.payout,
    'status', q.status,
    'cashout_multiplier', q.cashout_multiplier,
    'created_at', q.created_at,
    'settled_at', q.settled_at
  ) order by q.created_at desc), '[]'::jsonb)
  into v_items
  from (
    select b.id, r.round_no, b.stake, b.payout, b.status,
           b.cashout_multiplier, b.created_at, b.settled_at
    from public.klsbet_aviator_bets b
    left join public.klsbet_aviator_rounds r on r.id = b.round_id
    where b.user_id = v_uid
    order by b.created_at desc
    limit v_limit offset v_offset
  ) q;

  return jsonb_build_object('items',v_items,'total',v_total,'has_more',(v_offset + v_limit < v_total));
end;
$$;
revoke all on function public.klsbet_aviator_my_bets(integer,integer) from public, anon;
grant execute on function public.klsbet_aviator_my_bets(integer,integer) to authenticated;
