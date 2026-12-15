-- MadBet: active Realtime for account tables already referenced by the app.
-- Safe to run more than once. It does not create/alter wallet schemas or balances.
do $$
declare
  t text;
  target_tables text[] := array['profiles','cash_wallets','demo_wallets','cash_transactions'];
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise notice 'Publication supabase_realtime is absent; Realtime publication was not changed.';
    return;
  end if;

  foreach t in array target_tables loop
    if to_regclass(format('public.%I', t)) is not null
       and not exists (
         select 1
         from pg_publication_tables
         where pubname = 'supabase_realtime'
           and schemaname = 'public'
           and tablename = t
       ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- Realtime events are still subject to the existing table grants and RLS policies.
-- Do not disable RLS and do not expose service-role credentials in the browser.
