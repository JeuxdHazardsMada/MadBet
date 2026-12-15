-- Limites des mises Aviator : montant libre en MGA entre 400 et 500 000.
-- Les joueurs peuvent saisir des montants non arrondis (ex. 510 ou 545 MGA).
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.klsbet_aviator_bets'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%stake%'
  loop
    execute format('alter table public.klsbet_aviator_bets drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.klsbet_aviator_bets
  add constraint klsbet_aviator_bets_stake_range check (stake between 400 and 500000);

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


-- RPC remains restricted to authenticated users.
