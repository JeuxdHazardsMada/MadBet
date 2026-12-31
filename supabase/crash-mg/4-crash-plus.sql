begin;
create function public.mb_crash_cancel(p_bet uuid) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare u uuid:=auth.uid(); v_game text; v_start timestamptz; v_stake bigint; v_bal bigint;
begin
  select x.game,x.starts_at into v_game,v_start from public.mb_crash_bets b join public.mb_crash_rounds x on x.id=b.round_id
   where b.id=p_bet and b.user_id=u;
  if not found then raise exception 'Mise introuvable.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('mb-crash:'||v_game,0));
  if clock_timestamp()>=v_start then raise exception 'Trop tard : le tour a commencé.'; end if;
  delete from public.mb_crash_bets where id=p_bet and user_id=u and status='pending' returning stake into v_stake;
  if not found then raise exception 'Mise déjà traitée.'; end if;
  update public.cash_wallets set balance=balance+v_stake, updated_at=now() where user_id=u returning balance into v_bal;
  return jsonb_build_object('balance',v_bal);
end $f$;

create function public.mb_crash_lists(p_game text) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare u uuid:=auth.uid();
begin
  if u is null then raise exception 'Authentification requise.'; end if;
  return jsonb_build_object(
   'mine',(select coalesce(jsonb_agg(to_jsonb(x)),'[]') from (select r.round_no,b.stake,b.status,b.multiplier,b.payout
     from public.mb_crash_bets b join public.mb_crash_rounds r on r.id=b.round_id
     where b.user_id=u and r.game=p_game order by b.created_at desc limit 30) x),
   'top',(select coalesce(jsonb_agg(to_jsonb(y)),'[]') from (select 'Joueur '||left(md5(b.user_id::text),5) as player,b.stake,b.multiplier,b.payout
     from public.mb_crash_bets b join public.mb_crash_rounds r on r.id=b.round_id
     where r.game=p_game and b.status='won' and b.created_at>now()-interval '1 day' order by b.payout desc limit 20) y));
end $f$;
revoke all on function public.mb_crash_cancel(uuid), public.mb_crash_lists(text) from public, anon;
grant execute on function public.mb_crash_cancel(uuid), public.mb_crash_lists(text) to authenticated;
commit;
