-- KLSBET: activité réelle des joueurs + plafond de paiement individuel par tour.
-- Le plafond de 25 000 000 MGA s'applique au cumul des paiements d'un même compte
-- sur un même tour, séparément pour Aviator GM et JetX.
-- Aucun joueur, pari, solde ou résultat fictif n'est créé.

begin;

-- Patch ciblé des fonctions cashout existantes : conserve leur calcul de coefficient
-- et leur logique de validation, mais plafonne le cumul versé au même joueur/tour.
do $patch$
declare
  v_def text;
  v_sig text;
begin
  v_sig := 'public.klsbet_aviator_cashout(uuid)';
  if to_regprocedure(v_sig) is null then
    raise exception 'Fonction manquante: %', v_sig;
  end if;
  select pg_get_functiondef(to_regprocedure(v_sig)) into v_def;
  if position('25000000' in v_def) = 0 then
    if position('v_pay := floor(v_bet.stake*v_mult);' in v_def) = 0 then
      raise exception 'Calcul de paiement Aviator inattendu; aucune modification effectuée.';
    end if;
    if position('v_remaining bigint' in v_def) = 0 then
      v_def := replace(v_def, 'v_balance bigint;', 'v_balance bigint; v_remaining bigint; v_raw_pay bigint;');
    end if;
    v_def := replace(v_def,
      'v_pay := floor(v_bet.stake*v_mult);',
      'v_raw_pay := floor(v_bet.stake*v_mult);' || E'\n' ||
      ' select greatest(0,25000000-coalesce(sum(payout),0)) into v_remaining' || E'\n' ||
      ' from public.klsbet_aviator_bets where round_id=v_bet.round_id and user_id=v_uid and status=''cashed_out'';' || E'\n' ||
      ' v_pay := least(v_raw_pay,v_remaining);');
    v_def := replace(v_def,
      '''payout'',v_pay,''multiplier'',v_mult,''balance'',v_balance,''bet_id'',v_bet.id',
      '''payout'',v_pay,''multiplier'',v_mult,''balance'',v_balance,''bet_id'',v_bet.id,''payout_capped'',(v_pay<v_raw_pay),''payout_limit'',25000000');
    execute v_def;
  end if;

  v_sig := 'public.klsbet_jetx_cashout(uuid,numeric)';
  if to_regprocedure(v_sig) is null then
    raise exception 'Fonction manquante: %', v_sig;
  end if;
  select pg_get_functiondef(to_regprocedure(v_sig)) into v_def;
  if position('25000000' in v_def) = 0 then
    if position('pay:=floor(b.stake*m);' in v_def) > 0 then
      if position('remaining bigint' in v_def) = 0 then
        v_def := replace(v_def, 'bal bigint;', 'bal bigint; remaining bigint; raw_pay bigint;');
      end if;
      v_def := replace(v_def,
        'pay:=floor(b.stake*m);',
        'raw_pay:=floor(b.stake*m);' || E'\n' ||
        ' select greatest(0,25000000-coalesce(sum(payout),0)) into remaining' || E'\n' ||
        ' from public.klsbet_jetx_bets where round_id=b.round_id and user_id=u and status=''cashed_out'';' || E'\n' ||
        ' pay:=least(raw_pay,remaining);');
      v_def := replace(v_def,
        '''payout'',pay,''multiplier'',m,''balance'',bal,''betId'',b.id',
        '''payout'',pay,''multiplier'',m,''balance'',bal,''betId'',b.id,''payout_capped'',(pay<raw_pay),''payout_limit'',25000000');
    elsif position('v_payout := floor(v_bet.stake*v_multiplier);' in v_def) > 0 then
      if position('v_remaining bigint' in v_def) = 0 then
        v_def := replace(v_def, 'v_balance bigint;', 'v_balance bigint; v_remaining bigint; v_raw_pay bigint;');
      end if;
      v_def := replace(v_def,
        'v_payout := floor(v_bet.stake*v_multiplier);',
        'v_raw_pay := floor(v_bet.stake*v_multiplier);' || E'\n' ||
        ' select greatest(0,25000000-coalesce(sum(payout),0)) into v_remaining' || E'\n' ||
        ' from public.klsbet_jetx_bets where round_id=v_bet.round_id and user_id=v_user and status=''cashed_out'';' || E'\n' ||
        ' v_payout := least(v_raw_pay,v_remaining);');
      v_def := replace(v_def,
        '''payout'',v_payout,''multiplier'',v_multiplier,''balance'',v_balance,''betId'',v_bet.id',
        '''payout'',v_payout,''multiplier'',v_multiplier,''balance'',v_balance,''betId'',v_bet.id,''payout_capped'',(v_payout<v_raw_pay),''payout_limit'',25000000');
    else
      raise exception 'Calcul de paiement JetX inattendu; aucune modification effectuée.';
    end if;
    execute v_def;
  end if;
end;
$patch$;

-- Statistiques Aviator: joueurs actifs / participants totaux et gains réellement versés.
create or replace function public.klsbet_aviator_round_stats(p_round_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  select jsonb_build_object(
    'participants', count(distinct user_id),
    'active_participants', count(distinct user_id) filter (where status='active'),
    'total_stake', coalesce(sum(stake),0),
    'total_payout', coalesce(sum(payout) filter (where status='cashed_out'),0),
    'cashouts', count(*) filter (where status='cashed_out'),
    'active_bets', count(*) filter (where status='active'),
    'payout_limit', 25000000
  ) into v_result
  from public.klsbet_aviator_bets where round_id=p_round_id;
  return v_result;
end; $$;
revoke all on function public.klsbet_aviator_round_stats(uuid) from public,anon;
grant execute on function public.klsbet_aviator_round_stats(uuid) to authenticated;

-- Toutes les lignes sont des paris réellement enregistrés. top contient les 10 mises
-- les plus élevées du tour; current permet pagination côté interface.
create or replace function public.klsbet_aviator_public_history(p_round_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_previous uuid;
  v_current jsonb;
  v_prev jsonb;
  v_top jsonb;
  v_history jsonb;
  v_participants integer;
  v_active integer;
  v_total_payout bigint;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  select id into v_previous
    from public.klsbet_aviator_rounds
   where round_no < (select round_no from public.klsbet_aviator_rounds where id=p_round_id)
   order by round_no desc limit 1;

  select coalesce(jsonb_agg(x.rowdata order by x.created_at desc),'[]'::jsonb)
    into v_current
    from (
      select b.created_at,
        jsonb_build_object(
          'id',left(replace(b.user_id::text,'-',''),2)||'********'||right(replace(b.user_id::text,'-',''),2),
          'stake',b.stake,'payout',b.payout,'multiplier',b.cashout_multiplier,'status',b.status
        ) rowdata
      from public.klsbet_aviator_bets b where b.round_id=p_round_id
    ) x;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id',left(replace(b.user_id::text,'-',''),2)||'********'||right(replace(b.user_id::text,'-',''),2),
      'stake',b.stake,'payout',b.payout,'multiplier',b.cashout_multiplier,'status',b.status
    ) order by b.created_at desc),'[]'::jsonb)
    into v_prev from public.klsbet_aviator_bets b where b.round_id=v_previous;

  select coalesce(jsonb_agg(q.item order by q.stake desc,q.created_at desc),'[]'::jsonb)
    into v_top from (
      select jsonb_build_object(
        'id',left(replace(b.user_id::text,'-',''),2)||'********'||right(replace(b.user_id::text,'-',''),2),
        'stake',b.stake,'payout',b.payout,'multiplier',b.cashout_multiplier,'status',b.status
      ) item,b.stake,b.created_at
      from public.klsbet_aviator_bets b where b.round_id=p_round_id
      order by b.stake desc,b.created_at desc limit 10
    ) q;

  select coalesce(jsonb_agg(q.item order by q.settled_at desc),'[]'::jsonb)
    into v_history from (
      select jsonb_build_object(
        'round_no',r.round_no,
        'id',left(replace(b.user_id::text,'-',''),2)||'********'||right(replace(b.user_id::text,'-',''),2),
        'stake',b.stake,'payout',b.payout,'multiplier',b.cashout_multiplier
      ) item,b.settled_at
      from public.klsbet_aviator_bets b
      join public.klsbet_aviator_rounds r on r.id=b.round_id
      where b.status='cashed_out' order by b.settled_at desc limit 30
    ) q;

  select count(distinct user_id),
         count(distinct user_id) filter(where status='active'),
         coalesce(sum(payout) filter(where status='cashed_out'),0)
    into v_participants,v_active,v_total_payout
    from public.klsbet_aviator_bets where round_id=p_round_id;

  return jsonb_build_object(
    'current',v_current,'previous',v_prev,'top',v_top,'history',v_history,
    'participants',v_participants,'active_participants',v_active,
    'total_payout',v_total_payout,'payout_limit',25000000
  );
end; $$;
revoke all on function public.klsbet_aviator_public_history(uuid) from public,anon;
grant execute on function public.klsbet_aviator_public_history(uuid) to authenticated;

-- JetX activité publique: comptes et paiements réels du tour courant.
create or replace function public.klsbet_jetx_activity()
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_round_id uuid; v_total integer; v_active integer; v_payout bigint;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  select id into v_round_id from public.klsbet_jetx_rounds
   where status in ('waiting','flying') order by round_no desc limit 1;
  if v_round_id is null then
    return jsonb_build_object('participants',0,'active_players',0,'total_payout',0,'payout_limit',25000000);
  end if;
  select count(distinct user_id),
         count(distinct user_id) filter(where status='active'),
         coalesce(sum(payout) filter(where status='cashed_out'),0)
    into v_total,v_active,v_payout
    from public.klsbet_jetx_bets where round_id=v_round_id;
  return jsonb_build_object('participants',v_total,'active_players',v_active,
    'total_payout',v_payout,'payout_limit',25000000,'round_id',v_round_id);
end; $$;
revoke all on function public.klsbet_jetx_activity() from public,anon;
grant execute on function public.klsbet_jetx_activity() to authenticated;

-- JetX: toutes les mises du tour sélectionné, triées par montant pour l'onglet Haut.
create or replace function public.klsbet_jetx_bets(p_filter text default 'all')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_round_id uuid;
  v_rows jsonb;
  v_filter text := coalesce(p_filter,'all');
begin
  if v_user is null then raise exception 'Connexion requise.'; end if;
  if v_filter not in ('all','previous','top') then v_filter:='all'; end if;
  if v_filter='previous' then
    select id into v_round_id from public.klsbet_jetx_rounds where status='crashed' order by round_no desc limit 1;
  else
    select id into v_round_id from public.klsbet_jetx_rounds where status in ('waiting','flying','crashed') order by round_no desc limit 1;
  end if;
  if v_round_id is null then return '[]'::jsonb; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',q.id,
    'player',coalesce(nullif(q.full_name,''),'Joueur-'||substr(replace(q.user_id::text,'-',''),1,6)),
    'stake',q.stake,'status',q.status,'payout',q.payout,
    'multiplier',q.cashout_multiplier,'round',q.round_no,'createdAt',q.created_at
  ) order by case when v_filter='top' then q.stake end desc nulls last,q.created_at desc),'[]'::jsonb)
  into v_rows
  from (
    select b.*,r.round_no,p.full_name
      from public.klsbet_jetx_bets b
      join public.klsbet_jetx_rounds r on r.id=b.round_id
      left join public.profiles p on p.user_id=b.user_id
     where b.round_id=v_round_id
     order by case when v_filter='top' then b.stake end desc nulls last,b.created_at desc
     limit 500
  ) q;
  return v_rows;
end; $$;
revoke all on function public.klsbet_jetx_bets(text) from public,anon;
grant execute on function public.klsbet_jetx_bets(text) to authenticated;

commit;
