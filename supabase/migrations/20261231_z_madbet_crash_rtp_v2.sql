-- MadBet : correction de la distribution crash (AviaD / JetAv)
begin;

create or replace function public.klsbet_game_crash_from_seed(
  p_server_seed text, p_client_seed text, p_nonce bigint
) returns numeric
language plpgsql immutable security definer set search_path = ''
as $function$
declare
  v_digest bytea;
  v_roll bigint := 0;
  v_i integer;
  v_bucket bigint;
  v_quotient bigint;
  v_cents bigint;
begin
  v_digest := extensions.hmac(
    convert_to(p_client_seed || ':' || p_nonce::text, 'UTF8'),
    decode(p_server_seed, 'hex'), 'sha256'
  );
  -- V2 : retour joueur théorique <= 97 %. Les anciens tours gardent l'ancienne formule.
  if p_client_seed like '%-V2' then
    v_roll := 0;
    for v_i in 0..5 loop
      v_roll := v_roll * 256 + get_byte(v_digest, v_i);
    end loop;
    v_cents := least(100000, greatest(101,
      div(97 * 281474976710656::numeric, 281474976710656::numeric - v_roll)))::bigint;
    return (v_cents::numeric / 100)::numeric(10,2);
  end if;
  for v_i in 0..6 loop
    v_roll := v_roll * 256 + get_byte(v_digest, v_i);
  end loop;
  v_bucket := mod(v_roll, 1000000);
  v_quotient := v_roll / 1000000;
  if v_bucket < 650000 then v_cents := 101 + mod(v_quotient, 99);
  elsif v_bucket < 900000 then v_cents := 200 + mod(v_quotient, 300);
  elsif v_bucket < 990000 then v_cents := 500 + mod(v_quotient, 500);
  elsif v_bucket < 999000 then v_cents := 1000 + mod(v_quotient, 4000);
  else v_cents := 5000 + mod(v_quotient, 95001);
  end if;
  return (v_cents::numeric / 100)::numeric(10,2);
end;
$function$;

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
  v_client := case when p_game = 'aviator' then 'KLSBET-AVIATOR-GM-V2' else 'KLSBET-JETX-V2' end;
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

revoke all on function public.klsbet_game_crash_from_seed(text,text,bigint) from public,anon,authenticated;
revoke all on function public.klsbet_game_ensure_round(text) from public,anon,authenticated;

commit;
