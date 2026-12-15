-- KLSBET Admin Complete Add-ons
-- Ajouts en lecture seule : rapports, détails utilisateurs et pagination.
-- N'altère aucun solde, aucune mise, aucun résultat de jeu ni donnée utilisateur.

create or replace function public.klsbet_admin_finance_report(
  p_page integer default 1, p_page_size integer default 5,
  p_search text default null, p_status text default null,
  p_kind text default null, p_method text default null,
  p_from timestamptz default null, p_to timestamptz default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_page integer := greatest(coalesce(p_page,1),1);
  v_size integer := least(greatest(coalesce(p_page_size,5),1),50);
  v_total bigint; v_rows jsonb;
begin
  if not exists(select 1 from public.profiles where user_id=auth.uid() and role='admin' and coalesce(is_suspended,false)=false) then
    raise exception 'Accès administrateur refusé.' using errcode='42501';
  end if;
  select count(*) into v_total
  from public.cash_transactions t
  left join public.profiles p on p.user_id=t.user_id
  left join auth.users u on u.id=t.user_id
  where (p_search is null or t.reference ilike '%'||p_search||'%' or coalesce(p.full_name,'') ilike '%'||p_search||'%' or coalesce(u.email,'') ilike '%'||p_search||'%' or coalesce(t.phone,'') ilike '%'||p_search||'%')
    and (p_status is null or t.status=p_status)
    and (p_kind is null or t.kind=p_kind)
    and (p_method is null or t.method=p_method)
    and (p_from is null or t.created_at>=p_from)
    and (p_to is null or t.created_at<p_to);
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc),'[]'::jsonb) into v_rows
  from (
    select t.id,t.reference,t.kind,t.method,t.amount,t.status,t.phone,t.account_name,t.admin_note,t.created_at,t.decided_at,
           p.full_name,u.email
    from public.cash_transactions t
    left join public.profiles p on p.user_id=t.user_id
    left join auth.users u on u.id=t.user_id
    where (p_search is null or t.reference ilike '%'||p_search||'%' or coalesce(p.full_name,'') ilike '%'||p_search||'%' or coalesce(u.email,'') ilike '%'||p_search||'%' or coalesce(t.phone,'') ilike '%'||p_search||'%')
      and (p_status is null or t.status=p_status)
      and (p_kind is null or t.kind=p_kind)
      and (p_method is null or t.method=p_method)
      and (p_from is null or t.created_at>=p_from)
      and (p_to is null or t.created_at<p_to)
    order by t.created_at desc offset (v_page-1)*v_size limit v_size
  ) q;
  return jsonb_build_object('total',v_total,'page',v_page,'pageSize',v_size,'items',v_rows);
end; $$;

create or replace function public.klsbet_admin_finance_summary()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_trend jsonb;
begin
  if not exists(select 1 from public.profiles where user_id=auth.uid() and role='admin' and coalesce(is_suspended,false)=false) then
    raise exception 'Accès administrateur refusé.' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('label',to_char(day_value,'DD/MM'),'count',tx_count) order by day_value),'[]'::jsonb)
    into v_trend
  from (
    select days.day_value::date as day_value, count(t.id)::integer as tx_count
    from generate_series(current_date-6,current_date,interval '1 day') as days(day_value)
    left join public.cash_transactions t on t.created_at>=days.day_value and t.created_at<days.day_value+interval '1 day'
    group by days.day_value
  ) trend;
  select jsonb_build_object(
    'depositTotal',coalesce(sum(amount) filter(where kind='deposit' and status='approved'),0),
    'withdrawalTotal',coalesce(sum(amount) filter(where kind='withdrawal' and status='approved'),0),
    'pendingCount',count(*) filter(where status='pending'),
    'approvedCount',count(*) filter(where status='approved'),
    'rejectedCount',count(*) filter(where status='rejected'),
    'transactionCount',count(*),
    'todayCount',count(*) filter(where created_at>=date_trunc('day',now())),
    'todayAmount',coalesce(sum(amount) filter(where created_at>=date_trunc('day',now()) and status='approved'),0),
    'weekApprovedAmount',coalesce(sum(amount) filter(where created_at>=date_trunc('week',now()) and status='approved'),0),
    'monthApprovedAmount',coalesce(sum(amount) filter(where created_at>=date_trunc('month',now()) and status='approved'),0),
    'dailyTrend',v_trend
  ) into v from public.cash_transactions;
  return v;
end; $$;

create or replace function public.klsbet_admin_game_report()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_demo jsonb := '{}'::jsonb; v_aviator jsonb := '{}'::jsonb; v_jetx jsonb := '{}'::jsonb;
begin
  if not exists(select 1 from public.profiles where user_id=auth.uid() and role='admin' and coalesce(is_suspended,false)=false) then
    raise exception 'Accès administrateur refusé.' using errcode='42501';
  end if;
  if to_regclass('public.demo_bets') is not null then
    execute 'select jsonb_build_object(''bets'',count(*),''stake'',coalesce(sum(stake),0),''payout'',coalesce(sum(payout),0),''wins'',count(*) filter(where status=''WON''),''losses'',count(*) filter(where status=''LOST'')) from public.demo_bets' into v_demo;
  end if;
  if to_regclass('public.klsbet_aviator_bets') is not null then
    execute 'select jsonb_build_object(''bets'',count(*),''stake'',coalesce(sum(stake),0),''payout'',coalesce(sum(payout),0),''wins'',count(*) filter(where status=''cashed_out''),''losses'',count(*) filter(where status=''lost'')) from public.klsbet_aviator_bets' into v_aviator;
  end if;
  if to_regclass('public.klsbet_jetx_bets') is not null then
    execute 'select jsonb_build_object(''bets'',count(*),''stake'',coalesce(sum(stake),0),''payout'',coalesce(sum(payout),0),''wins'',count(*) filter(where status=''cashed_out''),''losses'',count(*) filter(where status=''lost'')) from public.klsbet_jetx_bets' into v_jetx;
  end if;
  return jsonb_build_object('demo',v_demo,'aviator',v_aviator,'jetx',v_jetx,'note','Statistiques calculées depuis les tables de paris existantes.');
