-- KLSBET / MadBet — RPC complémentaires Admin
-- Migration additive : utilise uniquement les tables/colonnes confirmées.
-- Ne modifie ni les soldes, ni les demandes de caisse, ni les RPC Admin existantes.
begin;

create or replace function public.klsbet_admin_users_page(
  p_page integer default 1,
  p_page_size integer default 5,
  p_search text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_size integer := least(greatest(coalesce(p_page_size, 5), 1), 100);
  v_search text := nullif(trim(coalesce(p_search, '')), '');
  v_total bigint;
  v_users jsonb;
begin
  if not public.klsbet_cash_is_admin() then
    raise exception 'Accès réservé aux administrateurs.';
  end if;

  select count(*) into v_total
  from public.profiles p
  left join auth.users u on u.id = p.user_id
  where v_search is null
     or coalesce(u.email, p.email, '') ilike '%' || v_search || '%'
     or coalesce(p.full_name, '') ilike '%' || v_search || '%'
     or p.user_id::text ilike '%' || v_search || '%';

  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc), '[]'::jsonb)
    into v_users
  from (
    select p.user_id,
           coalesce(u.email, p.email)::text as email,
           p.full_name::text as full_name,
           p.role::text as role,
           coalesce(p.is_suspended, false) as is_suspended,
           coalesce(dw.balance, 0)::integer as balance,
           p.created_at
    from public.profiles p
    left join auth.users u on u.id = p.user_id
    left join public.demo_wallets dw on dw.user_id = p.user_id
    where v_search is null
       or coalesce(u.email, p.email, '') ilike '%' || v_search || '%'
       or coalesce(p.full_name, '') ilike '%' || v_search || '%'
       or p.user_id::text ilike '%' || v_search || '%'
    order by p.created_at desc
    limit v_size offset (v_page - 1) * v_size
  ) q;

  return jsonb_build_object('totalCount', v_total, 'users', v_users,
                            'page', v_page, 'pageSize', v_size);
end;
$function$;

create or replace function public.klsbet_admin_finance_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare v_result jsonb;
begin
  if not public.klsbet_cash_is_admin() then
    raise exception 'Accès réservé aux administrateurs.';
  end if;

  select jsonb_build_object(
    'depositTotal', coalesce(sum(amount) filter (where kind = 'deposit' and status = 'approved'), 0),
    'withdrawalTotal', coalesce(sum(amount) filter (where kind = 'withdrawal' and status = 'approved'), 0),
    'pendingCount', count(*) filter (where status = 'pending'),
    'approvedCount', count(*) filter (where status = 'approved'),
    'rejectedCount', count(*) filter (where status = 'rejected'),
    'todayCount', count(*) filter (where created_at >= date_trunc('day', now())),
    'todayAmount', coalesce(sum(amount) filter (where status = 'approved' and reviewed_at >= date_trunc('day', now())), 0),
    'weekApprovedAmount', coalesce(sum(amount) filter (where status = 'approved' and reviewed_at >= date_trunc('week', now())), 0),
    'monthApprovedAmount', coalesce(sum(amount) filter (where status = 'approved' and reviewed_at >= date_trunc('month', now())), 0),
    'dailyTrend', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'label', to_char(d.day, 'DD/MM'), 'count', coalesce(x.cnt, 0)
      ) order by d.day), '[]'::jsonb)
      from generate_series(current_date - 6, current_date, interval '1 day') as d(day)
      left join (
        select date_trunc('day', created_at)::date as day, count(*) as cnt
        from public.cash_transactions
        where created_at >= current_date - 6
        group by 1
      ) x on x.day = d.day::date
    )
  ) into v_result
  from public.cash_transactions;

  return v_result;
end;
$function$;

