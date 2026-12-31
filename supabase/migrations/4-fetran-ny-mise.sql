-- Fetran'ny mise isaky ny lalao crash, amin'ny toerana iray (NULL = tsy misy fetra fanampiny)
begin;

alter table public.madbet_game_controls
  add column if not exists min_stake bigint check (min_stake > 0),
  add column if not exists max_stake bigint check (max_stake > 0);

alter table public.madbet_game_controls
  drop constraint if exists madbet_game_controls_stake_range;
alter table public.madbet_game_controls
  add constraint madbet_game_controls_stake_range check (min_stake <= max_stake);

create or replace function public.madbet_enforce_stake_limits()
returns trigger language plpgsql security definer set search_path = '' as $f$
declare v_min bigint; v_max bigint;
begin
  select min_stake, max_stake into v_min, v_max
    from public.madbet_game_controls where game_key = new.game;
  if new.stake < v_min then raise exception 'Mise minimale : % MGA.', v_min; end if;
  if new.stake > v_max then raise exception 'Mise maximale : % MGA.', v_max; end if;
  return new;
end $f$;

revoke all on function public.madbet_enforce_stake_limits() from public, anon, authenticated;

drop trigger if exists madbet_stake_limits on public.klsbet_game_bets;
create trigger madbet_stake_limits before insert on public.klsbet_game_bets
  for each row execute function public.madbet_enforce_stake_limits();

drop trigger if exists madbet_stake_limits on public.madbet_v30_shared_bets;
create trigger madbet_stake_limits before insert on public.madbet_v30_shared_bets
  for each row execute function public.madbet_enforce_stake_limits();

commit;

-- Ohatra (alefa misaraka) :
-- update public.madbet_game_controls set min_stake = 1000, max_stake = 50000 where game_key = 'protex';