end; $$;

create or replace function public.klsbet_admin_user_detail(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb; v_bets jsonb := '[]'::jsonb;
begin
  if not exists(select 1 from public.profiles where user_id=auth.uid() and role='admin' and coalesce(is_suspended,false)=false) then
    raise exception 'Accès administrateur refusé.' using errcode='42501';
  end if;
  if p_user_id is null then raise exception 'Identifiant utilisateur manquant.'; end if;
  if to_regclass('public.klsbet_jetx_bets') is not null and to_regclass('public.klsbet_aviator_bets') is not null then
    execute 'select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),''[]''::jsonb) from (select ''JetX'' as game,stake,payout,status,created_at from public.klsbet_jetx_bets where user_id=$1 union all select ''Aviator GM'' as game,stake,payout,status,created_at from public.klsbet_aviator_bets where user_id=$1 order by created_at desc limit 5) x'
      into v_bets using p_user_id;
  elsif to_regclass('public.klsbet_jetx_bets') is not null then
    execute 'select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),''[]''::jsonb) from (select ''JetX'' as game,stake,payout,status,created_at from public.klsbet_jetx_bets where user_id=$1 order by created_at desc limit 5) x' into v_bets using p_user_id;
  elsif to_regclass('public.klsbet_aviator_bets') is not null then
    execute 'select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc),''[]''::jsonb) from (select ''Aviator GM'' as game,stake,payout,status,created_at from public.klsbet_aviator_bets where user_id=$1 order by created_at desc limit 5) x' into v_bets using p_user_id;
  end if;
  select jsonb_build_object(
    'user_id',p.user_id,'email',u.email,'full_name',p.full_name,'role',p.role,'is_suspended',coalesce(p.is_suspended,false),
    'created_at',p.created_at,'last_sign_in_at',u.last_sign_in_at,
    'demo_balance',coalesce(dw.balance,0),'cash_balance',coalesce(cw.balance,0),
    'cash_transactions',(select count(*) from public.cash_transactions ct where ct.user_id=p.user_id),
    'cash_deposits',(select coalesce(sum(amount),0) from public.cash_transactions ct where ct.user_id=p.user_id and kind='deposit' and status='approved'),
    'cash_withdrawals',(select coalesce(sum(amount),0) from public.cash_transactions ct where ct.user_id=p.user_id and kind='withdrawal' and status='approved'),
    'recent_transactions',(select coalesce(jsonb_agg(jsonb_build_object('kind',ct.kind,'amount',ct.amount,'status',ct.status,'created_at',ct.created_at) order by ct.created_at desc),'[]'::jsonb) from (select * from public.cash_transactions where user_id=p.user_id order by created_at desc limit 5) ct),
    'recent_bets',v_bets
  ) into v
  from public.profiles p join auth.users u on u.id=p.user_id
  left join public.demo_wallets dw on dw.user_id=p.user_id
  left join public.cash_wallets cw on cw.user_id=p.user_id
  where p.user_id=p_user_id;
  if v is null then raise exception 'Utilisateur introuvable.'; end if;
  return v;
end; $$;

create or replace function public.klsbet_admin_users_page(p_page integer default 1,p_page_size integer default 5,p_search text default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_page integer:=greatest(coalesce(p_page,1),1); v_size integer:=least(greatest(coalesce(p_page_size,5),1),50); v_total bigint; v_rows jsonb;
begin
  if not exists(select 1 from public.profiles where user_id=auth.uid() and role='admin' and coalesce(is_suspended,false)=false) then
    raise exception 'Accès administrateur refusé.' using errcode='42501';
  end if;
  select count(*) into v_total from public.profiles p
  where p_search is null or coalesce(p.email,'') ilike '%'||p_search||'%' or coalesce(p.full_name,'') ilike '%'||p_search||'%';
  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc),'[]'::jsonb) into v_rows
  from (
    select p.user_id,p.email,p.full_name,p.role,coalesce(p.is_suspended,false) as is_suspended,p.created_at,coalesce(w.balance,0) as balance
    from public.profiles p left join public.demo_wallets w on w.user_id=p.user_id
    where p_search is null or coalesce(p.email,'') ilike '%'||p_search||'%' or coalesce(p.full_name,'') ilike '%'||p_search||'%'
    order by p.created_at desc offset (v_page-1)*v_size limit v_size
  ) q;
  return jsonb_build_object('totalCount',v_total,'page',v_page,'pageSize',v_size,'users',v_rows);
end; $$;

revoke all on function public.klsbet_admin_finance_report(integer,integer,text,text,text,text,timestamptz,timestamptz) from public,anon;
revoke all on function public.klsbet_admin_finance_summary() from public,anon;
revoke all on function public.klsbet_admin_game_report() from public,anon;
revoke all on function public.klsbet_admin_user_detail(uuid) from public,anon;
revoke all on function public.klsbet_admin_users_page(integer,integer,text) from public,anon;
grant execute on function public.klsbet_admin_finance_report(integer,integer,text,text,text,text,timestamptz,timestamptz) to authenticated;
grant execute on function public.klsbet_admin_finance_summary() to authenticated;
grant execute on function public.klsbet_admin_game_report() to authenticated;
grant execute on function public.klsbet_admin_user_detail(uuid) to authenticated;
grant execute on function public.klsbet_admin_users_page(integer,integer,text) to authenticated;
