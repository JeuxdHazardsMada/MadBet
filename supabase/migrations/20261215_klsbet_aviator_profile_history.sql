-- Historique personnel Aviator GM pour Profil > Mes paris.
-- Limites de mise Aviator GM : saisie libre entre 400 et 500 000 MGA.
alter table public.klsbet_aviator_bets drop constraint if exists klsbet_aviator_bets_stake_check;
alter table public.klsbet_aviator_bets add constraint klsbet_aviator_bets_stake_check check (stake between 400 and 500000) not valid;

create or replace function public.klsbet_aviator_place_bet(p_slot text,p_stake bigint)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_round public.klsbet_aviator_rounds; v_balance bigint; v_bet public.klsbet_aviator_bets;
begin
 if v_uid is null then raise exception 'Connexion requise.'; end if;
 if not exists(select 1 from public.profiles where user_id=v_uid and is_suspended=false) then raise exception 'Compte suspendu ou profil introuvable.'; end if;
 if p_slot not in ('one','two') or p_stake is null or p_stake < 400 or p_stake > 500000 then raise exception 'Mise invalide (400 à 500 000 MGA).'; end if;
 perform pg_advisory_xact_lock(hashtext('klsbet-aviator-global-round'));
 select * into v_round from public.klsbet_aviator_rounds order by round_no desc limit 1 for update;
 if not found or v_round.status <> 'waiting' or clock_timestamp() >= v_round.starts_at then raise exception 'Les mises sont fermées pour ce tour.'; end if;
 if exists(select 1 from public.klsbet_aviator_bets where round_id=v_round.id and user_id=v_uid and slot=p_slot) then raise exception 'Une mise existe déjà pour cet emplacement.'; end if;
 select balance into v_balance from public.cash_wallets where user_id=v_uid for update;
 if coalesce(v_balance,0) < p_stake then raise exception 'Solde insuffisant. Faites un dépôt puis attendez sa validation.'; end if;
 update public.cash_wallets set balance=balance-p_stake,updated_at=now() where user_id=v_uid;
 insert into public.klsbet_aviator_bets(round_id,user_id,slot,stake) values(v_round.id,v_uid,p_slot,p_stake) returning * into v_bet;
 return jsonb_build_object('id',v_bet.id,'slot',v_bet.slot,'stake',v_bet.stake,'balance',v_balance-p_stake,'status',v_bet.status);
end; $$;
revoke all on function public.klsbet_aviator_place_bet(text,bigint) from public, anon;
grant execute on function public.klsbet_aviator_place_bet(text,bigint) to authenticated;

-- L'utilisateur ne peut lire que ses propres mises via cette fonction sécurisée.
create or replace function public.klsbet_aviator_my_bets(p_limit integer default 100)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_rows jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id,
    'round_no', r.round_no,
    'slot', b.slot,
    'stake', b.stake,
    'payout', b.payout,
    'cashout_multiplier', b.cashout_multiplier,
    'status', b.status,
    'created_at', b.created_at,
    'settled_at', b.settled_at
  ) order by b.created_at desc), '[]'::jsonb)
  into v_rows
  from (
    select * from public.klsbet_aviator_bets
    where user_id = auth.uid()
    order by created_at desc
    limit greatest(1, least(coalesce(p_limit, 100), 200))
  ) b
  join public.klsbet_aviator_rounds r on r.id = b.round_id;
  return v_rows;
end;
$$;
revoke all on function public.klsbet_aviator_my_bets(integer) from public, anon;
grant execute on function public.klsbet_aviator_my_bets(integer) to authenticated;
