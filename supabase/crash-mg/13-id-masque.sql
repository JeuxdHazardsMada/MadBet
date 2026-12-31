-- À exécuter après 12-vitesse-006.sql : ID à 7 chiffres commençant par 1, masqué (ex. 12***24).
-- Le numéro complet ne quitte jamais le serveur.
begin;
create or replace function public.mb_public_id(u uuid) returns text language sql immutable set search_path='' as
$f$ select substr(n,1,2)||'***'||substr(n,6,2) from
  (select '1'||lpad((((('x'||substr(md5(u::text),1,12))::bit(48)::bigint) % 1000000))::text,6,'0') as n) x $f$;
revoke all on function public.mb_public_id(uuid) from public, anon, authenticated;
commit;
