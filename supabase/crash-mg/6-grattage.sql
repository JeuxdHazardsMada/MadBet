begin;
create table public.mb_scratch_plays(id bigint generated always as identity primary key, user_id uuid not null,
  stake bigint not null, multiplier int not null, payout bigint not null, created_at timestamptz not null default now());
alter table public.mb_scratch_plays enable row level security;
revoke all on public.mb_scratch_plays from public, anon, authenticated;
-- Retour théorique : 96 %. Mise 1 000 à 100 000 MGA.
create function public.mb_scratch_play(p_stake bigint) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare u uuid:=auth.uid(); d bytea; n int; m int; v_pay bigint; v_bal bigint;
begin
  if not exists(select 1 from public.profiles where user_id=u and coalesce(is_suspended,false)=false) then
    raise exception 'Compte introuvable ou suspendu.'; end if;
  if p_stake is null or p_stake<1000 or p_stake>100000 then raise exception 'Mise autorisée : 1 000 à 100 000 MGA.'; end if;
  loop d:=extensions.gen_random_bytes(2); n:=get_byte(d,0)*256+get_byte(d,1); exit when n<65000; end loop;
  n:=n%1000;
  m:=case when n<2 then 50 when n<7 then 20 when n<47 then 5 when n<177 then 2 when n<477 then 1 else 0 end;
  v_pay:=p_stake*m;
  update public.cash_wallets set balance=balance-p_stake+v_pay, updated_at=now()
    where user_id=u and balance>=p_stake returning balance into v_bal;
  if not found then raise exception 'Solde insuffisant.'; end if;
  insert into public.mb_scratch_plays(user_id,stake,multiplier,payout) values(u,p_stake,m,v_pay);
  return jsonb_build_object('multiplier',m,'payout',v_pay,'balance',v_bal);
end $f$;
revoke all on function public.mb_scratch_play(bigint) from public, anon;
grant execute on function public.mb_scratch_play(bigint) to authenticated;
do $$ begin
  execute replace(pg_get_functiondef('public.mb_crash_advance(text)'::regprocedure), '''8 seconds''', '''5 seconds''');
end $$;
commit;
