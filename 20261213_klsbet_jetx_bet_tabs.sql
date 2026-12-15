-- KLSBET JetX: precise live / previous / top-five bet lists.
-- Does not modify wallets, bet records, round outcomes, or proof seeds.
create or replace function public.klsbet_jetx_bets(p_filter text default 'all')
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_user uuid := auth.uid();
  v_round_id uuid;
  v_rows jsonb;
  v_filter text := coalesce(p_filter, 'all');
begin
  if v_user is null then raise exception 'Connexion requise.'; end if;
  if v_filter not in ('all','previous','top') then v_filter := 'all'; end if;

  if v_filter = 'previous' then
    select jr.id into v_round_id
      from public.klsbet_jetx_rounds as jr
     where jr.status = 'crashed'
     order by jr.round_no desc limit 1;
  else
    select jr.id into v_round_id
      from public.klsbet_jetx_rounds as jr
     where jr.status in ('waiting','flying')
     order by jr.round_no desc limit 1;
  end if;

  if v_round_id is null then return '[]'::jsonb; end if;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'id', q.id,
      'player', coalesce(nullif(q.full_name,''), 'Joueur-' || substr(replace(q.user_id::text,'-',''),1,6)),
      'stake', q.stake,
      'status', q.status,
      'payout', q.payout,
      'multiplier', q.cashout_multiplier,
      'round', q.round_no,
      'createdAt', q.created_at
    ) order by
      case when v_filter = 'top' then q.stake end desc nulls last,
      q.created_at desc
  ), '[]'::jsonb)
    into v_rows
    from (
      select b.*, jr.round_no, pr.full_name
        from public.klsbet_jetx_bets as b
        join public.klsbet_jetx_rounds as jr on jr.id = b.round_id
        left join public.profiles as pr on pr.user_id = b.user_id
       where b.round_id = v_round_id
         and (
           (v_filter = 'all' and b.status = 'active')
           or (v_filter = 'previous' and b.status <> 'active')
           or (v_filter = 'top')
         )
       order by
         case when v_filter = 'top' then b.stake end desc nulls last,
         b.created_at desc
       limit case when v_filter = 'top' then 5 else 100 end
    ) as q;
  return v_rows;
end;
$$;

revoke all on function public.klsbet_jetx_bets(text) from public, anon;
grant execute on function public.klsbet_jetx_bets(text) to authenticated;
