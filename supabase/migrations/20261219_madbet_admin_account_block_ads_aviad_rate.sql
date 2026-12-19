-- MadBet 2026-12-19: contrôle Admin, suppression définitive avec blocage e-mail,
-- publicités vidéo administrables et synchronisation AviaD à 0,07.
-- Migration additive. Exécuter une seule fois dans Supabase SQL Editor.
begin;

-- 1) Taux AviaD unifié côté serveur : le navigateur et les preuves utilisent 0,07.
create or replace function public.klsbet_game_rate(p_game text)
returns numeric
language sql
immutable
set search_path = ''
as $$
  select case when p_game = 'aviator' then 0.07::numeric else 0.06::numeric end;
$$;

create or replace function public.klsbet_aviator_list_proofs(p_limit integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare v_result jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object(
    'round_id',id,'round_no',round_no,'status','crashed','crash_at',crash_at,
    'server_seed_hash',server_seed_hash,'created_at',starts_at
  ) order by round_no desc),'[]'::jsonb)
  into v_result
  from (
    select * from public.klsbet_game_rounds
    where game='aviator'
      and starts_at+(ln(crash_at::double precision)/0.07::double precision)*interval '1 second'<=now()
    order by round_no desc
    limit greatest(1,least(coalesce(p_limit,30),100))
  ) r;
  return v_result;
end;
$function$;

create or replace function public.klsbet_aviator_get_proof(p_round_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare r public.klsbet_game_rounds%rowtype; v_revealed boolean;
begin
  select * into r from public.klsbet_game_rounds where id=p_round_id and game='aviator';
  if not found then return jsonb_build_object('available',false,'message','Preuve introuvable.'); end if;
  v_revealed := now() >= r.starts_at+(ln(r.crash_at::double precision)/0.07::double precision)*interval '1 second';
  return jsonb_build_object(
    'available',true,'revealed',v_revealed,'round_id',r.id,'round_no',r.round_no,
    'server_seed_hash',r.server_seed_hash,'client_seed',r.client_seed,'nonce',r.nonce,
    'server_seed',case when v_revealed then r.server_seed else null end,
    'crash_at',case when v_revealed then r.crash_at else null end
  );
end;
$function$;

revoke all on function public.klsbet_game_rate(text) from public,anon,authenticated;
revoke all on function public.klsbet_aviator_list_proofs(integer), public.klsbet_aviator_get_proof(uuid) from public,anon;
grant execute on function public.klsbet_aviator_list_proofs(integer), public.klsbet_aviator_get_proof(uuid) to authenticated;

-- 2) E-mail blocklist: une adresse supprimée ne peut plus créer de compte.
create table if not exists public.madbet_blocked_emails (
  email text primary key,
  blocked_at timestamptz not null default now(),
  blocked_by uuid,
  reason text not null default 'Compte supprimé par administration'
);
alter table public.madbet_blocked_emails enable row level security;
revoke all on public.madbet_blocked_emails from public,anon,authenticated;

create or replace function public.madbet_reject_blocked_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if new.email is not null and exists (
    select 1 from public.madbet_blocked_emails b
    where lower(b.email)=lower(trim(new.email))
  ) then
    raise exception 'Cette adresse e-mail a été bloquée définitivement et ne peut plus être utilisée.' using errcode='23514';
  end if;
  return new;
end;
$function$;

drop trigger if exists madbet_reject_blocked_email on auth.users;
create trigger madbet_reject_blocked_email
before insert or update of email on auth.users
for each row execute function public.madbet_reject_blocked_email();

