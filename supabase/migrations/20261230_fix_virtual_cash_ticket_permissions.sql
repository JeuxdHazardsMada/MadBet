-- MadBet 3.2.46 — repair API access to virtual cash-bet history.
-- Run in the Supabase SQL Editor for the same project used by the Render API.

DO $$
BEGIN
  IF to_regclass('public.klsbet_virtual_cash_tickets') IS NULL THEN
    RAISE EXCEPTION 'Table public.klsbet_virtual_cash_tickets is missing. Check that this is the correct Supabase project.';
  END IF;
END $$;

-- The Express API must use SUPABASE_SERVICE_ROLE_KEY server-side.
-- Never put this key in app.js, index.html, or other browser assets.
GRANT SELECT, UPDATE ON TABLE public.klsbet_virtual_cash_tickets TO service_role;

-- Allow the server-side client to call the settlement RPC, without assuming
-- a particular argument signature (the installed DB version defines it).
DO $$
DECLARE
  fn record;
BEGIN
  FOR fn IN
    SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.proname = 'klsbet_virtual_v6_settle_ticket_service'
  LOOP
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%I(%s) TO service_role', fn.proname, fn.args);
  END LOOP;
END $$;
