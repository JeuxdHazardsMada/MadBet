-- À exécuter après 9-historique-participants.sql : ID à 10 chiffres et 30 tours.
begin;
create or replace function public.mb_public_id(u uuid) returns text language sql immutable set search_path='' as
$f$ select lpad(((('x'||substr(md5(u::text),1,12))::bit(48)::bigint) % 10000000000)::text,10,'0') $f$;
revoke all on function public.mb_public_id(uuid) from public, anon, authenticated;
do $$ declare f text; d text;
begin
  foreach f in array array['public.mb_crash_extra(text)','public.mb_crash_lists(text)'] loop
    d := pg_get_functiondef(f::regprocedure);
    d := replace(d,$a$'Joueur '||left(md5(user_id::text),5)$a$,'public.mb_public_id(user_id)');
    d := replace(d,$a$'Joueur '||left(md5(b.user_id::text),5)$a$,'public.mb_public_id(b.user_id)');
    execute d;
  end loop;
  execute replace(pg_get_functiondef('public.mb_crash_state(text)'::regprocedure),
    'order by round_no desc limit 20) h','order by round_no desc limit 30) h');
end $$;
commit;