create or replace function public.madbet_admin_delete_account(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare v_email text; v_role text;
begin
  if auth.uid() is null or not public.klsbet_cash_is_admin()
     or lower(coalesce(auth.jwt()->>'email','')) <> 'madbet.mg@gmail.com' then
    raise exception 'Accès réservé à l’administrateur principal.' using errcode='42501';
  end if;
  if p_user_id is null or p_user_id=auth.uid() then
    raise exception 'Suppression de ce compte interdite.';
  end if;
  select lower(trim(u.email)), lower(coalesce(p.role,''))
    into v_email,v_role
  from auth.users u left join public.profiles p on p.user_id=u.id
  where u.id=p_user_id for update of u;
  if v_email is null then raise exception 'Compte introuvable.'; end if;
  if v_role='admin' or v_email='madbet.mg@gmail.com' then
    raise exception 'Un compte administrateur ne peut pas être supprimé depuis cette action.';
  end if;
  insert into public.madbet_blocked_emails(email,blocked_by,reason)
  values(v_email,auth.uid(),'Compte supprimé définitivement par administrateur')
  on conflict(email) do update set blocked_at=now(),blocked_by=excluded.blocked_by,reason=excluded.reason;
  -- cash_transactions utilise ON DELETE RESTRICT : supprimer les lignes du compte
  -- avant Auth afin que la suppression définitive puisse aboutir.
  delete from public.cash_transactions where user_id=p_user_id;
  delete from auth.users where id=p_user_id;
  if not found then raise exception 'La suppression du compte a échoué.'; end if;
  return jsonb_build_object('success',true,'email_blocked',true,'message','Compte supprimé. Adresse e-mail bloquée définitivement.');
end;
$function$;
revoke all on function public.madbet_admin_delete_account(uuid) from public,anon;
grant execute on function public.madbet_admin_delete_account(uuid) to authenticated;

-- 3) Catalogue de publicités. Les visiteurs ne peuvent lire que la vidéo active.
create table if not exists public.madbet_public_ads (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Publicité MadBet',
  object_path text not null unique,
  mime_type text not null check (mime_type in ('video/mp4','video/webm','video/ogg')),
  active boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists madbet_public_ads_active_idx on public.madbet_public_ads(active,created_at desc);
alter table public.madbet_public_ads enable row level security;
drop policy if exists madbet_public_ads_read_active on public.madbet_public_ads;
drop policy if exists madbet_public_ads_anon_read_active on public.madbet_public_ads;
drop policy if exists madbet_public_ads_authenticated_read on public.madbet_public_ads;
create policy madbet_public_ads_anon_read_active on public.madbet_public_ads
  for select to anon using (active=true);
create policy madbet_public_ads_authenticated_read on public.madbet_public_ads
  for select to authenticated using (active=true or public.klsbet_cash_is_admin());
drop policy if exists madbet_public_ads_admin_insert on public.madbet_public_ads;
create policy madbet_public_ads_admin_insert on public.madbet_public_ads
  for insert to authenticated with check (public.klsbet_cash_is_admin() and created_by=auth.uid());
drop policy if exists madbet_public_ads_admin_update on public.madbet_public_ads;
create policy madbet_public_ads_admin_update on public.madbet_public_ads
  for update to authenticated using (public.klsbet_cash_is_admin()) with check (public.klsbet_cash_is_admin());
drop policy if exists madbet_public_ads_admin_delete on public.madbet_public_ads;
create policy madbet_public_ads_admin_delete on public.madbet_public_ads
  for delete to authenticated using (public.klsbet_cash_is_admin());
grant select on public.madbet_public_ads to anon,authenticated;
grant insert,update,delete on public.madbet_public_ads to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('madbet-public-ads','madbet-public-ads',true,524288000,array['video/mp4','video/webm','video/ogg'])
on conflict(id) do update set public=true,file_size_limit=524288000,allowed_mime_types=array['video/mp4','video/webm','video/ogg'];

drop policy if exists madbet_public_ads_storage_read on storage.objects;
create policy madbet_public_ads_storage_read on storage.objects
  for select to anon,authenticated using (bucket_id='madbet-public-ads');
drop policy if exists madbet_public_ads_storage_insert on storage.objects;
create policy madbet_public_ads_storage_insert on storage.objects
  for insert to authenticated with check (bucket_id='madbet-public-ads' and public.klsbet_cash_is_admin());
drop policy if exists madbet_public_ads_storage_update on storage.objects;
create policy madbet_public_ads_storage_update on storage.objects
  for update to authenticated using (bucket_id='madbet-public-ads' and public.klsbet_cash_is_admin())
  with check (bucket_id='madbet-public-ads' and public.klsbet_cash_is_admin());
drop policy if exists madbet_public_ads_storage_delete on storage.objects;
create policy madbet_public_ads_storage_delete on storage.objects
  for delete to authenticated using (bucket_id='madbet-public-ads' and public.klsbet_cash_is_admin());

commit;