create or replace function public.klsbet_admin_finance_report(
  p_page integer default 1,
  p_page_size integer default 5,
  p_search text default null,
  p_status text default null,
  p_kind text default null,
  p_method text default null,
  p_from timestamptz default null,
  p_to timestamptz default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_size integer := least(greatest(coalesce(p_page_size, 5), 1), 100);
  v_search text := nullif(trim(coalesce(p_search, '')), '');
  v_total bigint;
  v_items jsonb;
begin
  if not public.klsbet_cash_is_admin() then
    raise exception 'Accès réservé aux administrateurs.';
  end if;
  if p_status is not null and p_status not in ('pending','approved','rejected') then raise exception 'Filtre statut invalide.'; end if;
  if p_kind is not null and p_kind not in ('deposit','withdrawal') then raise exception 'Filtre type invalide.'; end if;
  if p_method is not null and p_method not in ('mvola','orange') then raise exception 'Filtre opérateur invalide.'; end if;

  select count(*) into v_total
  from public.cash_transactions ct
  join auth.users u on u.id = ct.user_id
  left join public.profiles p on p.user_id = ct.user_id
  where (p_status is null or ct.status = p_status)
    and (p_kind is null or ct.kind = p_kind)
    and (p_method is null or ct.method = p_method)
    and (p_from is null or ct.created_at >= p_from)
    and (p_to is null or ct.created_at < p_to)
    and (v_search is null or ct.reference ilike '%' || v_search || '%'
      or coalesce(u.email,p.email,'') ilike '%' || v_search || '%'
      or coalesce(p.full_name,'') ilike '%' || v_search || '%'
      or coalesce(ct.phone,'') ilike '%' || v_search || '%');

  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc), '[]'::jsonb)
    into v_items
  from (
    select ct.id, ct.reference, ct.kind, ct.method, ct.amount, ct.status,
           ct.admin_note, ct.phone, ct.account_name, ct.created_at,
           ct.reviewed_at as decided_at,
           coalesce(p.full_name, 'Utilisateur')::text as full_name,
           u.email::text as email
    from public.cash_transactions ct
    join auth.users u on u.id = ct.user_id
    left join public.profiles p on p.user_id = ct.user_id
    where (p_status is null or ct.status = p_status)
      and (p_kind is null or ct.kind = p_kind)
      and (p_method is null or ct.method = p_method)
      and (p_from is null or ct.created_at >= p_from)
      and (p_to is null or ct.created_at < p_to)
      and (v_search is null or ct.reference ilike '%' || v_search || '%'
        or coalesce(u.email,p.email,'') ilike '%' || v_search || '%'
        or coalesce(p.full_name,'') ilike '%' || v_search || '%'
        or coalesce(ct.phone,'') ilike '%' || v_search || '%')
    order by ct.created_at desc
    limit v_size offset (v_page - 1) * v_size
  ) q;

  return jsonb_build_object('total', v_total, 'items', v_items,
                            'page', v_page, 'pageSize', v_size);
end;
$function$;

create or replace function public.klsbet_admin_user_detail(p_user_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
declare v_result jsonb;
begin
  if not public.klsbet_cash_is_admin() then
    raise exception 'Accès réservé aux administrateurs.';
  end if;
  if p_user_id is null then raise exception 'Identifiant utilisateur invalide.'; end if;

  select jsonb_build_object(
    'user_id', p.user_id,
    'email', coalesce(u.email, p.email),
    'full_name', p.full_name,
    'role', p.role,
    'is_suspended', coalesce(p.is_suspended, false),
    'created_at', p.created_at,
    'last_sign_in_at', u.last_sign_in_at,
    'demo_balance', coalesce(dw.balance, 0),
    'cash_balance', coalesce(cw.balance, 0),
    'cash_transactions', (select count(*) from public.cash_transactions ct where ct.user_id = p.user_id),
    'cash_deposits', (select coalesce(sum(ct.amount),0) from public.cash_transactions ct where ct.user_id = p.user_id and ct.kind='deposit' and ct.status='approved'),
    'cash_withdrawals', (select coalesce(sum(ct.amount),0) from public.cash_transactions ct where ct.user_id = p.user_id and ct.kind='withdrawal' and ct.status='approved'),
    'recent_transactions', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]'::jsonb)
      from (
        select kind, amount, status, created_at
        from public.cash_transactions where user_id = p.user_id
        order by created_at desc limit 5
      ) t
    ),
    -- Aucun pari cash Aviator/JetX ne peut être déclaré ici : leurs tables ne sont pas présentes dans le schéma vérifié.
    'recent_bets', '[]'::jsonb
  ) into v_result
  from public.profiles p
  left join auth.users u on u.id = p.user_id
  left join public.demo_wallets dw on dw.user_id = p.user_id
  left join public.cash_wallets cw on cw.user_id = p.user_id
  where p.user_id = p_user_id;

  if v_result is null then raise exception 'Utilisateur introuvable.'; end if;
  return v_result;
end;
$function$;

create or replace function public.klsbet_admin_game_report()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $function$
begin
  if not public.klsbet_cash_is_admin() then
    raise exception 'Accès réservé aux administrateurs.';
  end if;
  -- Ne pas afficher des statistiques à zéro/inventées : aucune table de paris réels Aviator/JetX n'a été confirmée.
  raise exception 'Rapport des jeux indisponible : les tables de paris Aviator GM et JetX ne sont pas présentes dans le schéma vérifié.';
end;
$function$;

revoke all on function public.klsbet_admin_users_page(integer,integer,text) from public, anon;
revoke all on function public.klsbet_admin_finance_summary() from public, anon;
revoke all on function public.klsbet_admin_finance_report(integer,integer,text,text,text,text,timestamptz,timestamptz) from public, anon;
revoke all on function public.klsbet_admin_user_detail(uuid) from public, anon;
revoke all on function public.klsbet_admin_game_report() from public, anon;
grant execute on function public.klsbet_admin_users_page(integer,integer,text) to authenticated;
grant execute on function public.klsbet_admin_finance_summary() to authenticated;
grant execute on function public.klsbet_admin_finance_report(integer,integer,text,text,text,text,timestamptz,timestamptz) to authenticated;
grant execute on function public.klsbet_admin_user_detail(uuid) to authenticated;
grant execute on function public.klsbet_admin_game_report() to authenticated;

commit;
