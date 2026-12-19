-- MadBet v2.5.0 — abandon limité au jeu quitté.
-- Remplace le RPC global afin qu'une sortie d'un jeu ne règle jamais les mises des autres jeux.
begin;

-- Sécurité de compatibilité : les anciens clients qui appellent le RPC sans p_game
-- ne doivent surtout plus déclencher un abandon global.
create or replace function public.madbet_abandon_active_bets()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
begin
  raise exception 'Version de l’application obsolète : le jeu concerné doit être précisé.';
end;
$fn$;

create or replace function public.madbet_abandon_active_bets(p_game text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_uid uuid := auth.uid();
  v_game text := lower(trim(coalesce(p_game, '')));
  v_crash integer := 0;
  v_shared integer := 0;
  v_legacy integer := 0;
  v_minos integer := 0;
begin
  if v_uid is null then
    raise exception 'Authentification requise.';
  end if;

  if v_game not in ('aviator','jetx','skyme','oriz','protex','splix','minos') then
    raise exception 'Jeu non pris en charge pour l’abandon : %', v_game;
  end if;

  if v_game in ('aviator','jetx') then
    update public.klsbet_game_bets
       set status = 'lost', payout = 0, settled_at = clock_timestamp()
     where user_id = v_uid and game = v_game and status = 'active';
    get diagnostics v_crash = row_count;

  elsif v_game in ('skyme','oriz','protex','splix') then
    update public.madbet_v30_shared_bets
       set status = 'lost', payout = 0
     where user_id = v_uid and game = v_game and status = 'pending';
    get diagnostics v_shared = row_count;

    -- Nettoie également les éventuelles sessions encore actives de l’ancien moteur v29,
    -- mais uniquement pour le même jeu.
    update public.madbet_v29_game_sessions
       set status = 'lost', payout = 0, settled_at = clock_timestamp()
     where user_id = v_uid and game = v_game and status = 'active';
    get diagnostics v_legacy = row_count;

  elsif v_game = 'minos' then
    update public.madbet_minos_games
       set status = 'lost', payout = 0, settled_at = clock_timestamp()
     where user_id = v_uid and status = 'active';
    get diagnostics v_minos = row_count;
  end if;

  return jsonb_build_object(
    'game', v_game,
    'abandoned', v_crash + v_shared + v_legacy + v_minos,
    'crash_bets', v_crash,
    'shared_bets', v_shared,
    'legacy_sessions', v_legacy,
    'minos_games', v_minos,
    'refunded', false
  );
end;
$fn$;

revoke all on function public.madbet_abandon_active_bets() from public, anon;
revoke all on function public.madbet_abandon_active_bets(text) from public, anon;
grant execute on function public.madbet_abandon_active_bets() to authenticated;
grant execute on function public.madbet_abandon_active_bets(text) to authenticated;

commit;
