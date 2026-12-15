-- Aviator GM : limites de mise et statistiques partagées.
-- À exécuter dans Supabase SQL Editor après les migrations Aviator précédentes.
alter table public.klsbet_aviator_bets
  drop constraint if exists klsbet_aviator_bets_stake_check;
alter table public.klsbet_aviator_bets
  add constraint klsbet_aviator_bets_stake_check check (stake between 400 and 500000);

create or replace function public.klsbet_aviator_place_bet(p_slot text,p_stake bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_round public.klsbet_aviator_rounds; v_balance bigint; v_bet public.klsbet_aviator_bets;
begin
 if v_uid is null then raise exception 'Connexion requise.'; end if;
 if not exists(select 1 from public.profiles where user_id=v_uid and is_suspended=false) then raise exception 'Compte suspendu ou profil introuvable.'; end if;
 if p_slot not in ('one','two') or p_stake is null or p_stake < 400 or p_stake > 500000 then raise exception 'Mise invalide (400 à 500 000 MGA).'; end if;
 perform pg_advisory_xact_lock(hashtext('klsbet-aviator-global-round'));
 select * into v_round from public.klsbet_aviator_rounds order by round_no desc limit 1 for update;
 if not found or v_round.status <> 'waiting' or clock_timestamp() >= v_round.starts_at then raise exception 'Les mises sont fermées pour ce tour.'; end if;
 if exists(select 1 from public.klsbet_aviator_bets where round_id=v_round.id and user_id=v_uid and slot=p_slot) then raise exception 'Une mise existe déjà pour cet emplacement.'; end if;
 select balance into v_balance from public.cash_wallets where user_id=v_uid for update;
 if coalesce(v_balance,0) < p_stake then raise exception 'Solde insuffisant. Faites un dépôt puis attendez sa validation.'; end if;
 update public.cash_wallets set balance=balance-p_stake,updated_at=now() where user_id=v_uid;
 insert into public.klsbet_aviator_bets(round_id,user_id,slot,stake) values(v_round.id,v_uid,p_slot,p_stake) returning * into v_bet;
 return jsonb_build_object('id',v_bet.id,'slot',v_bet.slot,'stake',v_bet.stake,'balance',v_balance-p_stake,'status',v_bet.status);
end; $$;
revoke all on function public.klsbet_aviator_place_bet(text,bigint) from public,anon;
grant execute on function public.klsbet_aviator_place_bet(text,bigint) to authenticated;

create or replace function public.klsbet_aviator_round_stats(p_round_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb;
begin
 if auth.uid() is null then raise exception 'Connexion requise.'; end if;
 select jsonb_build_object(
   'participants',count(distinct user_id),
   'total_stake',coalesce(sum(stake),0),
   'total_payout',coalesce(sum(payout) filter(where status='cashed_out'),0),
   'cashouts',count(*) filter(where status='cashed_out'),
   'active_bets',count(*) filter(where status='active')
 ) into v_result from public.klsbet_aviator_bets where round_id=p_round_id;
 return v_result;
end; $$;
revoke all on function public.klsbet_aviator_round_stats(uuid) from public,anon;
grant execute on function public.klsbet_aviator_round_stats(uuid) to authenticated;

create or replace function public.klsbet_aviator_public_history(p_round_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_previous uuid; v_current jsonb; v_prev jsonb; v_top jsonb; v_history jsonb; v_count integer;
begin
 if auth.uid() is null then raise exception 'Connexion requise.'; end if;
 select id into v_previous from public.klsbet_aviator_rounds where round_no < (select round_no from public.klsbet_aviator_rounds where id=p_round_id) order by round_no desc limit 1;
 select coalesce(jsonb_agg(x.rowdata order by x.created_at desc),'[]'::jsonb),count(distinct x.user_id)
 into v_current,v_count from (
   select b.user_id,b.created_at,jsonb_build_object('id',left(replace(b.user_id::text,'-',''),2)||'********'||right(replace(b.user_id::text,'-',''),2),'stake',b.stake,'payout',b.payout,'multiplier',b.cashout_multiplier,'status',b.status) rowdata
   from public.klsbet_aviator_bets b where b.round_id=p_round_id
 ) x;
 select coalesce(jsonb_agg(jsonb_build_object('id',left(replace(b.user_id::text,'-',''),2)||'********'||right(replace(b.user_id::text,'-',''),2),'stake',b.stake,'payout',b.payout,'multiplier',b.cashout_multiplier,'status',b.status) order by b.created_at desc),'[]'::jsonb)
 into v_prev from public.klsbet_aviator_bets b where b.round_id=v_previous;
 select to_jsonb(t) into v_top from (
   select left(replace(b.user_id::text,'-',''),2)||'********'||right(replace(b.user_id::text,'-',''),2) as id,b.stake,b.payout,b.cashout_multiplier as multiplier,b.status
   from public.klsbet_aviator_bets b where b.round_id=p_round_id and b.status='cashed_out' order by b.payout desc,b.settled_at desc limit 1
 ) t;
 select coalesce(jsonb_agg(q.item order by q.settled_at desc),'[]'::jsonb) into v_history from (
   select jsonb_build_object('round_no',r.round_no,'id',left(replace(b.user_id::text,'-',''),2)||'********'||right(replace(b.user_id::text,'-',''),2),'stake',b.stake,'payout',b.payout,'multiplier',b.cashout_multiplier) item,b.settled_at
   from public.klsbet_aviator_bets b join public.klsbet_aviator_rounds r on r.id=b.round_id where b.status='cashed_out' order by b.settled_at desc limit 30
 ) q;
 return jsonb_build_object('current',v_current,'previous',v_prev,'top',v_top,'history',v_history,'participants',v_count);
end; $$;
revoke all on function public.klsbet_aviator_public_history(uuid) from public,anon;
grant execute on function public.klsbet_aviator_public_history(uuid) to authenticated;

-- Moteur autonome : fait avancer les tours même sans joueur connecté.
-- pg_cron doit être disponible/activé dans le projet Supabase.
create or replace function public.klsbet_aviator_tick()
returns void language plpgsql security definer set search_path = '' as $$
declare v_round public.klsbet_aviator_rounds; v_now timestamptz := clock_timestamp();
begin
 perform pg_advisory_xact_lock(hashtext('klsbet-aviator-global-round'));
 select * into v_round from public.klsbet_aviator_rounds order by round_no desc limit 1 for update;
 if not found or (v_round.status='crashed' and v_now > v_round.crashed_at + interval '3 seconds') then
   insert into public.klsbet_aviator_rounds(starts_at,crash_at,status)
   values(v_now + interval '5 seconds',greatest(1.01,least(1000,floor((0.99/(1-random()))*100)/100)),'waiting')
   returning * into v_round;
 end if;
 if v_round.status<>'crashed' and v_now >= v_round.starts_at + make_interval(secs => ln(v_round.crash_at::double precision)/0.115) then
   update public.klsbet_aviator_rounds set status='crashed',crashed_at=v_now where id=v_round.id returning * into v_round;
   update public.klsbet_aviator_bets set status='lost',settled_at=v_now where round_id=v_round.id and status='active';
 end if;
 if v_round.status='waiting' and v_now >= v_round.starts_at then
   update public.klsbet_aviator_rounds set status='flying' where id=v_round.id;
 end if;
end; $$;
revoke all on function public.klsbet_aviator_tick() from public,anon,authenticated;

do $$
begin
  create extension if not exists pg_cron;
  if not exists(select 1 from cron.job where jobname='klsbet-aviator-autonomous-tick') then
    perform cron.schedule('klsbet-aviator-autonomous-tick','1 second','select public.klsbet_aviator_tick();');
  end if;
exception when others then
  raise notice 'Aviator cron non installé : activez pg_cron dans Supabase puis planifiez klsbet_aviator_tick() chaque seconde. Détail: %', sqlerrm;
end;
$$;
