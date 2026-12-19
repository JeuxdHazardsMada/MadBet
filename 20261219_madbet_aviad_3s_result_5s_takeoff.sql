-- MadBet AviaD MG: résultat visible 3s + compte à rebours décollage 5s.
-- AviaD MG timing only: hold the completed result for 3 seconds, then show a 5-second takeoff countdown. No wallet/auth/deposit/withdrawal changes.
begin;

create or replace function public.klsbet_game_ensure_round(p_game text)
returns uuid language plpgsql security definer set search_path = ''
as $function$
declare
  v_last public.klsbet_game_rounds%rowtype;
  v_id uuid;
  v_seed text;
  v_client text;
  v_no bigint;
  v_start timestamptz;
  v_crash numeric(10,2);
  v_crash_time timestamptz;
  v_rate numeric;
begin
  if p_game is null or p_game not in ('aviator','jetx') then raise exception 'Jeu invalide.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('klsbet-round:' || p_game, 0));
  v_rate := public.klsbet_game_rate(p_game);
  select * into v_last from public.klsbet_game_rounds
   where game = p_game order by round_no desc limit 1;

  if found then
    v_crash_time := v_last.starts_at + (ln(v_last.crash_at::double precision) / v_rate::double precision) * interval '1 second';
    if now() < v_crash_time + interval '3 seconds' then return v_last.id; end if;
    update public.klsbet_game_bets set status='lost',settled_at=v_crash_time
      where round_id=v_last.id and status='active';
    v_start := greatest(v_crash_time + interval '8 seconds', now() + interval '8 seconds');
    v_no := v_last.round_no + 1;
  else
    v_start := now() + interval '5 seconds';
    v_no := 1;
  end if;

  v_seed := encode(extensions.gen_random_bytes(32), 'hex');
  v_client := case when p_game = 'aviator' then 'KLSBET-AVIATOR-GM' else 'KLSBET-JETX' end;
  v_crash := public.klsbet_game_crash_from_seed(v_seed, v_client, v_no);
  insert into public.klsbet_game_rounds(game, round_no, starts_at, server_seed,
    server_seed_hash, client_seed, nonce, crash_at)
  values(p_game, v_no, v_start, v_seed,
    encode(extensions.digest(convert_to(v_seed, 'UTF8'), 'sha256'), 'hex'),
    v_client, v_no, v_crash)
  returning id into v_id;
  return v_id;
end;
$function$;


commit;
