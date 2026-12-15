-- MadBet 2.4.16 — synchronisation du rôle administrateur désigné.
-- À exécuter dans Supabase SQL Editor après vérification que le compte existe.
begin;

alter table public.profiles
  add column if not exists is_suspended boolean not null default false;

-- Un seul compte conserve le rôle administrateur.
update public.profiles p
set role = 'user'
where lower(coalesce(p.role, '')) = 'admin'
  and not exists (
    select 1
    from auth.users u
    where u.id = p.user_id
      and lower(coalesce(u.email, '')) = 'madbet.mg@gmail.com'
  );

-- Accorder le rôle uniquement au compte désigné, s'il est déjà inscrit.
insert into public.profiles (user_id, email, full_name, role, is_suspended)
select
  u.id,
  lower(u.email),
  coalesce(nullif(u.raw_user_meta_data->>'full_name', ''), split_part(u.email, '@', 1)),
  'admin',
  false
from auth.users u
where lower(coalesce(u.email, '')) = 'madbet.mg@gmail.com'
on conflict (user_id) do update
set email = excluded.email,
    role = 'admin';

commit;

-- Contrôle : cette requête doit retourner une seule ligne pour MadBet admin.
select u.email, p.role, p.is_suspended
from auth.users u
join public.profiles p on p.user_id = u.id
where lower(u.email) = 'madbet.mg@gmail.com';
