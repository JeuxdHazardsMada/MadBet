-- MadBet 3.2.0 — Numéro du compte et verrouillage serveur du numéro de retrait
begin;
alter table public.profiles add column if not exists phone text;

create or replace function public.madbet_update_my_phone(p_phone text)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_phone text := nullif(regexp_replace(trim(coalesce(p_phone,'')), '\s+', '', 'g'), '');
begin
  if v_user_id is null then raise exception 'Authentification requise.'; end if;
  if v_phone is null or v_phone !~ '^(0[0-9]{9}|\+261[0-9]{9})$' then
    raise exception 'Numéro malgache invalide. Exemple : 0341234567.';
  end if;
  insert into public.profiles (user_id, email, full_name, role, phone)
  select u.id, u.email,
         coalesce(u.raw_user_meta_data->>'full_name', split_part(coalesce(u.email,''),'@',1)),
         'user', v_phone
    from auth.users u where u.id = v_user_id
  on conflict (user_id) do update set phone = excluded.phone;
  return jsonb_build_object('success', true, 'phone', v_phone);
end;
$$;
revoke all on function public.madbet_update_my_phone(text) from public, anon;
grant execute on function public.madbet_update_my_phone(text) to authenticated;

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
  v_phone text;
  v_local_phone text;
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
  -- Retrait : numéro issu exclusivement du profil vérifié.
  if p_kind = 'withdrawal' then
    select nullif(trim(p.phone), '') into v_phone
      from public.profiles p where p.user_id = v_user_id;
    if v_phone is null then
      raise exception 'Ajoutez d’abord un numéro de téléphone dans votre compte MadBet.';
    end if;
  else
    v_phone := nullif(trim(coalesce(p_phone, '')), '');
  end if;
  if v_phone is null or length(v_phone) < 9 or length(v_phone) > 20 then
    raise exception 'Numéro de téléphone invalide.';
  end if;
  if p_kind = 'withdrawal' then
    v_local_phone := case when left(v_phone,4) = '+261' then '0' || substr(v_phone,5) else v_phone end;
    if p_method = 'mvola' and v_local_phone !~ '^0(34|36|38)[0-9]{7}$' then
      raise exception 'Le numéro du compte ne correspond pas à MVola. Choisissez le réseau associé à votre numéro.';
    end if;
    if p_method = 'orange' and v_local_phone !~ '^0(32|37)[0-9]{7}$' then
      raise exception 'Le numéro du compte ne correspond pas à Orange Money. Choisissez le réseau associé à votre numéro.';
    end if;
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
commit;
