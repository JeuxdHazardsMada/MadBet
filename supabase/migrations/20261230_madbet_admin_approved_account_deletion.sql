-- MadBet 3.2.6: admin-approved account deletion with phone reservation and private CIN evidence.
create table if not exists public.madbet_account_deletion_requests(
 id uuid primary key default gen_random_uuid(), user_id uuid not null, email text not null,
 full_name text not null, phone text not null, cin_path text not null, status text not null default 'pending' check(status in ('pending','approved','rejected')),
 requested_at timestamptz not null default now(), reviewed_at timestamptz, reviewed_by uuid, admin_note text
);
create unique index if not exists madbet_one_pending_deletion_per_user on public.madbet_account_deletion_requests(user_id) where status='pending';
create table if not exists public.madbet_reserved_phones(phone text primary key, reserved_at timestamptz not null default now(), former_user_id uuid, deletion_request_id uuid);
alter table public.madbet_account_deletion_requests enable row level security;
alter table public.madbet_reserved_phones enable row level security;
revoke all on public.madbet_account_deletion_requests,public.madbet_reserved_phones from anon,authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('madbet-account-deletion-cin','madbet-account-deletion-cin',false,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
create policy madbet_cin_admin_read on storage.objects for select to authenticated using(bucket_id='madbet-account-deletion-cin' and exists(select 1 from public.profiles p where p.user_id=auth.uid() and lower(p.role)='admin'));
create policy madbet_cin_user_insert on storage.objects for insert to authenticated with check(bucket_id='madbet-account-deletion-cin' and (storage.foldername(name))[1]=auth.uid()::text and not exists(select 1 from public.madbet_account_deletion_requests r where r.user_id=auth.uid() and r.status='pending'));
create or replace function public.madbet_request_account_deletion(p_full_name text,p_cin_path text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); em text; ph text; bal numeric;
begin
 if u is null then raise exception 'Connexion requise.' using errcode='42501'; end if;
 select lower(trim(a.email)),p.phone into em,ph from auth.users a join public.profiles p on p.user_id=a.id where a.id=u for update of a;
 if em is null or ph is null or length(trim(p_full_name))<3 then raise exception 'Informations du compte incomplètes.'; end if;
 if em='madbet.mg@gmail.com' or exists(select 1 from public.profiles where user_id=u and lower(role)='admin') then raise exception 'Le compte administrateur ne peut pas demander sa suppression ici.'; end if;
 select coalesce(balance,0) into bal from public.cash_wallets where user_id=u;
 if coalesce(bal,0)<>0 then raise exception 'Le solde doit être de 0 MGA.'; end if;
 if p_cin_path not like u::text||'/%' then raise exception 'Document CIN invalide.'; end if;
 if exists(select 1 from public.madbet_reserved_phones where phone=ph) then raise exception 'Ce numéro est déjà réservé.'; end if;
 insert into public.madbet_account_deletion_requests(user_id,email,full_name,phone,cin_path) values(u,em,trim(p_full_name),ph,p_cin_path) on conflict do nothing;
 if not exists(select 1 from public.madbet_account_deletion_requests where user_id=u and status='pending') then raise exception 'Une demande existe déjà.'; end if;
 insert into public.madbet_reserved_phones(phone,former_user_id) values(ph,u) on conflict(phone) do nothing;
 update auth.users set banned_until='infinity'::timestamptz where id=u;
 return jsonb_build_object('success',true,'status','pending','message','Demande envoyée. Compte bloqué en attente de validation administrateur.');
end $$;
revoke all on function public.madbet_request_account_deletion(text,text) from public,anon; grant execute on function public.madbet_request_account_deletion(text,text) to authenticated;
create or replace function public.madbet_admin_list_account_deletion_requests() returns setof public.madbet_account_deletion_requests language plpgsql security definer set search_path='' as $$ begin if not exists(select 1 from public.profiles where user_id=auth.uid() and lower(role)='admin') then raise exception 'Accès administrateur requis.' using errcode='42501'; end if; return query select * from public.madbet_account_deletion_requests where status='pending' order by requested_at; end $$;
revoke all on function public.madbet_admin_list_account_deletion_requests() from public,anon; grant execute on function public.madbet_admin_list_account_deletion_requests() to authenticated;
create or replace function public.madbet_admin_review_account_deletion(p_request_id uuid,p_decision text) returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.madbet_account_deletion_requests%rowtype; a uuid:=auth.uid();
begin
 if not exists(select 1 from public.profiles where user_id=a and lower(role)='admin') then raise exception 'Accès administrateur requis.' using errcode='42501'; end if;
 if p_decision not in ('approved','rejected') then raise exception 'Décision invalide.'; end if;
 select * into r from public.madbet_account_deletion_requests where id=p_request_id and status='pending' for update;
 if not found then raise exception 'Demande introuvable ou déjà traitée.'; end if;
 update public.madbet_account_deletion_requests set status=p_decision,reviewed_at=now(),reviewed_by=a where id=r.id;
 if p_decision='approved' then
   insert into public.madbet_reserved_phones(phone,former_user_id,deletion_request_id) values(r.phone,r.user_id,r.id) on conflict(phone) do nothing;
   delete from public.cash_transactions where user_id=r.user_id;
   delete from auth.users where id=r.user_id;
 else
   delete from public.madbet_reserved_phones where phone=r.phone and former_user_id=r.user_id;
   update auth.users set banned_until=null where id=r.user_id;
 end if;
 return jsonb_build_object('success',true,'status',p_decision);
end $$;
revoke all on function public.madbet_admin_review_account_deletion(uuid,text) from public,anon; grant execute on function public.madbet_admin_review_account_deletion(uuid,text) to authenticated;
-- Protect phone enrollment as well: reserved numbers can never be registered again,
-- and an already saved phone cannot be changed by calling the RPC directly.
create or replace function public.madbet_update_my_phone(p_phone text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); old_phone text; normalized text:=regexp_replace(coalesce(p_phone,''),'[^0-9]','','g');
begin
 if u is null then raise exception 'Connexion requise.' using errcode='42501'; end if;
 if normalized !~ '^0(32|34|36|37|38)[0-9]{7}$' then raise exception 'Numéro malgache invalide.'; end if;
 if exists(select 1 from public.madbet_reserved_phones where phone=normalized) then raise exception 'Ce numéro ne peut plus être réutilisé sur MadBet.'; end if;
 select phone into old_phone from public.profiles where user_id=u for update;
 if old_phone is not null and regexp_replace(old_phone,'[^0-9]','','g')<>normalized then raise exception 'Le numéro du compte est déjà verrouillé.'; end if;
 update public.profiles set phone=normalized where user_id=u;
 if not found then raise exception 'Profil introuvable.'; end if;
 return jsonb_build_object('success',true,'phone',normalized);
end $$;
revoke all on function public.madbet_update_my_phone(text) from public,anon; grant execute on function public.madbet_update_my_phone(text) to authenticated;
-- Disable the old immediate self-delete endpoint from 3.2.5; all deletion now requires admin review.
revoke all on function public.madbet_delete_my_account() from public,anon,authenticated;
