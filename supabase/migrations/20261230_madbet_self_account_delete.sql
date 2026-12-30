-- MadBet 3.2.5 — secure, idempotent self-service account deletion
-- Run once in Supabase SQL Editor before deploying the matching frontend patch.
create or replace function public.madbet_delete_my_account()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_email text;
  v_role text;
begin
  if v_user_id is null then
    raise exception 'Vous devez être connecté pour supprimer votre compte.' using errcode='42501';
  end if;
  select lower(trim(u.email)), lower(coalesce(p.role,'user'))
    into v_email, v_role
  from auth.users u
  left join public.profiles p on p.user_id=u.id
  where u.id=v_user_id
  for update of u;
  if v_email is null then
    raise exception 'Compte introuvable ou déjà supprimé.' using errcode='P0002';
  end if;
  if v_role='admin' or v_email='madbet.mg@gmail.com' then
    raise exception 'Le compte administrateur ne peut pas être supprimé depuis cette fonction.' using errcode='42501';
  end if;
  -- cash_transactions has a restrictive FK in the existing schema; remove it first.
  delete from public.cash_transactions where user_id=v_user_id;
  -- Auth deletion cascades to profiles and dependent user-owned rows as configured by schema FKs.
  delete from auth.users where id=v_user_id;
  if not found then
    raise exception 'La suppression du compte a échoué.';
  end if;
  return jsonb_build_object('success',true,'message','Compte supprimé définitivement.');
end;
$function$;
revoke all on function public.madbet_delete_my_account() from public, anon;
grant execute on function public.madbet_delete_my_account() to authenticated;
