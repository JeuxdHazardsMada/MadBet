-- KLSBET Foot Virtuel V5 — règlement sécurisé des tickets terminés.
-- Compatible avec les tables créées par les migrations V1 et V4 de ce pack.
-- IMPORTANT : cette fonction n'est exécutable que par service_role (ou postgres).
-- Elle ne crée pas de matchs et ne génère pas de résultats.

begin;

-- Conserve les droits de lecture individuelle déjà configurés en V4.
-- Le client ne peut jamais modifier les tickets, les résultats ou le ledger.
revoke insert, update, delete on public.klsbet_virtual_tickets,
  public.klsbet_virtual_ticket_legs,
  public.klsbet_virtual_wallet_ledger from anon, authenticated;
grant select on public.klsbet_virtual_tickets,
  public.klsbet_virtual_ticket_legs,
  public.klsbet_virtual_wallet_ledger to authenticated;

create or replace function public.klsbet_virtual_v5_settle_finished_tickets(
  p_limit integer default 100
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ticket record;
  v_leg record;
  v_wallet_balance bigint;
  v_credit bigint;
  v_new_balance bigint;
  v_ticket_status text;
  v_all_supported boolean;
  v_any_cancelled boolean;
  v_leg_won boolean;
  v_all_won boolean;
  v_settled integer := 0;
  v_won integer := 0;
  v_lost integer := 0;
  v_void integer := 0;
  v_skipped integer := 0;
begin
  -- La fonction est conçue pour être appelée par un backend de confiance,
  -- une tâche planifiée sécurisée ou le SQL Editor en rôle postgres.
  if current_user not in ('service_role', 'postgres', 'supabase_admin') then
    raise exception 'Accès règlement refusé.' using errcode = '42501';
  end if;

  for v_ticket in
    select t.*
    from public.klsbet_virtual_tickets t
    where t.status = 'pending'
      and exists (
        select 1 from public.klsbet_virtual_ticket_legs l
        where l.ticket_id = t.id
      )
      and not exists (
        select 1
        from public.klsbet_virtual_ticket_legs l
        join public.klsbet_virtual_match_results m on m.match_id = l.match_id
        where l.ticket_id = t.id
          and m.match_status not in ('finished', 'cancelled')
      )
    order by t.created_at asc
    limit greatest(1, least(coalesce(p_limit, 100), 500))
    for update of t skip locked
  loop
    v_all_supported := true;
    v_any_cancelled := false;
    v_all_won := true;

    -- Toutes les sélections d'un ticket doivent être évaluables avant de
    -- toucher au portefeuille. Les marchés inconnus restent pending.
    for v_leg in
      select l.*, m.match_status, m.home_score, m.away_score
      from public.klsbet_virtual_ticket_legs l
      join public.klsbet_virtual_match_results m on m.match_id = l.match_id
      where l.ticket_id = v_ticket.id
      order by l.id
    loop
      if v_leg.match_status = 'cancelled' then
        v_any_cancelled := true;
        continue;
      end if;

      if v_leg.match_status <> 'finished'
         or v_leg.home_score is null or v_leg.away_score is null then
        v_all_supported := false;
        exit;
      end if;

      -- V5 évalue le marché standard 1X2 uniquement.
      -- Les autres marchés ne sont pas perdus par défaut : ils restent pending
      -- pour une règle de règlement explicite dans une version ultérieure.
      if lower(v_leg.market_id) not in ('1x2', 'result', 'match_result', 'winner') then
        v_all_supported := false;
        exit;
      end if;

      if lower(v_leg.selection_id) in ('home', '1', 'local') then
        v_leg_won := v_leg.home_score > v_leg.away_score;
      elsif lower(v_leg.selection_id) in ('draw', 'x', 'n') then
        v_leg_won := v_leg.home_score = v_leg.away_score;
      elsif lower(v_leg.selection_id) in ('away', '2', 'visitor') then
        v_leg_won := v_leg.away_score > v_leg.home_score;
      else
        v_all_supported := false;
        exit;
      end if;

      if not v_leg_won then
        v_all_won := false;
      end if;
    end loop;

    if not v_all_supported then
      v_skipped := v_skipped + 1;
      continue;
    end if;

    -- Si un match est annulé, le ticket entier est remboursé une seule fois.
    if v_any_cancelled then
      v_ticket_status := 'void';
      v_credit := v_ticket.stake;
    elsif v_all_won then
      v_ticket_status := 'won';
      v_credit := v_ticket.potential_payout;
    else
      v_ticket_status := 'lost';
      v_credit := 0;
    end if;

    if v_credit > 0 then
      select w.balance into v_wallet_balance
      from public.cash_wallets w
      where w.user_id = v_ticket.user_id
      for update;

      if not found then
        raise exception 'Portefeuille MGA introuvable pour le ticket %.', v_ticket.id;
      end if;

      update public.cash_wallets
      set balance = balance + v_credit,
          updated_at = now()
      where user_id = v_ticket.user_id
      returning balance into v_new_balance;

      insert into public.klsbet_virtual_wallet_ledger(
        user_id, ticket_id, entry_type, amount, balance_after
      ) values (
        v_ticket.user_id,
        v_ticket.id,
        case when v_ticket_status = 'void' then 'bet_refund' else 'bet_payout' end,
        v_credit,
        v_new_balance
      );
    end if;

    update public.klsbet_virtual_tickets
    set status = v_ticket_status,
        settled_at = now()
    where id = v_ticket.id and status = 'pending';

    v_settled := v_settled + 1;
    if v_ticket_status = 'won' then
      v_won := v_won + 1;
    elsif v_ticket_status = 'lost' then
      v_lost := v_lost + 1;
    else
      v_void := v_void + 1;
    end if;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'settled', v_settled,
    'won', v_won,
    'lost', v_lost,
    'void_refunded', v_void,
    'skipped_unsupported_market', v_skipped
  );
end;
$$;

revoke all on function public.klsbet_virtual_v5_settle_finished_tickets(integer)
  from public, anon, authenticated;
grant execute on function public.klsbet_virtual_v5_settle_finished_tickets(integer)
  to service_role;

commit;
