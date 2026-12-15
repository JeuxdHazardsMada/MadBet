-- =====================================================
-- KLSBET 1.3.1
-- PROFILS + ADMIN + PORTEFEUILLE
-- =====================================================

-- 1. TABLE PROFILES

CREATE TABLE IF NOT EXISTS public.profiles (
    user_id UUID PRIMARY KEY
        REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT,
    full_name TEXT,
    role TEXT NOT NULL DEFAULT 'user'
        CHECK (role IN ('user', 'admin')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS
"Users can read own profile"
ON public.profiles;

CREATE POLICY
"Users can read own profile"
ON public.profiles
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

REVOKE INSERT, UPDATE, DELETE
ON public.profiles
FROM anon, authenticated;

GRANT SELECT
ON public.profiles
TO authenticated;


-- 2. PORTEFEUILLE INITIAL À ZERO

ALTER TABLE public.demo_wallets
ALTER COLUMN balance SET DEFAULT 0;


-- 3. FONCTION AUTOMATIQUE NOUVEL UTILISATEUR

CREATE OR REPLACE FUNCTION public.klsbet_new_user_wallet()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN

    INSERT INTO public.demo_wallets(user_id, balance)
    VALUES (NEW.id, 0)
    ON CONFLICT (user_id) DO NOTHING;

    INSERT INTO public.profiles(
        user_id,
        email,
        full_name,
        role
    )
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(
            NEW.raw_user_meta_data->>'full_name',
            SPLIT_PART(NEW.email, '@', 1)
        ),
        'user'
    )
    ON CONFLICT (user_id)
    DO UPDATE SET
        email = EXCLUDED.email,
        full_name = EXCLUDED.full_name;

    RETURN NEW;

END;
$$;


-- 4. TRIGGER INSCRIPTION

DROP TRIGGER IF EXISTS
on_klsbet_user_created
ON auth.users;

CREATE TRIGGER on_klsbet_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE PROCEDURE public.klsbet_new_user_wallet();


-- 5. COMPLETER LES COMPTES EXISTANTS

INSERT INTO public.profiles(
    user_id,
    email,
    full_name,
    role
)
SELECT
    id,
    email,
    COALESCE(
        raw_user_meta_data->>'full_name',
        SPLIT_PART(email, '@', 1)
    ),
    'user'
FROM auth.users

ON CONFLICT (user_id)
DO UPDATE SET
    email = EXCLUDED.email,
    full_name = COALESCE(
        public.profiles.full_name,
        EXCLUDED.full_name
    );


-- 6. PORTEFEUILLE DES COMPTES EXISTANTS

INSERT INTO public.demo_wallets(user_id, balance)
SELECT id, 0
FROM auth.users

ON CONFLICT (user_id) DO NOTHING;


-- 7. FONCTION TABLEAU DE BORD ADMIN

CREATE OR REPLACE FUNCTION public.klsbet_admin_overview()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    result JSONB;
BEGIN

    IF NOT EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE user_id = auth.uid()
        AND role = 'admin'
    ) THEN
        RAISE EXCEPTION 'Accès administrateur refusé.'
        USING ERRCODE = '42501';
    END IF;

    SELECT jsonb_build_object(

        'userCount',
        (
            SELECT COUNT(*)
            FROM public.profiles
        ),

        'activeCount',
        (
            SELECT COUNT(*)
            FROM auth.users
            WHERE last_sign_in_at >
            NOW() - INTERVAL '30 days'
        ),

        'totalDemoBalance',
        (
            SELECT COALESCE(SUM(balance), 0)
            FROM public.demo_wallets
        ),

        'recentUsers',
        COALESCE(
            (
                SELECT jsonb_agg(
                    jsonb_build_object(
                        'email', p.email,
                        'full_name', p.full_name,
                        'role', p.role,
                        'balance', COALESCE(w.balance, 0)
                    )
                    ORDER BY p.created_at DESC
                )
                FROM (
                    SELECT *
                    FROM public.profiles
                    ORDER BY created_at DESC
                    LIMIT 30
                ) p
                LEFT JOIN public.demo_wallets w
                ON w.user_id = p.user_id
            ),
            '[]'::jsonb
        )

    ) INTO result;

    RETURN result;

END;
$$;


-- 8. SECURITE FONCTION ADMIN

REVOKE ALL
ON FUNCTION public.klsbet_admin_overview()
FROM PUBLIC;

GRANT EXECUTE
ON FUNCTION public.klsbet_admin_overview()
TO authenticated;


-- 9. ATTRIBUTION ROLE ADMIN

UPDATE public.profiles p
SET role = 'admin'
FROM auth.users u
WHERE u.id = p.user_id
AND LOWER(u.email) = LOWER('klsbet.mg@gmail.com');


-- 10. VERIFICATION COMPTE ADMIN

SELECT
    p.email,
    p.role,
    p.user_id
FROM public.profiles p
WHERE LOWER(p.email) = LOWER('klsbet.mg@gmail.com');

-- =====================================================
-- FIN KLSBET 1.3.1
-- =====================================================
