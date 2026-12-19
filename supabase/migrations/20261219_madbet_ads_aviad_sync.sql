-- MadBet TV: admin-managed public video ads + consistent AviaD history timing.
-- Additive migration. Does not alter wallet, bet stakes, or cashout rules.
begin;

create table if not exists public.madbet_public_ads (
  id uuid primary key default gen_random_uuid(),
  title text not null default 'Publicité MadBet',
  storage_path text not null unique,
  public_url text not null,
  active boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
drop index if exists public.madbet_public_ads_one_active;
create unique index madbet_public_ads_one_active
  on public.madbet_public_ads (active) where active = true;
alter table public.madbet_public_ads enable row level security;
create or replace function public.madbet_is_admin()
returns boolean language sql stable security definer set search_path = '' as $fn$
  select exists(select 1 from public.profiles p where p.user_id=auth.uid() and p.role='admin');
$fn$;
revoke all on function public.madbet_is_admin() from public,anon;
grant execute on function public.madbet_is_admin() to authenticated;
revoke all on public.madbet_public_ads from anon, authenticated;
grant select, insert, update, delete on public.madbet_public_ads to authenticated;

drop policy if exists madbet_ads_read_active_or_admin on public.madbet_public_ads;
create policy madbet_ads_read_active_or_admin on public.madbet_public_ads
for select to anon, authenticated
using (active or (auth.uid() is not null and public.madbet_is_admin()));
drop policy if exists madbet_ads_admin_insert on public.madbet_public_ads;
create policy madbet_ads_admin_insert on public.madbet_public_ads
for insert to authenticated
with check (
  public.madbet_is_admin()
  and (created_by is null or created_by=auth.uid())
);
drop policy if exists madbet_ads_admin_update on public.madbet_public_ads;
create policy madbet_ads_admin_update on public.madbet_public_ads
for update to authenticated
using (public.madbet_is_admin())
with check (public.madbet_is_admin());
drop policy if exists madbet_ads_admin_delete on public.madbet_public_ads;
create policy madbet_ads_admin_delete on public.madbet_public_ads
for delete to authenticated
using (public.madbet_is_admin());

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('madbet-public-ads','madbet-public-ads',true,157286400,
  array['video/mp4','video/webm','video/ogg','video/quicktime'])
on conflict (id) do update set public=true,file_size_limit=157286400,
  allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists madbet_public_ads_storage_read on storage.objects;
create policy madbet_public_ads_storage_read on storage.objects
for select to anon, authenticated using (bucket_id='madbet-public-ads');
drop policy if exists madbet_public_ads_storage_insert on storage.objects;
create policy madbet_public_ads_storage_insert on storage.objects
for insert to authenticated with check (
  bucket_id='madbet-public-ads'
  and public.madbet_is_admin()
);
drop policy if exists madbet_public_ads_storage_update on storage.objects;
create policy madbet_public_ads_storage_update on storage.objects
for update to authenticated using (
  bucket_id='madbet-public-ads'
  and public.madbet_is_admin()
) with check (
  bucket_id='madbet-public-ads'
  and public.madbet_is_admin()
);
drop policy if exists madbet_public_ads_storage_delete on storage.objects;
create policy madbet_public_ads_storage_delete on storage.objects
for delete to authenticated using (
  bucket_id='madbet-public-ads'
  and public.madbet_is_admin()
);

-- AviaD's requested animation rate is 0.07. The same server function is used
-- by round timing, crash settlement, cashout and proof/history calculations.
create or replace function public.klsbet_game_rate(p_game text)
returns numeric language sql immutable set search_path = '' as $rate$
  select case when p_game='aviator' then 0.07::numeric else 0.06::numeric end;
$rate$;
revoke all on function public.klsbet_game_rate(text) from public,anon,authenticated;
grant execute on function public.klsbet_game_rate(text) to service_role;

-- Keep the public proof/history endpoint tied to the same server rate function
-- used for crash timing and cashout calculations, rather than a duplicated literal.
create or replace function public.klsbet_aviator_list_proofs(p_limit integer default 30)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare v_result jsonb; v_rate numeric:=public.klsbet_game_rate('aviator');
begin
 select coalesce(jsonb_agg(jsonb_build_object('round_id',id,'round_no',round_no,'status','crashed',
   'crash_at',crash_at,'server_seed_hash',server_seed_hash,'created_at',starts_at) order by round_no desc),'[]'::jsonb)
 into v_result
 from (select * from public.klsbet_game_rounds where game='aviator'
  and starts_at+(ln(crash_at::double precision)/v_rate::double precision)*interval '1 second'<=clock_timestamp()
  order by round_no desc limit greatest(1,least(coalesce(p_limit,30),100))) r;
 return v_result;
end;
$function$;

create or replace function public.klsbet_aviator_get_proof(p_round_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $function$
declare r public.klsbet_game_rounds%rowtype; v_revealed boolean; v_rate numeric:=public.klsbet_game_rate('aviator');
begin
 select * into r from public.klsbet_game_rounds where id=p_round_id and game='aviator';
 if not found then return jsonb_build_object('available',false,'message','Preuve introuvable.'); end if;
 v_revealed := clock_timestamp() >= r.starts_at+(ln(r.crash_at::double precision)/v_rate::double precision)*interval '1 second';
 return jsonb_build_object('available',true,'revealed',v_revealed,'round_id',r.id,'round_no',r.round_no,
  'server_seed_hash',r.server_seed_hash,'client_seed',r.client_seed,'nonce',r.nonce,
  'server_seed',case when v_revealed then r.server_seed else null end,
  'crash_at',case when v_revealed then r.crash_at else null end);
end;
$function$;

revoke all on function public.klsbet_aviator_list_proofs(integer), public.klsbet_aviator_get_proof(uuid) from public,anon;
grant execute on function public.klsbet_aviator_list_proofs(integer), public.klsbet_aviator_get_proof(uuid) to authenticated;
grant execute on function public.klsbet_aviator_state() to service_role;
commit;
