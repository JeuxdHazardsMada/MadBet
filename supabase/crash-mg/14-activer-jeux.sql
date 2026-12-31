-- À lancer seulement après les tests : ouvre les mises RÉELLES en MGA.
update public.mb_crash_games set active = true, min_stake = 100, max_stake = 500000;
update public.mb_instant_games set active = true;
