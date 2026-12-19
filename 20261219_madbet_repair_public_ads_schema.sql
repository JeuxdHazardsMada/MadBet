-- MadBet 2.6.1 : réparation additive du schéma des publicités vidéo.
-- Compatible avec les deux variantes de table déjà déployées (object_path/mime_type
-- ou storage_path/public_url). Ne supprime aucune publicité ni aucun fichier Storage.
begin;

create table if not exists public.madbet_public_ads (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Publicité MadBet',
  storage_path text,
  public_url text,
  active boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);

alter table public.madbet_public_ads
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists title text default 'Publicité MadBet',
  add column if not exists storage_path text,
  add column if not exists public_url text,
  add column if not exists active boolean default false,
  add column if not exists created_by uuid,
  add column if not exists created_at timestamptz default clock_timestamp();

-- Migration des anciens noms si la première migration a créé object_path/mime_type.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='madbet_public_ads' and column_name='object_path'
  ) then
    execute 'update public.madbet_public_ads set storage_path=coalesce(storage_path, object_path)';
    execute 'alter table public.madbet_public_ads alter column object_path drop not null';
  end if;
  if exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='madbet_public_ads' and column_name='mime_type'
  ) then
    execute 'alter table public.madbet_public_ads alter column mime_type drop not null';
  end if;
end $$;

update public.madbet_public_ads
set id=coalesce(id,gen_random_uuid()),
    title=coalesce(title,'Publicité MadBet'),
    active=coalesce(active,false),
    created_at=coalesce(created_at,clock_timestamp());

-- Garantir un identifiant stable même si la table historique était incomplète.
alter table public.madbet_public_ads alter column id set not null;
create unique index if not exists madbet_public_ads_id_uidx on public.madbet_public_ads(id);

-- Rendre les colonnes utilisées par l'interface disponibles pour les nouvelles lignes.
alter table public.madbet_public_ads
  alter column title set default 'Publicité MadBet',
  alter column active set default false,
  alter column created_at set default clock_timestamp();

create unique index if not exists madbet_public_ads_storage_path_uidx
  on public.madbet_public_ads(storage_path)
  where storage_path is not null and storage_path <> '';

create index if not exists madbet_public_ads_active_created_idx
  on public.madbet_public_ads(active,created_at desc);

-- Une seule publicité active à la fois.
drop index if exists public.madbet_public_ads_one_active;
create unique index madbet_public_ads_one_active
  on public.madbet_public_ads(active) where active=true;

alter table public.madbet_public_ads enable row level security;

-- La politique admin existante est conservée si elle existe. Les lectures publiques
-- ne révèlent que la publicité active.
drop policy if exists madbet_public_ads_anon_read_active on public.madbet_public_ads;
create policy madbet_public_ads_anon_read_active on public.madbet_public_ads
for select to anon using (active=true);

drop policy if exists madbet_public_ads_authenticated_read on public.madbet_public_ads;
create policy madbet_public_ads_authenticated_read on public.madbet_public_ads
for select to authenticated
using (active=true or public.madbet_is_admin());

grant select on public.madbet_public_ads to anon,authenticated;
grant insert,update,delete on public.madbet_public_ads to authenticated;

commit;
