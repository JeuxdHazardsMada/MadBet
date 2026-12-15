-- KLSBET 1.3.2 — Console d'administration sécurisée
-- À exécuter dans Supabase SQL Editor avec le compte propriétaire du projet.
-- Cette migration ne crée aucun dépôt, retrait ni pari en argent réel.

-- Assurer la présence des tables de base avant de créer la console.
CREATE TABLE IF NOT EXISTS public.demo_wallets (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  balance integer NOT NULL DEFAULT 0 CHECK (balance >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.demo_wallets ALTER COLUMN balance SET DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  full_name text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can read own profile" ON public.profiles;
CREATE POLICY "Users can read own profile" ON public.profiles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;

-- Chaque nouvelle inscription reçoit un profil et un portefeuille initial à zéro.
CREATE OR REPLACE FUNCTION public.klsbet_new_user_wallet()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.demo_wallets(user_id, balance)
  VALUES (NEW.id, 0) ON CONFLICT (user_id) DO NOTHING;
  INSERT INTO public.profiles(user_id, email, full_name, role)
  VALUES (NEW.id, NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)), 'user')
  ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email,
    full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name);
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS on_klsbet_user_created ON auth.users;
CREATE TRIGGER on_klsbet_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.klsbet_new_user_wallet();

-- Compléter les comptes existants sans toucher aux soldes déjà présents.
INSERT INTO public.profiles(user_id, email, full_name, role)
SELECT id, email, COALESCE(raw_user_meta_data->>'full_name', split_part(email, '@', 1)), 'user'
FROM auth.users
ON CONFLICT (user_id) DO UPDATE SET email = EXCLUDED.email,
  full_name = COALESCE(public.profiles.full_name, EXCLUDED.full_name);
INSERT INTO public.demo_wallets(user_id, balance)
SELECT id, 0 FROM auth.users ON CONFLICT (user_id) DO NOTHING;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS public.klsbet_admin_audit_logs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  target_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.klsbet_admin_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.klsbet_admin_audit_logs FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.klsbet_admin_overview()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE result jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = auth.uid() AND role = 'admin' AND is_suspended = false
  ) THEN
    RAISE EXCEPTION 'Accès administrateur refusé.' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'userCount', (SELECT count(*) FROM public.profiles),
    'activeCount', (SELECT count(*) FROM auth.users WHERE last_sign_in_at > now() - interval '30 days'),
    'adminCount', (SELECT count(*) FROM public.profiles WHERE role = 'admin'),
    'suspendedCount', (SELECT count(*) FROM public.profiles WHERE is_suspended = true),
    'totalDemoBalance', (SELECT coalesce(sum(balance), 0) FROM public.demo_wallets)
  ) INTO result;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.klsbet_admin_users(p_search text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE result jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = auth.uid() AND role = 'admin' AND is_suspended = false
  ) THEN
    RAISE EXCEPTION 'Accès administrateur refusé.' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'totalCount', count(*),
    'users', coalesce(jsonb_agg(to_jsonb(user_rows) ORDER BY user_rows.created_at DESC), '[]'::jsonb)
  ) INTO result
  FROM (
    SELECT p.user_id, p.email, p.full_name, p.role, p.is_suspended, p.created_at,
           coalesce(w.balance, 0) AS balance
    FROM public.profiles p
    LEFT JOIN public.demo_wallets w ON w.user_id = p.user_id
    WHERE p_search IS NULL
       OR p.email ILIKE '%' || p_search || '%'
       OR p.full_name ILIKE '%' || p_search || '%'
    ORDER BY p.created_at DESC
    LIMIT 100
  ) AS user_rows;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.klsbet_admin_update_user(
  p_user_id uuid,
  p_role text,
  p_suspended boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE target_email text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = auth.uid() AND role = 'admin' AND is_suspended = false
  ) THEN
    RAISE EXCEPTION 'Accès administrateur refusé.' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL OR p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Vous ne pouvez pas modifier votre propre compte depuis cette console.' USING ERRCODE = '22023';
  END IF;
  IF p_role NOT IN ('user', 'admin') THEN
    RAISE EXCEPTION 'Rôle non autorisé.' USING ERRCODE = '22023';
  END IF;

  SELECT email INTO target_email FROM public.profiles WHERE user_id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Compte introuvable.' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.profiles
  SET role = p_role, is_suspended = coalesce(p_suspended, false), updated_at = now()
  WHERE user_id = p_user_id;

  INSERT INTO public.klsbet_admin_audit_logs(actor_user_id, target_user_id, action, details)
  VALUES (
    auth.uid(), p_user_id,
    CASE WHEN p_suspended THEN 'COMPTE_SUSPENDU' ELSE 'COMPTE_MIS_A_JOUR' END,
    jsonb_build_object('target_email', target_email, 'role', p_role, 'is_suspended', p_suspended)
  );

  RETURN jsonb_build_object('success', true, 'email', target_email, 'role', p_role, 'is_suspended', p_suspended);
END;
$$;

CREATE OR REPLACE FUNCTION public.klsbet_admin_audit_log()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE result jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE user_id = auth.uid() AND role = 'admin' AND is_suspended = false
  ) THEN
    RAISE EXCEPTION 'Accès administrateur refusé.' USING ERRCODE = '42501';
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'action', l.action,
    'action_label', CASE l.action
      WHEN 'COMPTE_SUSPENDU' THEN 'Suspension d’un compte'
      WHEN 'COMPTE_MIS_A_JOUR' THEN 'Mise à jour d’un compte'
      ELSE l.action END,
    'actor_email', actor.email,
    'created_at', l.created_at,
    'details', l.details
  ) ORDER BY l.created_at DESC), '[]'::jsonb)
  INTO result
  FROM (
    SELECT * FROM public.klsbet_admin_audit_logs ORDER BY created_at DESC LIMIT 50
  ) l
  LEFT JOIN auth.users actor ON actor.id = l.actor_user_id;
  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.klsbet_admin_overview() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.klsbet_admin_users(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.klsbet_admin_update_user(uuid, text, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.klsbet_admin_audit_log() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.klsbet_admin_overview() TO authenticated;
GRANT EXECUTE ON FUNCTION public.klsbet_admin_users(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.klsbet_admin_update_user(uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.klsbet_admin_audit_log() TO authenticated;

-- La console admin doit être activée explicitement pour l'adresse choisie.
-- Exécuter cette instruction seulement après création et confirmation du compte.
UPDATE public.profiles p
SET role = 'admin', is_suspended = false, updated_at = now()
FROM auth.users u
WHERE u.id = p.user_id
  AND lower(u.email) = lower('klsbet.mg@gmail.com');

-- Vérification : le résultat doit afficher klsbet.mg@gmail.com | admin.
SELECT email, role, is_suspended
FROM public.profiles
WHERE lower(email) = lower('klsbet.mg@gmail.com');
