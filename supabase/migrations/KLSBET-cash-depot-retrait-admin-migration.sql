-- KLSBET / MadBet - Dépôt & Retrait MGA
-- Migration additive : conserve les tables et l'interface existantes.
-- Les retraits sont réservés à la création de la demande.
-- Un dépôt n'est crédité qu'après validation Admin.
-- À exécuter dans Supabase SQL Editor après sauvegarde de la base.

begin;

alter table public.cash_transactions
  add column if not exists phone text,
  add column if not exists account_name text,
  add column if not exists reviewed_by uuid references auth.users(id),
  add column if not exists reviewed_at timestamptz;

create index if not exists cash_transactions_pending_created_idx
  on public.cash_transactions (created_at desc)
  where status = 'pending';

-- Vérification centralisée du rôle Admin. Le navigateur n'est jamais une preuve d'autorisation.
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
      and p.role = 'admin'
      and coalesce(p.is_suspended, false) = false
  );
$$;

revoke all on function public.klsbet_cash_is_admin() from public, anon, authenticated;

-- Création d'une demande par l'utilisateur connecté.
create or replace function public.klsbet_create_cash_request(
  p_kind text,
  p_method text,
  p_amount bigint,
  p_account_name text default null,
  p_phone text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_reference text;
  v_tx public.cash_transactions%rowtype;
  v_phone text := nullif(trim(coalesce(p_phone, '')), '');
  v_name text := nullif(trim(coalesce(p_account_name, '')), '');
begin
  if v_user_id is null then
    raise exception 'Authentification requise.';
  end if;

  if p_kind not in ('deposit', 'withdrawal') then
    raise exception 'Type de demande invalide.';
  end if;
  if p_method not in ('mvola', 'orange') then
    raise exception 'Moyen de paiement invalide.';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Montant invalide.';
  end if;
  if v_phone is null or length(v_phone) < 9 or length(v_phone) > 20 then
    raise exception 'Numéro de téléphone invalide.';
  end if;

  if p_kind = 'deposit' and (p_amount < 1000 or p_amount > 100000) then
    raise exception 'Le dépôt doit être compris entre 1 000 et 100 000 MGA.';
  end if;
  if p_kind = 'withdrawal' and (p_amount < 10000 or p_amount > 500000) then
    raise exception 'Le retrait doit être compris entre 10 000 et 500 000 MGA.';
  end if;
  if p_kind = 'withdrawal' and v_name is null then
    raise exception 'Le nom du titulaire est obligatoire pour un retrait.';
  end if;

  if p_kind = 'withdrawal' then
    -- Sérialise les demandes d'un même utilisateur pour appliquer la limite 2 / 24 h.
    perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));
    if (
      select count(*)
      from public.cash_transactions ct
      where ct.user_id = v_user_id
        and ct.kind = 'withdrawal'
        and ct.created_at >= now() - interval '24 hours'
    ) >= 2 then
      raise exception 'Maximum de 2 demandes de retrait sur 24 heures.';
    end if;
  end if;

  -- Création idempotente du portefeuille à zéro, sans crédit automatique.
  insert into public.cash_wallets (user_id, balance)
  values (v_user_id, 0)
  on conflict (user_id) do nothing;

  if p_kind = 'withdrawal' then
    -- Verrouillage et réservation atomique : impossible de passer sous zéro.
    update public.cash_wallets
       set balance = balance - p_amount,
           updated_at = now()
     where user_id = v_user_id
       and balance >= p_amount;

    if not found then
      raise exception 'Solde insuffisant pour ce retrait.';
    end if;
  end if;

  v_reference := 'CASH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 14));

  insert into public.cash_transactions
    (user_id, reference, kind, method, amount, status, phone, account_name)
  values
    (v_user_id, v_reference, p_kind, p_method, p_amount, 'pending', v_phone, v_name)
  returning * into v_tx;

  return jsonb_build_object(
    'id', v_tx.id,
    'reference', v_tx.reference,
    'kind', v_tx.kind,
    'method', v_tx.method,
    'amount', v_tx.amount,
    'status', v_tx.status,
    'created_at', v_tx.created_at
  );
