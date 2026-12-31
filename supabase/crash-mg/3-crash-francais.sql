-- À exécuter seulement si 2-crash-extra.sql a déjà été appliqué.
do $$ begin
  execute replace(pg_get_functiondef('public.mb_crash_say(text,text)'::regprocedure),
    'Andraso kely vao mandefa indray.', 'Patientez avant d’envoyer un autre message.');
end $$;
