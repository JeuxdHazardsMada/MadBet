-- À exécuter après 10-ids-historique30.sql : mises de 100 à 500 000 MGA partout.
begin;
alter table public.mb_crash_games alter column min_stake set default 100, alter column max_stake set default 500000;
update public.mb_crash_games set min_stake=100, max_stake=500000;
do $$ declare f oid; d text;
begin
  for f in select oid from pg_proc where pronamespace='public'::regnamespace and proname in ('mb_scratch_play','mb_casino_play') loop
    d := pg_get_functiondef(f);
    d := replace(d,'p_stake<1000 or p_stake>100000','p_stake<100 or p_stake>500000');
    execute replace(d,'1 000 à 100 000 MGA','100 à 500 000 MGA');
  end loop;
end $$;
commit;
