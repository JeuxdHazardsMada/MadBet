-- KLSBET 1.3.3 : accès Admin fiable côté application.
-- À exécuter dans Supabase SQL Editor en tant que propriétaire du projet.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_suspended boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

-- Crée un point d'accès sécurisé pour lire le rôle du compte actuellement connecté.
CREATE OR REPLACE FUNCTION public.klsbet_my_admin_access()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'email', COALESCE(p.email, u.email),
    'role', COALESCE(p.role, 'user'),
    'is_suspended', COALESCE(p.is_suspended, false)
  )
  FROM auth.users AS u
  LEFT JOIN public.profiles AS p ON p.user_id = u.id
  WHERE u.id = auth.uid();
$$;

REVOKE ALL ON FUNCTION public.klsbet_my_admin_access() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.klsbet_my_admin_access() TO authenticated;

-- Réactive le compte Admin déjà créé. N'invente aucun compte ni mot de passe.
UPDATE public.profiles AS p
SET role = 'admin', is_suspended = false, updated_at = now()
FROM auth.users AS u
WHERE u.id = p.user_id
  AND lower(u.email) = lower('klsbet.mg@gmail.com');

-- Contrôle final : doit afficher admin | false.
SELECT email, role, is_suspended
FROM public.profiles
WHERE lower(email) = lower('klsbet.mg@gmail.com');
