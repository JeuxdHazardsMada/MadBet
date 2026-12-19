-- MadBet v2.4.37 — tick serveur continu des tours SkyMe/OriZ/ProteX/SpliX.
-- Additif : ne modifie ni Auth, ni wallets, ni dépôts/retraits, ni AviaD/JetAv.
begin;
create or replace function public.madbet_v30_tick(p_game text)
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare
 v_r public.madbet_v30_shared_rounds%rowtype;
 v_now timestamptz:=clock_timestamp();
 v_rate numeric;
 v_created boolean:=false;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Accès réservé au moteur serveur.'; end if;
 if p_game not in ('skyme','oriz','protex','splix') then raise exception 'Jeu invalide.'; end if;
 perform pg_advisory_xact_lock(hashtextextended('madbet-v30-round:'||p_game,0));
 v_rate:=public.madbet_v30_rate(p_game);
 select * into v_r from public.madbet_v30_shared_rounds
  where game=p_game and phase in ('betting','running','crashed')
  order by round_no desc limit 1 for update;
 if not found then
  insert into public.madbet_v30_shared_rounds(game,round_no,seed,seed_hash,crash_multiplier,betting_ends_at)
  select p_game,coalesce(max(round_no),0)+1,encode(extensions.gen_random_bytes(32),'hex'),'',
   1.00,v_now+interval '8 seconds'
  from public.madbet_v30_shared_rounds where game=p_game returning * into v_r;
  update public.madbet_v30_shared_rounds set
   seed_hash=encode(extensions.digest(convert_to(v_r.seed,'UTF8'),'sha256'),'hex'),
   crash_multiplier=public.madbet_v30_crash_point(v_r.seed)
   where id=v_r.id returning * into v_r;
  v_created:=true;
 end if;
 if v_r.phase='betting' and v_now>=v_r.betting_ends_at then
  update public.madbet_v30_shared_rounds set phase='running',started_at=betting_ends_at
   where id=v_r.id returning * into v_r;
 end if;
 if v_r.phase='running' and v_now>=v_r.started_at+
    (ln(v_r.crash_multiplier::double precision)/v_rate::double precision)*interval '1 second' then
  update public.madbet_v30_shared_rounds set phase='crashed',crashed_at=v_now
   where id=v_r.id returning * into v_r;
  update public.madbet_v30_shared_bets set status='lost'
   where round_id=v_r.id and status='pending';
 end if;
 if v_r.phase='crashed' and v_now>=v_r.crashed_at+interval '5 seconds' then
  update public.madbet_v30_shared_rounds set phase='finished',finished_at=v_now where id=v_r.id;
  insert into public.madbet_v30_shared_rounds(game,round_no,seed,seed_hash,crash_multiplier,betting_ends_at)
  select p_game,coalesce(max(round_no),0)+1,encode(extensions.gen_random_bytes(32),'hex'),'',
   1.00,v_now+interval '8 seconds'
  from public.madbet_v30_shared_rounds where game=p_game returning * into v_r;
  update public.madbet_v30_shared_rounds set
   seed_hash=encode(extensions.digest(convert_to(v_r.seed,'UTF8'),'sha256'),'hex'),
   crash_multiplier=public.madbet_v30_crash_point(v_r.seed)
   where id=v_r.id returning * into v_r;
  v_created:=true;
 end if;
 return jsonb_build_object('game',p_game,'round_no',v_r.round_no,'phase',v_r.phase,
  'round_id',v_r.id,'server_now',v_now,'created',v_created);
end;
$function$;
revoke all on function public.madbet_v30_tick(text) from public,anon,authenticated;
grant execute on function public.madbet_v30_tick(text) to service_role;
commit;
