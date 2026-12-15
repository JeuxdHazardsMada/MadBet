-- Historique public des coefficients réellement enregistrés par le moteur Aviator.
create or replace function public.klsbet_aviator_round_history()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_rows jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'round_no', q.round_no,
    'multiplier', q.crash_at,
    'status', q.status,
    'crashed_at', q.crashed_at
  ) order by q.round_no desc), '[]'::jsonb)
  into v_rows
  from (
    select round_no, crash_at, status, crashed_at
    from public.klsbet_aviator_rounds
    where status = 'crashed'
    order by round_no desc
    limit 30
  ) q;
  return v_rows;
end;
$$;
revoke all on function public.klsbet_aviator_round_history() from public, anon;
grant execute on function public.klsbet_aviator_round_history() to authenticated;
