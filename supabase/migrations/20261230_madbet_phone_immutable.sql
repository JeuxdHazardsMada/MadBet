-- MadBet 3.2.3 — verrouillage définitif du numéro de retrait après premier enregistrement
begin;
alter table public.profiles add column if not exists phone text;

create or replace function public.madbet_update_my_phone(p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_phone text := nullif(regexp_replace(trim(coalesce(p_phone,'')), '\s+', '', 'g'), '');
  v_existing text;
begin
  if v_user_id is null then
    raise exception 'Authentification requise.';
  end if;
  if v_phone is null or v_phone !~ '^(0[0-9]{9}|\+261[0-9]{9})$' then
    raise exception 'Numéro malgache invalide. Exemple : 0341234567.';
  end if;

  -- Crée le profil sans écraser un numéro déjà enregistré.
  insert into public.profiles (user_id, email, full_name, role, phone)
  select u.id, u.email,
         coalesce(u.raw_user_meta_data->>'full_name', split_part(coalesce(u.email,''),'@',1)),
         'user', v_phone
    from auth.users u where u.id = v_user_id
  on conflict (user_id) do nothing;

  select nullif(trim(p.phone), '') into v_existing
    from public.profiles p
   where p.user_id = v_user_id
   for update;

  if v_existing is null then
    update public.profiles set phone = v_phone where user_id = v_user_id;
    return jsonb_build_object('success', true, 'phone', v_phone, 'locked', true);
  end if;

  if v_existing <> v_phone then
    raise exception 'Ce numéro est déjà verrouillé. Il ne peut pas être modifié depuis l’application.';
  end if;

  return jsonb_build_object('success', true, 'phone', v_existing, 'locked', true);
end;
$$;

revoke all on function public.madbet_update_my_phone(text) from public, anon;
grant execute on function public.madbet_update_my_phone(text) to authenticated;
commit;
