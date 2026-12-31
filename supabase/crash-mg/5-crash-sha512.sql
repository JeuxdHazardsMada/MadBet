-- À exécuter après 1-crash-api.sql : les nouveaux tours utilisent SHA-512.
do $$ begin
  execute replace(pg_get_functiondef('public.mb_crash_advance(text)'::regprocedure), '''sha256''', '''sha512''');
end $$;
