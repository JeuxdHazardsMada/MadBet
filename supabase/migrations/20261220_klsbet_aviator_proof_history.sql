-- PATCH 4: list selectable historical round proofs (metadata only).
-- Server seed remains hidden until each round is crashed via existing get_proof RPC.
begin;
create or replace function public.klsbet_aviator_list_proofs(p_limit integer default 30)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare v_rows jsonb;
begin
  if auth.uid() is null then raise exception 'Connexion requise.'; end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'round_id', r.id,
    'round_no', p.round_no,
    'status', r.status,
    'crash_at', case when r.status = 'crashed' then r.crash_at else null end,
    'server_seed_hash', p.server_seed_hash,
    'created_at', r.created_at
  ) order by p.round_no desc), '[]'::jsonb)
  into v_rows
  from (
    select p.round_id, p.round_no, p.server_seed_hash
    from private.klsbet_aviator_round_proofs p
    order by p.round_no desc
    limit greatest(1, least(coalesce(p_limit,30),100))
  ) p
  join public.klsbet_aviator_rounds r on r.id = p.round_id;
  return v_rows;
end;
$function$;
revoke all on function public.klsbet_aviator_list_proofs(integer) from public, anon;
grant execute on function public.klsbet_aviator_list_proofs(integer) to authenticated;
commit;
