-- À exécuter après 11-mises-100-500000.sql, hors d'un tour en cours (jeux désactivés).
begin;
alter table public.mb_crash_games alter column rate set default 0.06;
update public.mb_crash_games set rate=0.06;
commit;
