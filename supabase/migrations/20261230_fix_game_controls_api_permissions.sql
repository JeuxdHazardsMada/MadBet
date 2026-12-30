-- MadBet 3.2.47 — fix Render API access to game controls.
-- Run in the SAME Supabase project configured in the Render API.
-- Keep anon/authenticated access revoked; only the server role receives table read access.

DO $$
BEGIN
  IF to_regclass('public.madbet_game_controls') IS NULL THEN
    RAISE EXCEPTION 'Table public.madbet_game_controls is missing. Check the Supabase project and apply the game-controls migration first.';
  END IF;
END $$;

GRANT SELECT ON TABLE public.madbet_game_controls TO service_role;

-- Verify the expected server-side grant. Returns one row when correctly applied.
SELECT
  has_table_privilege('service_role', 'public.madbet_game_controls', 'SELECT')
    AS service_role_can_read_game_controls;