end;
$$;

revoke all on function public.klsbet_create_cash_request(text, text, bigint, text, text) from public, anon;
grant execute on function public.klsbet_create_cash_request(text, text, bigint, text, text) to authenticated;

-- Liste Admin : seules les demandes en attente sont exposées.
create or replace function public.klsbet_admin_cash_requests()
returns table (
  id bigint,
  reference text,
  kind text,
  method text,
  amount bigint,
  status text,
  admin_note text,
  phone text,
  account_name text,
  created_at timestamptz,
  full_name text,
  email text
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
    ct.id, ct.reference, ct.kind, ct.method, ct.amount, ct.status,
    ct.admin_note, ct.phone, ct.account_name, ct.created_at,
    coalesce(p.full_name, 'Utilisateur')::text,
    u.email::text
  from public.cash_transactions ct
  join auth.users u on u.id = ct.user_id
  left join public.profiles p on p.user_id = ct.user_id
  where ct.status = 'pending'
  order by ct.created_at asc;
end;
$$;

revoke all on function public.klsbet_admin_cash_requests() from public, anon;
grant execute on function public.klsbet_admin_cash_requests() to authenticated;

-- Validation / refus atomique, avec verrouillage anti double-validation.
create or replace function public.klsbet_admin_review_cash_request(
  p_transaction_id bigint,
  p_decision text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tx public.cash_transactions%rowtype;
begin
  if not public.klsbet_cash_is_admin() then
    raise exception 'Accès réservé aux administrateurs.';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Décision invalide.';
  end if;

  select *
    into v_tx
    from public.cash_transactions
   where id = p_transaction_id
   for update;

  if not found then
    raise exception 'Demande introuvable.';
  end if;
  if v_tx.status <> 'pending' then
    raise exception 'Cette demande a déjà été traitée.';
  end if;

  if p_decision = 'approved' then
    -- Dépôt : crédit uniquement après confirmation Admin.
    -- Retrait : le montant a déjà été réservé, aucune seconde déduction.
    if v_tx.kind = 'deposit' then
      insert into public.cash_wallets (user_id, balance)
      values (v_tx.user_id, 0)
      on conflict (user_id) do nothing;

      update public.cash_wallets
         set balance = balance + v_tx.amount,
             updated_at = now()
       where user_id = v_tx.user_id;
    end if;

    update public.cash_transactions
       set status = 'approved',
           admin_note = nullif(trim(coalesce(p_note, '')), ''),
           reviewed_by = auth.uid(),
           reviewed_at = now(),
           updated_at = now()
     where id = v_tx.id;
  else
    -- Refus : remboursement automatique uniquement pour un retrait réservé.
    if v_tx.kind = 'withdrawal' then
      update public.cash_wallets
         set balance = balance + v_tx.amount,
             updated_at = now()
       where user_id = v_tx.user_id;

      if not found then
        raise exception 'Portefeuille introuvable : remboursement annulé.';
      end if;
    end if;

    update public.cash_transactions
       set status = 'rejected',
           admin_note = nullif(trim(coalesce(p_note, '')), ''),
           reviewed_by = auth.uid(),
           reviewed_at = now(),
           updated_at = now()
     where id = v_tx.id;
  end if;

  return jsonb_build_object(
    'success', true,
    'transaction_id', v_tx.id,
    'status', p_decision
  );
end;
$$;

revoke all on function public.klsbet_admin_review_cash_request(bigint, text, text) from public, anon;
grant execute on function public.klsbet_admin_review_cash_request(bigint, text, text) to authenticated;

commit;

-- Contrôles après exécution :
-- 1) Vérifier que profiles contient user_id, role, is_suspended, full_name.
-- 2) Vérifier que les admins autorisés ont role='admin' et is_suspended=false.
-- 3) Tester avec un compte utilisateur et un compte Admin distincts.
-- 4) Ne pas activer les mises en argent réel avant revue légale, sécurité et audit indépendant.
