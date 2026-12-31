-- BASE DE TEST UNIQUEMENT. Tout est annulé par le rollback final.
-- Remplacez l'UUID par un compte de test ayant un profil et un portefeuille.
begin;
do $t$
declare
  u uuid := 'a435d88c-da5a-4572-b173-7138bec6c3a9';
  r uuid; b jsonb; res jsonb; s1 bigint; s2 bigint;
begin
  perform set_config('request.jwt.claims', json_build_object('sub',u,'role','authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', u::text, true);
  update public.cash_wallets set balance=100000 where user_id=u;
  assert found, 'Portefeuille de test introuvable';
  update public.madbet_game_controls set is_active=true where game_key='protex';
  update public.madbet_v30_shared_rounds set phase='finished' where game='protex' and phase<>'finished';
  insert into public.madbet_v30_shared_rounds(game,round_no,seed,seed_hash,crash_multiplier,betting_ends_at,phase)
  select 'protex',coalesce(max(round_no),0)+1,'test','test',100,clock_timestamp()+interval '1 minute','betting'
  from public.madbet_v30_shared_rounds where game='protex' returning id into r;

  -- 1. la mise débite une seule fois
  b := public.madbet_v30_place_bet('protex',1::smallint,1000);
  select balance into s1 from public.cash_wallets where user_id=u;
  assert s1=99000, 'débit incorrect';
  begin
    perform public.madbet_v30_place_bet('protex',1::smallint,1000);
    raise exception 'DOUBLE_MISE';
  exception when others then assert sqlerrm<>'DOUBLE_MISE', 'double mise acceptée';
  end;

  -- 2. le cashout crédite une seule fois
  update public.madbet_v30_shared_rounds set phase='running', started_at=clock_timestamp()-interval '2 seconds' where id=r;
  res := public.madbet_v33_cashout((b->>'bet_id')::uuid);
  select balance into s2 from public.cash_wallets where user_id=u;
  assert s2 = s1 + (res->>'payout')::bigint and s2 > s1, 'crédit incorrect';
  begin
    perform public.madbet_v33_cashout((b->>'bet_id')::uuid);
  exception when others then null;
  end;
  assert (select balance from public.cash_wallets where user_id=u)=s2, 'double paiement';

  -- 3. après le crash : mise perdue, rien n'est crédité
  update public.madbet_v30_shared_rounds set phase='betting', started_at=null where id=r;
  b := public.madbet_v30_place_bet('protex',2::smallint,1000);
  update public.madbet_v30_shared_rounds set phase='running', crash_multiplier=2,
    started_at=clock_timestamp()-interval '1 hour' where id=r;
  select balance into s1 from public.cash_wallets where user_id=u;
  res := public.madbet_v33_cashout((b->>'bet_id')::uuid);
  assert (res->>'lost')::boolean, 'cashout accepté après le crash';
  assert (select balance from public.cash_wallets where user_id=u)=s1, 'solde modifié';
  raise notice 'TOUS LES TESTS SONT PASSÉS';
end $t$;
rollback;
