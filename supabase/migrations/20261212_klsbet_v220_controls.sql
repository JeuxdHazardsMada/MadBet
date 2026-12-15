-- KLSBET 2.2.0 — horaires de retrait, statistiques et historique des tours.
-- Les heures sont évaluées dans le fuseau de Madagascar (Indian/Antananarivo).

create or replace function public.klsbet_enforce_withdrawal_hours()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_local_time time;
begin
  if new.kind = 'withdrawal' then
    v_local_time := (clock_timestamp() at time zone 'Indian/Antananarivo')::time;
    if v_local_time < time '05:00' or v_local_time >= time '20:00' then
      raise exception 'Les retraits sont disponibles de 05:00 à 20:00 (heure de Madagascar). Les dépôts restent disponibles 24h/24.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists klsbet_withdrawal_hours_guard on public.cash_transactions;
create trigger klsbet_withdrawal_hours_guard
before insert on public.cash_transactions
for each row execute function public.klsbet_enforce_withdrawal_hours();

create or replace function public.klsbet_aviator_round_history(p_limit integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_result jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  if not exists(select 1 from public.profiles where user_id=auth.uid() and is_suspended=false) then
    raise exception 'Compte suspendu ou profil introuvable.';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'round_no', q.round_no,
    'multiplier', q.crash_at,
    'crashed_at', q.crashed_at
  ) order by q.round_no desc),'[]'::jsonb)
  into v_result
  from (
    select round_no, crash_at, crashed_at
    from public.klsbet_aviator_rounds
    where status='crashed' and crashed_at is not null
    order by round_no desc
    limit greatest(1,least(coalesce(p_limit,30),30))
  ) q;
  return v_result;
end;
$$;
revoke all on function public.klsbet_aviator_round_history(integer) from public, anon;
grant execute on function public.klsbet_aviator_round_history(integer) to authenticated;

create or replace function public.klsbet_aviator_round_stats(p_round_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_result jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  select jsonb_build_object(
    'participants', count(distinct user_id),
    'total_stake', coalesce(sum(stake),0),
    'cashouts', count(*) filter (where status='cashed_out')
  ) into v_result
  from public.klsbet_aviator_bets where round_id=p_round_id;
  return v_result;
end;
$$;
revoke all on function public.klsbet_aviator_round_stats(uuid) from public, anon;
grant execute on function public.klsbet_aviator_round_stats(uuid) to authenticated;
