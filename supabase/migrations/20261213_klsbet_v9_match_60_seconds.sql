-- KLSBET FOOT VIRTUEL V9 : match de 90 minutes en environ 1 minute réelle.
-- Patch ciblé : ne touche ni wallet, ni tickets, ni settlement, ni données historiques.
begin;

do $$
declare
  v_def text;
begin
  v_def := pg_get_functiondef('public.klsbet_virtual_v7_engine_tick()'::regprocedure);

  if position('interval ''2 minutes''' in v_def) = 0 then
    raise exception 'Patch V9 interrompu : seuil de fin de match attendu introuvable.';
  end if;
  if position(')*0.75' in v_def) = 0 then
    raise exception 'Patch V9 interrompu : formule de progression attendue introuvable.';
  end if;

  v_def := replace(v_def, 'interval ''2 minutes''', 'interval ''1 minute''');
  v_def := replace(v_def, ')*0.75', ')*1.5');

  execute v_def;
end;
$$;

commit;

-- Contrôles lecture seule :
-- select match_status, count(*) from public.klsbet_virtual_match_results group by match_status;
-- select match_id, home_team, away_team, match_status, match_minute, scheduled_at, started_at
-- from public.klsbet_virtual_match_results
-- where match_status in ('scheduled','live')
-- order by scheduled_at;
