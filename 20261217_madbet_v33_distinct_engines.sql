-- MadBet v2.4.33 — progression distincte par jeu, même tour partagé.
-- Additif : conserve les tables v2.4.30 et les RPC de placement de mise.
-- Ne modifie ni Auth, ni dépôt/retrait, ni le schéma du portefeuille, ni JetAv/AviaD.
begin;

create or replace function public.madbet_v33_multiplier(p_game text, p_elapsed numeric)
returns numeric
language plpgsql immutable security definer set search_path=''
as $f$
declare t numeric:=greatest(0,coalesce(p_elapsed,0)); v numeric;
begin
  if p_game='skyme' then
    v:=exp(0.105::numeric*t);                         -- montée aérienne
  elsif p_game='oriz' then
    v:=1 + 0.055::numeric*t + 0.018::numeric*t*t;    -- accélération orbitale
  elsif p_game='protex' then
    v:=exp(0.065::numeric*t + 0.004::numeric*t*t);   -- poussée adaptative
  elsif p_game='splix' then
    v:=1 + 0.075::numeric*t + 0.020::numeric*t*t
       + 0.012::numeric*(1-cos((pi()*t::double precision/1.5)::double precision)::numeric);          -- portails / paliers
  else
    raise exception 'Jeu invalide.';
  end if;
  return greatest(1.00,least(1000.00,floor(v*100)/100));
end;$f$;

-- Inversion numérique commune : permet au serveur de trouver le temps exact
-- auquel le multiplicateur secret du tour est atteint, quel que soit le modèle.
create or replace function public.madbet_v33_crash_elapsed(p_game text,p_crash numeric)
returns numeric
language plpgsql immutable security definer set search_path=''
as $f$
declare lo numeric:=0; hi numeric:=1200; mid numeric; i integer;
begin
  if p_game not in ('skyme','oriz','protex','splix') then raise exception 'Jeu invalide.'; end if;
  if p_crash<=1 then return 0; end if;
  for i in 1..48 loop
    mid:=(lo+hi)/2;
    if public.madbet_v33_multiplier(p_game,mid)>=p_crash then hi:=mid; else lo:=mid; end if;
  end loop;
  return hi;
end;$f$;

create or replace function public.madbet_v33_state(p_game text)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare
 v_uid uuid:=auth.uid(); v_r public.madbet_v30_shared_rounds%rowtype;
 v_now timestamptz:=clock_timestamp(); v_mult numeric(12,2);
 v_own jsonb; v_feed jsonb; v_hist jsonb; v_crash_at timestamptz;
begin
 if v_uid is null then raise exception 'Authentification requise.'; end if;
 if p_game not in ('skyme','oriz','protex','splix') then raise exception 'Jeu invalide.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('madbet-v30-round:'||p_game,0));
 select * into v_r from public.madbet_v30_shared_rounds
  where game=p_game and phase in ('betting','running','crashed')
  order by round_no desc limit 1 for update;
 if not found then
   insert into public.madbet_v30_shared_rounds(game,round_no,seed,seed_hash,crash_multiplier,betting_ends_at)
   select p_game,coalesce(max(round_no),0)+1,encode(extensions.gen_random_bytes(32),'hex'),'',1,v_now+interval '8 seconds'
   from public.madbet_v30_shared_rounds where game=p_game returning * into v_r;
   update public.madbet_v30_shared_rounds set
     seed_hash=encode(extensions.digest(convert_to(v_r.seed,'UTF8'),'sha256'),'hex'),
     crash_multiplier=public.madbet_v30_crash_point(v_r.seed)
   where id=v_r.id returning * into v_r;
 end if;
 if v_r.phase='betting' and v_now>=v_r.betting_ends_at then
   update public.madbet_v30_shared_rounds set phase='running',started_at=v_r.betting_ends_at
   where id=v_r.id returning * into v_r;
 end if;
 if v_r.phase='running' then
   v_crash_at:=v_r.started_at+public.madbet_v33_crash_elapsed(p_game,v_r.crash_multiplier)::double precision*interval '1 second';
   if v_now>=v_crash_at then
     update public.madbet_v30_shared_rounds set phase='crashed',crashed_at=v_crash_at
      where id=v_r.id returning * into v_r;
     update public.madbet_v30_shared_bets set status='lost'
      where round_id=v_r.id and status='pending';
   end if;
 end if;
 if v_r.phase='crashed' and v_now>=v_r.crashed_at+interval '5 seconds' then
   update public.madbet_v30_shared_rounds set phase='finished',finished_at=v_now where id=v_r.id;
   insert into public.madbet_v30_shared_rounds(game,round_no,seed,seed_hash,crash_multiplier,betting_ends_at)
   select p_game,coalesce(max(round_no),0)+1,encode(extensions.gen_random_bytes(32),'hex'),'',1,v_now+interval '8 seconds'
   from public.madbet_v30_shared_rounds where game=p_game returning * into v_r;
   update public.madbet_v30_shared_rounds set
     seed_hash=encode(extensions.digest(convert_to(v_r.seed,'UTF8'),'sha256'),'hex'),
     crash_multiplier=public.madbet_v30_crash_point(v_r.seed)
   where id=v_r.id returning * into v_r;
 end if;
 if v_r.phase='running' then
   v_mult:=least(v_r.crash_multiplier,public.madbet_v33_multiplier(p_game,extract(epoch from (v_now-v_r.started_at))));
 else v_mult:=1.00; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'slot',b.slot,'stake',b.stake,'status',b.status,
   'cashout_multiplier',b.cashout_multiplier,'payout',b.payout) order by b.slot),'[]'::jsonb)
 into v_own from public.madbet_v30_shared_bets b where b.round_id=v_r.id and b.user_id=v_uid;
 select coalesce(jsonb_agg(jsonb_build_object('stake',b.stake,'status',b.status,'slot',b.slot) order by b.placed_at desc),'[]'::jsonb)
 into v_feed from (select * from public.madbet_v30_shared_bets where round_id=v_r.id order by placed_at desc limit 40) b;
 select coalesce(jsonb_agg(jsonb_build_object('round_no',h.round_no,'crash_multiplier',h.crash_multiplier,
   'seed_hash',h.seed_hash,'seed',h.seed,'finished_at',h.finished_at) order by h.round_no desc),'[]'::jsonb)
 into v_hist from (select * from public.madbet_v30_shared_rounds where game=p_game and phase='finished' order by round_no desc limit 30) h;
 return jsonb_build_object('game',p_game,'round_id',v_r.id,'round_no',v_r.round_no,'phase',v_r.phase,
  'server_now',v_now,'betting_ends_at',v_r.betting_ends_at,'started_at',v_r.started_at,'multiplier',v_mult,
  'seed_hash',v_r.seed_hash,'crash_multiplier',case when v_r.phase in ('crashed','finished') then v_r.crash_multiplier else null end,
  'server_seed',case when v_r.phase in ('crashed','finished') then v_r.seed else null end,
  'own_bets',v_own,'live_bets',v_feed,'history',v_hist);
