-- MadBet v2.4.23: restore the shared JetAv scheduler RPC and backend-only execution.
-- Does not modify wallet balances, Auth, deposits, withdrawals, or historical rounds.
begin;

create or replace function public.klsbet_jetx_live()
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select public.klsbet_game_live('jetx');
$$;

grant usage on schema public to service_role;
grant execute on function public.klsbet_jetx_live() to service_role;
grant execute on function public.klsbet_jetx_live() to authenticated;

commit;
