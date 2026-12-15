-- KLSBET / Aviator GM
-- Distribution configuree pour les nouveaux tours :
-- 65 % : 1.01x a 1.99x
-- 25 % : 2.00x a 10.00x inclus
-- 10 % : 10.01x a 1000.00x
-- Les probabilites doivent etre affichees clairement aux joueurs.

begin;

-- Generateur commun utilise par state() et tick().
create or replace function public.klsbet_aviator_generate_crash_at()
returns numeric
language plpgsql
volatile
security definer
set search_path to ''
as $function$
declare
  v_roll numeric := pg_catalog.random();
  v_result numeric;
begin
  if v_roll < 0.65 then
    -- 65 % : 1.01x a 1.99x
    v_result := 1.01::numeric
      + pg_catalog.floor(pg_catalog.random() * 99)::integer / 100.0;
  elsif v_roll < 0.90 then
    -- 25 % : 2.00x a 10.00x
    v_result := 2.00::numeric
      + pg_catalog.floor(pg_catalog.random() * 801)::integer / 100.0;
  else
    -- 10 % : 10.01x a 1000.00x
    v_result := 10.01::numeric
      + pg_catalog.floor(pg_catalog.random() * 99000)::integer / 100.0;
  end if;

  return v_result;
end;
$function$;

revoke all on function public.klsbet_aviator_generate_crash_at()
  from public, anon, authenticated;

-- Remplace uniquement le calcul de crash dans les deux fonctions
-- qui creent effectivement les nouveaux tours. Idempotent :
-- accepte aussi le cas ou le SQL a deja ete applique manuellement.
do $migration$
declare
  v_signature text;
  v_definition text;
  v_old text := 'greatest(1.01, least(1000, floor((0.99/(1-random()))*100)/100))';
  v_new text := 'public.klsbet_aviator_generate_crash_at()';
begin
  foreach v_signature in array array[
    'public.klsbet_aviator_state()',
    'public.klsbet_aviator_tick()'
  ] loop
    if pg_catalog.to_regprocedure(v_signature) is null then
      raise exception 'Fonction Aviator introuvable : %', v_signature;
    end if;

    select pg_catalog.pg_get_functiondef(
      pg_catalog.to_regprocedure(v_signature)
    ) into v_definition;

    if pg_catalog.strpos(v_definition, v_new) > 0 then
      -- Deja corrige : aucune action necessaire.
      continue;
    end if;

    if pg_catalog.strpos(v_definition, v_old) = 0 then
      raise exception
        'Calcul de crash attendu introuvable dans %. Migration annulee sans remplacer la fonction.',
        v_signature;
    end if;

    v_definition := pg_catalog.replace(v_definition, v_old, v_new);
    execute v_definition;
  end loop;
end;
$migration$;

commit;
