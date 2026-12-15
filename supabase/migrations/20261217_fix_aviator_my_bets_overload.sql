-- Correctif Mes paris : supprimer l'ancienne surcharge à un argument.
-- La fonction paginée (p_limit, p_offset) est conservée.
drop function if exists public.klsbet_aviator_my_bets(integer);
