-- MadBet v2.4.38 — scheduler serveur permanent des quatre manches Crash partagées.
-- Additif : conserve les RPC de mise et les tables v30 ; aucun changement Auth/wallet/JetAv/AviaD.
begin;

create or replace function public.madbet_v34_scheduler_tick()
returns jsonb
language plpgsql
security definer
set search_path=''
as $f$
declare
  g text;
  r public.madbet_v30_shared_rounds%rowtype;
  n timestamptz := clock_timestamp();
  processed jsonb := '[]'::jsonb;
  created boolean;
  changed text;
  crash_at timestamptz;
begin
  if coalesce(auth.role(),'') <> 'service_role' then
    raise exception 'Accès réservé au scheduler serveur.';
  end if;

  foreach g in array array['splix','oriz','protex','skyme'] loop
    perform pg_advisory_xact_lock(hashtextextended('madbet-v30-round:'||g,0));
    created := false;
    changed := 'unchanged';

    select * into r
      from public.madbet_v30_shared_rounds
     where game=g and phase in ('betting','running','crashed')
     order by round_no desc limit 1 for update;

    if not found then
      insert into public.madbet_v30_shared_rounds
        (game,round_no,seed,seed_hash,crash_multiplier,betting_ends_at)
      select g,coalesce(max(round_no),0)+1,
        encode(extensions.gen_random_bytes(32),'hex'),'',1.00,n+interval '8 seconds'
      from public.madbet_v30_shared_rounds where game=g
      returning * into r;
      update public.madbet_v30_shared_rounds
         set seed_hash=encode(extensions.digest(convert_to(r.seed,'UTF8'),'sha256'),'hex'),
             crash_multiplier=public.madbet_v30_crash_point(r.seed)
       where id=r.id returning * into r;
      created := true;
      changed := 'created';
    end if;

    if r.phase='betting' and n>=r.betting_ends_at then
      update public.madbet_v30_shared_rounds
         set phase='running',started_at=betting_ends_at
       where id=r.id returning * into r;
      changed := 'started';
    end if;

    if r.phase='running' then
      crash_at := r.started_at
        + public.madbet_v33_crash_elapsed(g,r.crash_multiplier)::double precision * interval '1 second';
      if n>=crash_at then
        update public.madbet_v30_shared_rounds
           set phase='crashed',crashed_at=crash_at
         where id=r.id returning * into r;
        update public.madbet_v30_shared_bets
           set status='lost'
         where round_id=r.id and status='pending';
        changed := 'crashed';
      end if;
    end if;

    if r.phase='crashed' and n>=r.crashed_at+interval '5 seconds' then
      update public.madbet_v30_shared_rounds
         set phase='finished',finished_at=n
       where id=r.id;
      changed := 'finished';
      -- La manche suivante sera créée dans le tick suivant, après clôture atomique.
    end if;

    processed := processed || jsonb_build_array(jsonb_build_object(
      'game',g,'round_no',r.round_no,'phase',r.phase,'action',changed,'created',created
    ));
  end loop;

  return jsonb_build_object('ok',true,'server_now',n,'games',processed);
end;
$f$;

revoke all on function public.madbet_v34_scheduler_tick() from public,anon,authenticated;
grant execute on function public.madbet_v34_scheduler_tick() to service_role;
commit;
