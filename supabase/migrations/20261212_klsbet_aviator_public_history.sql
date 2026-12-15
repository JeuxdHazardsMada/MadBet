-- Public, privacy-preserving Aviator activity. Only masked IDs and settled amounts are exposed.
create or replace function public.klsbet_aviator_public_history(p_round_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_previous uuid; v_current jsonb; v_prev jsonb; v_top jsonb; v_history jsonb; v_count integer;
begin
 if auth.uid() is null then raise exception 'Connexion requise.'; end if;
 select id into v_previous from public.klsbet_aviator_rounds
  where round_no < (select round_no from public.klsbet_aviator_rounds where id=p_round_id)
  order by round_no desc limit 1;
 select coalesce(jsonb_agg(x.rowdata order by x.created_at desc),'[]'::jsonb), count(distinct x.user_id)
 into v_current,v_count
 from (
   select b.user_id,b.created_at,jsonb_build_object(
    'id',left(replace(b.user_id::text,'-',''),2)||'********'||right(replace(b.user_id::text,'-',''),2),
    'stake',b.stake,'payout',b.payout,'multiplier',b.cashout_multiplier,'status',b.status
   ) rowdata
   from public.klsbet_aviator_bets b where b.round_id=p_round_id
 ) x;
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',left(replace(b.user_id::text,'-',''),2)||'********'||right(replace(b.user_id::text,'-',''),2),
   'stake',b.stake,'payout',b.payout,'multiplier',b.cashout_multiplier,'status',b.status
 ) order by b.settled_at desc),'[]'::jsonb)
 into v_prev from public.klsbet_aviator_bets b where b.round_id=v_previous and b.status='cashed_out';
 select to_jsonb(t) into v_top from (
  select left(replace(b.user_id::text,'-',''),2)||'********'||right(replace(b.user_id::text,'-',''),2) as id,
   b.stake,b.payout,b.cashout_multiplier as multiplier
  from public.klsbet_aviator_bets b where b.round_id=p_round_id and b.status='cashed_out'
  order by b.payout desc,b.settled_at desc limit 1
 ) t;
 select coalesce(jsonb_agg(q.item order by q.settled_at desc),'[]'::jsonb) into v_history from (
  select jsonb_build_object('round_no',r.round_no,'id',left(replace(b.user_id::text,'-',''),2)||'********'||right(replace(b.user_id::text,'-',''),2),
   'stake',b.stake,'payout',b.payout,'multiplier',b.cashout_multiplier) item,b.settled_at
  from public.klsbet_aviator_bets b join public.klsbet_aviator_rounds r on r.id=b.round_id
  where b.status='cashed_out' order by b.settled_at desc limit 30
 ) q;
 return jsonb_build_object('current',v_current,'previous',v_prev,'top',v_top,'history',v_history,'participants',v_count);
end; $$;
revoke all on function public.klsbet_aviator_public_history(uuid) from public,anon;
grant execute on function public.klsbet_aviator_public_history(uuid) to authenticated;
