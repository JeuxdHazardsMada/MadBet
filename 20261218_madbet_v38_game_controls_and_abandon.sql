
-- MadBet v2.5.0 — contrôles administrateur des jeux + abandon explicite à la navigation.
-- Migration additive : ne modifie ni Auth, ni soldes, ni dépôts/retraits.

BEGIN;

-- 1. Distribution des nouveaux tours Crash partagés
CREATE OR REPLACE FUNCTION public.madbet_v30_crash_point(p_seed text)
RETURNS numeric
LANGUAGE plpgsql
IMMUTABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v bytea;
  v_u numeric;
  v_point numeric;
BEGIN
  IF p_seed IS NULL OR p_seed = '' THEN
    RAISE EXCEPTION 'Seed invalide.';
  END IF;

  v := extensions.digest(convert_to(p_seed, 'UTF8'), 'sha256');

  v_u := (
    (get_byte(v,0)::numeric * 16777216) +
    (get_byte(v,1)::numeric * 65536) +
    (get_byte(v,2)::numeric * 256) +
    get_byte(v,3)::numeric
  ) / 4294967296;

  IF v_u < 0.01 THEN
    RETURN 1.00;
  END IF;

  v_point := floor((0.99 / (1-v_u)) * 100) / 100;

  RETURN greatest(1.00, least(20.00, v_point));
END;
$fn$;

-- 2. Table de contrôle des jeux
CREATE TABLE IF NOT EXISTS public.madbet_game_controls (
  game_key text PRIMARY KEY,
  game_label text NOT NULL,
  engine_ready boolean NOT NULL DEFAULT false,
  server_guarded boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  maintenance_message text NOT NULL DEFAULT
    'Jeu en cours de mise à jour. Merci de revenir bientôt.',
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_by uuid
);

ALTER TABLE public.madbet_game_controls
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.madbet_game_controls
FROM public, anon, authenticated;

-- 3. Jeux disponibles dans le panneau Admin
INSERT INTO public.madbet_game_controls
(game_key, game_label, engine_ready)
VALUES
('aviator', 'Aviator GM', true),
('jetx', 'JetX', true),
('skyme', 'SkyMe MG', true),
('oriz', 'OriZ MG', true),
('protex', 'ProteX', true),
('splix', 'SpliX MG', true),
('kenod', 'KenoD MG', true),
('minos', 'MinoS MG', true),
('foot-virtuel', 'Foot Virtuel', true),
('split-x', 'Split X', false),
('chicken-highway', 'Chicken Highway', false),
('infinity-crash', 'Infinity Crash', false),
('aviashow', 'AviaShow', false),
('nebula-crash', 'Nebula Crash', false),
('balloonx', 'BalloonX', false),
('air-boss', 'Air Boss', false),
('rocketon', 'Rocketon', false),
('dont-crash', 'Don''t Crash', false),
('helicopterx', 'HelicopterX', false),
('spaceman', 'Spaceman', false),
('cricketx', 'CricketX', false),
('limbo-rider', 'Limbo Rider', false)
ON CONFLICT (game_key) DO NOTHING;

-- 4. Vérification de l'activation d'un jeu
CREATE OR REPLACE FUNCTION public.madbet_game_is_enabled(p_game text)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
  SELECT jsonb_build_object(
    'game', c.game_key,
    'label', c.game_label,
    'active', coalesce(c.is_active, true),
    'message',
      CASE
        WHEN coalesce(c.is_active, true) THEN NULL
        ELSE c.maintenance_message
      END
  )
  FROM (
    SELECT lower(coalesce(p_game, '')) AS game_key
  ) q
  LEFT JOIN public.madbet_game_controls c
    ON c.game_key = q.game_key;
$fn$;

-- 5. Liste des jeux dans Admin
CREATE OR REPLACE FUNCTION public.madbet_admin_game_controls()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
BEGIN
  IF NOT public.klsbet_cash_is_admin() THEN
    RAISE EXCEPTION 'Accès administrateur requis.';
  END IF;

  RETURN coalesce(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'game_key', game_key,
          'game_label', game_label,
          'engine_ready', engine_ready,
          'server_guarded', server_guarded,
          'is_active', is_active,
          'maintenance_message', maintenance_message
        )
        ORDER BY game_label
      )
      FROM public.madbet_game_controls
    ),
    '[]'::jsonb
  );
END;
$fn$;

