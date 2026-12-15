-- KLSBET 1.6.1 : contrôle du numéro utilisé pour effectuer un dépôt.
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
  if p_kind = 'deposit' then
    if p_phone is null or p_phone !~ '^[0-9]{10}$' then
      raise exception 'Saisissez un numéro mobile valide avec son préfixe et ses 7 chiffres.';
    end if;
    if p_method = 'mvola' and left(p_phone,3) not in ('034','036','038') then
      raise exception 'Pour MVola, choisissez un préfixe 034, 036 ou 038.';
    end if;
    if p_method = 'orange' and left(p_phone,3) not in ('032','037') then
      raise exception 'Pour Orange Money, choisissez un préfixe 032 ou 037.';
    end if;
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

