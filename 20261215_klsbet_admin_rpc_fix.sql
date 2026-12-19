
-- KLSBET / MadBet
-- RPC Admin Console - Migration corrigée
-- Sans CASCADE
-- Ne modifie pas les soldes ni les tables de jeux.

begin;

-- 1. Supprimer les anciennes signatures incompatibles.
drop function if exists public.klsbet_my_admin_access();
drop function if exists public.klsbet_admin_users(text);
drop function if exists public.klsbet_admin_audit_log();
drop function if exists public.klsbet_admin_update_user(uuid, text, boolean);

-- 2. Contrôle serveur du rôle administrateur.
-- On conserve cette fonction si elle existe déjà.
create or replace function public.klsbet_cash_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.user_id = (select auth.uid())
      and lower(coalesce(p.role, '')) = 'admin'
      and coalesce(p.is_suspended, false) = false
  );
$$;

revoke all on function public.klsbet_cash_is_admin()
from public, anon;

grant execute on function public.klsbet_cash_is_admin()
to authenticated;

-- 3. Vérification de l'accès administrateur.
create function public.klsbet_my_admin_access()
returns table (
  role text,
  is_suspended boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.role::text,
         coalesce(p.is_suspended, false)
  from public.profiles p
  where p.user_id = (select auth.uid())
  limit 1;
$$;

revoke all on function public.klsbet_my_admin_access()
from public, anon;

grant execute on function public.klsbet_my_admin_access()
to authenticated;

-- 4. Recherche des utilisateurs.
create function public.klsbet_admin_users(
  p_search text default null
)
returns table (
  user_id uuid,
  email text,
  full_name text,
  role text,
  is_suspended boolean,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_search text :=
    nullif(trim(coalesce(p_search, '')), '');
begin

  if not public.klsbet_cash_is_admin() then
    raise exception 'Accès réservé aux administrateurs.';
  end if;

  return query
  select
    p.user_id,
    coalesce(u.email, p.email)::text,
    p.full_name::text,
    p.role::text,
    coalesce(p.is_suspended, false),
    p.created_at
  from public.profiles p
  left join auth.users u
    on u.id = p.user_id
  where
    v_search is null
    or coalesce(u.email, p.email, '')
       ilike '%' || v_search || '%'
    or coalesce(p.full_name, '')
       ilike '%' || v_search || '%'
    or p.user_id::text
       ilike '%' || v_search || '%'
  order by p.created_at desc
  limit 500;

end;
$$;

revoke all on function public.klsbet_admin_users(text)
from public, anon;

grant execute on function public.klsbet_admin_users(text)
to authenticated;

-- 5. Historique des actions administrateur.
create function public.klsbet_admin_audit_log()
returns table (
  id bigint,
  action text,
  action_label text,
  details jsonb,
  actor_email text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin

  if not public.klsbet_cash_is_admin() then
    raise exception 'Accès réservé aux administrateurs.';
  end if;

  return query
  select
    l.id,
    l.action::text,
    l.action::text,
    l.details,
    coalesce(u.email, 'Administrateur')::text,
    l.created_at
  from public.klsbet_admin_audit_logs l
  left join auth.users u
    on u.id = l.actor_user_id
  order by l.created_at desc
  limit 100;

end;
$$;

revoke all on function public.klsbet_admin_audit_log()
from public, anon;

grant execute on function public.klsbet_admin_audit_log()
to authenticated;

-- 6. Modification du rôle et suspension utilisateur.
create function public.klsbet_admin_update_user(
  p_user_id uuid,
  p_role text,
  p_suspended boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.profiles%rowtype;
  v_actor uuid := auth.uid();
  v_target_email text;
begin

  if not public.klsbet_cash_is_admin() then
    raise exception 'Accès réservé aux administrateurs.';
  end if;

  if p_user_id is null
     or p_role is null
     or p_role not in ('user', 'admin')
     or p_suspended is null then
    raise exception 'Paramètres invalides.';
  end if;

  if p_user_id = v_actor and p_suspended then
    raise exception 'Vous ne pouvez pas suspendre votre propre compte.';
  end if;

  select *
  into v_old
  from public.profiles
  where user_id = p_user_id
  for update;

  if not found then
    raise exception 'Compte introuvable.';
  end if;

  -- Empêcher la désactivation du dernier administrateur actif.
  if lower(coalesce(v_old.role, '')) = 'admin'
     and (p_role <> 'admin' or p_suspended) then

    if (
      select count(*)
      from public.profiles
      where lower(coalesce(role, '')) = 'admin'
        and coalesce(is_suspended, false) = false
    ) <= 1 then
      raise exception
        'Impossible de désactiver le dernier administrateur actif.';
    end if;

  end if;

  update public.profiles
  set
    role = p_role,
    is_suspended = p_suspended
  where user_id = p_user_id;

  select coalesce(u.email, p.email)
  into v_target_email
  from public.profiles p
  left join auth.users u
    on u.id = p.user_id
  where p.user_id = p_user_id;

  insert into public.klsbet_admin_audit_logs (
    actor_user_id,
    action,
    details
  )
  values (
    v_actor,
    'user_updated',
    jsonb_build_object(
      'target_user_id', p_user_id,
      'target_email', v_target_email,
      'old_role', v_old.role,
      'new_role', p_role,
      'old_is_suspended', coalesce(v_old.is_suspended, false),
      'new_is_suspended', p_suspended
    )
  );

  return jsonb_build_object(
    'success', true,
    'user_id', p_user_id
  );

end;
$$;

revoke all on function public.klsbet_admin_update_user(
  uuid, text, boolean
) from public, anon;

grant execute on function public.klsbet_admin_update_user(
  uuid, text, boolean
) to authenticated;

-- 7. Actualiser le cache PostgREST.
notify pgrst, 'reload schema';

commit;