-- 6. Activation / désactivation par Admin
CREATE OR REPLACE FUNCTION public.madbet_admin_set_game_active(
  p_game text,
  p_active boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_row public.madbet_game_controls%ROWTYPE;
BEGIN
  IF NOT public.klsbet_cash_is_admin() THEN
    RAISE EXCEPTION 'Accès administrateur requis.';
  END IF;

  IF p_active IS NULL THEN
    RAISE EXCEPTION 'État du jeu invalide.';
  END IF;

  UPDATE public.madbet_game_controls
  SET
    is_active = p_active,
    updated_at = clock_timestamp(),
    updated_by = auth.uid()
  WHERE game_key = lower(p_game)
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Jeu inconnu.';
  END IF;

  INSERT INTO public.klsbet_admin_audit_logs
    (actor_user_id, action, details)
  VALUES
    (
      auth.uid(),
      'game_toggle',
      jsonb_build_object(
        'game', v_row.game_key,
        'active', v_row.is_active
      )
    );

  RETURN jsonb_build_object(
    'game_key', v_row.game_key,
    'is_active', v_row.is_active,
    'game_label', v_row.game_label
  );
END;
$fn$;

-- 7. Protection serveur contre les mises sur jeux désactivés
CREATE OR REPLACE FUNCTION public.madbet_enforce_game_active()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_game text;
  v_enabled boolean;
BEGIN
  v_game := CASE tg_table_name
    WHEN 'klsbet_game_bets' THEN new.game
    WHEN 'madbet_v30_shared_bets' THEN new.game
    WHEN 'madbet_minos_games' THEN 'minos'
    WHEN 'madbet_kenod_rounds' THEN 'kenod'
    ELSE NULL
  END;

  IF v_game IS NULL THEN
    RETURN new;
  END IF;

  SELECT is_active
  INTO v_enabled
  FROM public.madbet_game_controls
  WHERE game_key = v_game;

  IF coalesce(v_enabled, true) = false THEN
    RAISE EXCEPTION
      'Jeu en cours de mise à jour. Merci de revenir bientôt.';
  END IF;

  RETURN new;
END;
$fn$;

DROP TRIGGER IF EXISTS madbet_game_active_guard
ON public.klsbet_game_bets;

CREATE TRIGGER madbet_game_active_guard
BEFORE INSERT ON public.klsbet_game_bets
FOR EACH ROW
EXECUTE FUNCTION public.madbet_enforce_game_active();

DROP TRIGGER IF EXISTS madbet_v30_active_guard
ON public.madbet_v30_shared_bets;

CREATE TRIGGER madbet_v30_active_guard
BEFORE INSERT ON public.madbet_v30_shared_bets
FOR EACH ROW
EXECUTE FUNCTION public.madbet_enforce_game_active();

DROP TRIGGER IF EXISTS madbet_minos_active_guard
ON public.madbet_minos_games;

CREATE TRIGGER madbet_minos_active_guard
BEFORE INSERT ON public.madbet_minos_games
FOR EACH ROW
EXECUTE FUNCTION public.madbet_enforce_game_active();

DROP TRIGGER IF EXISTS madbet_kenod_active_guard
ON public.madbet_kenod_rounds;

CREATE TRIGGER madbet_kenod_active_guard
BEFORE INSERT ON public.madbet_kenod_rounds
FOR EACH ROW
EXECUTE FUNCTION public.madbet_enforce_game_active();

-- 8. Historique paginé des mises
CREATE OR REPLACE FUNCTION public.madbet_v30_my_history_page(
  p_game text,
  p_limit integer DEFAULT 10,
  p_offset integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $fn$
  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'bet_id', b.id,
        'round_no', r.round_no,
        'slot', b.slot,
        'stake', b.stake,
        'status', b.status,
        'multiplier',
          coalesce(b.cashout_multiplier, r.crash_multiplier),
        'payout', b.payout,
        'placed_at', b.placed_at,
        'seed_hash', r.seed_hash,
        'server_seed',
          CASE
            WHEN r.phase = 'finished' THEN r.seed
            ELSE NULL
          END,
        'seed_nonce', r.round_no
      )
      ORDER BY b.placed_at DESC
    ),
    '[]'::jsonb
  )
  FROM (
    SELECT *
    FROM public.madbet_v30_shared_bets
    WHERE user_id = auth.uid()
      AND game = p_game
    ORDER BY placed_at DESC
    LIMIT greatest(1, least(coalesce(p_limit, 10), 30))
    OFFSET greatest(0, coalesce(p_offset, 0))
  ) b
  JOIN public.madbet_v30_shared_rounds r
    ON r.id = b.round_id;
$fn$;

-- 9. Abandon des mises actives lors de la sortie
CREATE OR REPLACE FUNCTION public.madbet_abandon_active_bets()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_crash integer := 0;
  v_virtual integer := 0;
  v_minos integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentification requise.';
  END IF;

  UPDATE public.klsbet_game_bets
  SET
    status = 'lost',
    settled_at = clock_timestamp()
  WHERE user_id = v_uid
    AND status = 'active';

  GET DIAGNOSTICS v_crash = ROW_COUNT;

  UPDATE public.madbet_v30_shared_bets
  SET status = 'lost'
  WHERE user_id = v_uid
    AND status = 'pending';

  GET DIAGNOSTICS v_virtual = ROW_COUNT;

  UPDATE public.madbet_minos_games
  SET
    status = 'lost',
    payout = 0,
    settled_at = clock_timestamp()
  WHERE user_id = v_uid
    AND status = 'active';

  GET DIAGNOSTICS v_minos = ROW_COUNT;

  RETURN jsonb_build_object(
    'abandoned', v_crash + v_virtual + v_minos,
    'crash_bets', v_crash,
    'shared_bets', v_virtual,
    'minos_games', v_minos,
    'refunded', false
  );
END;
$fn$;

-- 10. Permissions
REVOKE ALL ON FUNCTION public.madbet_v30_crash_point(text)
FROM public, anon, authenticated;

REVOKE ALL ON FUNCTION public.madbet_game_is_enabled(text)
FROM public, anon;

REVOKE ALL ON FUNCTION public.madbet_admin_game_controls()
FROM public, anon;

REVOKE ALL ON FUNCTION public.madbet_admin_set_game_active(text, boolean)
FROM public, anon;

REVOKE ALL ON FUNCTION public.madbet_enforce_game_active()
FROM public, anon, authenticated;

REVOKE ALL ON FUNCTION public.madbet_abandon_active_bets()
FROM public, anon;

REVOKE ALL ON FUNCTION public.madbet_v30_my_history_page(text, integer, integer)
FROM public, anon;

GRANT EXECUTE ON FUNCTION public.madbet_game_is_enabled(text)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.madbet_admin_game_controls()
TO authenticated;

GRANT EXECUTE ON FUNCTION public.madbet_admin_set_game_active(text, boolean)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.madbet_abandon_active_bets()
TO authenticated;

GRANT EXECUTE ON FUNCTION public.madbet_v30_my_history_page(text, integer, integer)
TO authenticated;

COMMIT;