end;$f$;

create or replace function public.madbet_v33_cashout(p_bet_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $f$
declare
 v_uid uuid:=auth.uid(); v_b public.madbet_v30_shared_bets%rowtype;
 v_r public.madbet_v30_shared_rounds%rowtype; v_round_id uuid; v_game text;
 v_now timestamptz; v_crash_at timestamptz; v_mult numeric(12,2); v_pay bigint; v_balance bigint;
begin
 if v_uid is null then raise exception 'Authentification requise.'; end if;
 select b.round_id,b.game into v_round_id,v_game from public.madbet_v30_shared_bets b
  where b.id=p_bet_id and b.user_id=v_uid;
 if not found then raise exception 'Mise introuvable ou déjà réglée.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('madbet-v30-round:'||v_game,0));
 select * into v_r from public.madbet_v30_shared_rounds where id=v_round_id for update;
 select * into v_b from public.madbet_v30_shared_bets where id=p_bet_id and user_id=v_uid for update;
 if not found or v_b.status<>'pending' then raise exception 'Mise introuvable ou déjà réglée.'; end if;
 v_now:=clock_timestamp(); -- pris après les verrous, pas avant l'attente éventuelle
 if v_r.phase='betting' then raise exception 'Le tour n’a pas encore commencé.'; end if;
 v_crash_at:=v_r.started_at+public.madbet_v33_crash_elapsed(v_game,v_r.crash_multiplier)*interval '1 second';
 if v_r.phase<>'running' or v_now>=v_crash_at then
   update public.madbet_v30_shared_bets set status='lost' where id=v_b.id;
   return jsonb_build_object('success',true,'lost',true,'payout',0,'message','Le tour est terminé.');
 end if;
 v_mult:=least(v_r.crash_multiplier,public.madbet_v33_multiplier(v_game,extract(epoch from (v_now-v_r.started_at))));
 v_pay:=least(10000000::bigint,floor(v_b.stake*v_mult)::bigint);
 update public.madbet_v30_shared_bets set status='cashed_out',cashout_multiplier=v_mult,
  payout=v_pay,cashed_out_at=v_now where id=v_b.id;
 update public.cash_wallets set balance=balance+v_pay,updated_at=now()
  where user_id=v_uid returning balance into v_balance;
 if v_balance is null then raise exception 'Portefeuille introuvable; paiement annulé.'; end if;
 return jsonb_build_object('success',true,'lost',false,'multiplier',v_mult,'payout',v_pay,'balance',v_balance,'round_no',v_r.round_no);
end;$f$;

revoke all on function public.madbet_v33_multiplier(text,numeric) from public,anon,authenticated;
revoke all on function public.madbet_v33_crash_elapsed(text,numeric) from public,anon,authenticated;
revoke all on function public.madbet_v33_state(text) from public,anon;
revoke all on function public.madbet_v33_cashout(uuid) from public,anon;
grant execute on function public.madbet_v33_state(text) to authenticated;
grant execute on function public.madbet_v33_cashout(uuid) to authenticated;
commit;
