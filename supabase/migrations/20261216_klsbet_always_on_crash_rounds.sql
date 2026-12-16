-- KLSBET AviaD + JetAv always-on round driver.
-- Additive only: no wallet, authentication, deposit or withdrawal changes.
-- The service-role key remains backend-only.
begin;

grant execute on function public.klsbet_aviator_state(), public.klsbet_jetx_live() to service_role;

commit;
