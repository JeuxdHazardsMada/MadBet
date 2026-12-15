-- KLSBET 1.6.0 — demandes de dépôt/retrait avec validation manuelle admin.
-- Les dépôts ne créditent le portefeuille qu'après vérification du paiement par l'admin.
-- Les retraits sont réservés immédiatement; un refus rembourse automatiquement.

create table if not exists public.cash_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance bigint not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.cash_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  reference text not null unique,
  kind text not null check (kind in ('deposit','withdrawal')),
  method text not null check (method in ('mvola','orange')),
  amount bigint not null check (amount > 0),
  account_name text,
  phone text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_note text,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null
);
create or replace function public.klsbet_create_cash_wallet_on_signup()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.cash_wallets(user_id,balance) values(new.id,0) on conflict(user_id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_klsbet_cash_wallet_created on auth.users;
create trigger on_klsbet_cash_wallet_created after insert on auth.users
  for each row execute procedure public.klsbet_create_cash_wallet_on_signup();

create index if not exists cash_transactions_user_created_idx on public.cash_transactions(user_id, created_at desc);
create index if not exists cash_transactions_status_created_idx on public.cash_transactions(status, created_at asc);

alter table public.cash_wallets enable row level security;
alter table public.cash_transactions enable row level security;
drop policy if exists "Users read own cash wallet" on public.cash_wallets;
create policy "Users read own cash wallet" on public.cash_wallets for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users read own cash transactions" on public.cash_transactions;
create policy "Users read own cash transactions" on public.cash_transactions for select to authenticated using (auth.uid() = user_id);
revoke insert, update, delete on public.cash_wallets from anon, authenticated;
revoke insert, update, delete on public.cash_transactions from anon, authenticated;
grant select on public.cash_wallets, public.cash_transactions to authenticated;

create or replace function public.klsbet_create_cash_request(
  p_kind text, p_method text, p_amount bigint,
  p_account_name text default null, p_phone text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_count integer;
  v_balance bigint;
  v_ref text;
  v_tx public.cash_transactions;
begin
  if v_user is null then raise exception 'Connexion requise.'; end if;
  if not exists(select 1 from public.profiles where user_id=v_user and is_suspended=false) then raise exception 'Compte suspendu ou profil introuvable.'; end if;
  if p_kind not in ('deposit','withdrawal') then raise exception 'Type de transaction invalide.'; end if;
  if p_method not in ('mvola','orange') then raise exception 'Moyen de paiement invalide.'; end if;
  if p_amount is null then raise exception 'Montant invalide.'; end if;
  if p_kind = 'deposit' and (p_amount < 1000 or p_amount > 100000) then
    raise exception 'Le dépôt doit être compris entre 1 000 et 100 000 Ar.';
  end if;
  if p_kind = 'withdrawal' and (p_amount < 5000 or p_amount > 500000) then
    raise exception 'Le retrait doit être compris entre 5 000 et 500 000 Ar.';
  end if;
  if p_kind = 'withdrawal' and (length(trim(coalesce(p_account_name,''))) < 2 or length(trim(coalesce(p_phone,''))) < 8) then
    raise exception 'Le nom du titulaire et le numéro du portefeuille sont obligatoires.';
  end if;
  insert into public.cash_wallets(user_id,balance) values(v_user,0) on conflict(user_id) do nothing;
  if p_kind = 'withdrawal' then
    -- Verrouiller le portefeuille avant de compter les demandes évite deux retraits concurrents.
    select balance into v_balance from public.cash_wallets where user_id=v_user for update;
    select count(*) into v_count from public.cash_transactions
      where user_id = v_user and kind = 'withdrawal' and created_at >= now() - interval '24 hours';
    if v_count >= 2 then raise exception 'Limite atteinte : deux retraits maximum sur 24 heures.'; end if;
    if v_balance < p_amount then raise exception 'Solde disponible insuffisant.'; end if;
    update public.cash_wallets set balance=balance-p_amount, updated_at=now() where user_id=v_user;
  end if;

  v_ref := 'KLS-' || to_char(now() at time zone 'UTC','YYMMDD') || '-' || upper(substr(md5(random()::text || clock_timestamp()::text),1,8));
  insert into public.cash_transactions(user_id,reference,kind,method,amount,account_name,phone)
  values(v_user,v_ref,p_kind,p_method,p_amount,nullif(trim(p_account_name),''),nullif(trim(p_phone),''))
  returning * into v_tx;
  return jsonb_build_object('id',v_tx.id,'reference',v_tx.reference,'kind',v_tx.kind,'method',v_tx.method,
    'amount',v_tx.amount,'account_name',v_tx.account_name,'phone',v_tx.phone,'status',v_tx.status,'created_at',v_tx.created_at);
end;
$$;

create or replace function public.klsbet_admin_cash_requests()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb;
begin
  if not exists(select 1 from public.profiles where user_id=auth.uid() and role='admin' and is_suspended=false) then
    raise exception 'Accès administrateur refusé.' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at asc),'[]'::jsonb) into v_result
  from (
    select t.id,t.reference,t.kind,t.method,t.amount,t.account_name,t.phone,t.status,t.admin_note,t.created_at,t.decided_at,
      p.full_name,u.email
    from public.cash_transactions t
    left join public.profiles p on p.user_id=t.user_id
    left join auth.users u on u.id=t.user_id
    where t.status='pending'
    order by t.created_at asc limit 200
  ) q;
  return v_result;
end;
$$;

create or replace function public.klsbet_admin_review_cash_request(p_transaction_id uuid,p_decision text,p_note text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_admin uuid := auth.uid();
  v_tx public.cash_transactions;
begin
  if not exists(select 1 from public.profiles where user_id=v_admin and role='admin' and is_suspended=false) then
    raise exception 'Accès administrateur refusé.' using errcode='42501';
  end if;
  if p_decision not in ('approved','rejected') then raise exception 'Décision invalide.'; end if;
  select * into v_tx from public.cash_transactions where id=p_transaction_id for update;
  if not found then raise exception 'Demande introuvable.'; end if;
  if v_tx.status <> 'pending' then raise exception 'Cette demande a déjà été traitée.'; end if;

  if v_tx.kind='deposit' and p_decision='approved' then
    insert into public.cash_wallets(user_id,balance) values(v_tx.user_id,0) on conflict(user_id) do nothing;
    update public.cash_wallets set balance=balance+v_tx.amount, updated_at=now() where user_id=v_tx.user_id;
  elsif v_tx.kind='withdrawal' and p_decision='rejected' then
    update public.cash_wallets set balance=balance+v_tx.amount, updated_at=now() where user_id=v_tx.user_id;
  end if;

  update public.cash_transactions set status=p_decision, admin_note=nullif(trim(p_note),''), decided_at=now(), decided_by=v_admin
    where id=p_transaction_id returning * into v_tx;
  insert into public.klsbet_admin_audit_logs(actor_user_id,target_user_id,action,details)
  values(v_admin,v_tx.user_id,'TRANSACTION_'||upper(p_decision),jsonb_build_object(
    'reference',v_tx.reference,'kind',v_tx.kind,'method',v_tx.method,'amount',v_tx.amount,'note',v_tx.admin_note));
  return jsonb_build_object('id',v_tx.id,'reference',v_tx.reference,'status',v_tx.status,'decided_at',v_tx.decided_at);
end;
$$;

-- Un retrait encore en attente après 8 minutes est automatiquement refusé et remboursé.
create or replace function public.klsbet_expire_pending_withdrawals()
returns integer language plpgsql security definer set search_path = '' as $$
declare v_tx public.cash_transactions; v_count integer := 0;
begin
  for v_tx in
    select * from public.cash_transactions
    where kind='withdrawal' and status='pending' and created_at <= now() - interval '8 minutes'
    for update skip locked
  loop
    update public.cash_wallets set balance=balance+v_tx.amount, updated_at=now() where user_id=v_tx.user_id;
    update public.cash_transactions
      set status='rejected', admin_note='Expiration automatique après 8 minutes sans validation.', decided_at=now(), decided_by=null
      where id=v_tx.id and status='pending';
    if found then v_count := v_count + 1; end if;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.klsbet_expire_pending_withdrawals() from public, anon, authenticated;

-- Supabase pg_cron exécute le remboursement même si le joueur a fermé l'application.
do $$
begin
  execute 'create extension if not exists pg_cron';
  if not exists (select 1 from cron.job where jobname='klsbet-expire-withdrawals-every-minute') then
    perform cron.schedule('klsbet-expire-withdrawals-every-minute','* * * * *','select public.klsbet_expire_pending_withdrawals();');
  end if;
exception when others then
  raise notice 'Planification pg_cron non activée : activez pg_cron puis planifiez public.klsbet_expire_pending_withdrawals() chaque minute. Détail: %', sqlerrm;
end;
$$;

revoke all on function public.klsbet_create_cash_request(text,text,bigint,text,text) from public;
revoke all on function public.klsbet_admin_cash_requests() from public;
revoke all on function public.klsbet_admin_review_cash_request(uuid,text,text) from public;
grant execute on function public.klsbet_create_cash_request(text,text,bigint,text,text) to authenticated;
grant execute on function public.klsbet_admin_cash_requests() to authenticated;
grant execute on function public.klsbet_admin_review_cash_request(uuid,text,text) to authenticated;

-- Portefeuilles réels séparés des crédits de jeu démo : aucun transfert automatique vers les jeux démo.
insert into public.cash_wallets(user_id,balance)
select id,0 from auth.users on conflict(user_id) do nothing;
