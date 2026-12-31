begin;
create table public.mb_casino_plays(id bigint generated always as identity primary key, user_id uuid not null, game text not null,
  choice text not null, stake bigint not null, result int not null, payout bigint not null, created_at timestamptz not null default now());
alter table public.mb_casino_plays enable row level security;
revoke all on public.mb_casino_plays from public, anon, authenticated;
-- Roulette européenne (retour 97,3 %) et Dés (retour 96 %). Mise 1 000 à 100 000 MGA.
create function public.mb_casino_play(p_game text,p_choice text,p_stake bigint) returns jsonb
language plpgsql security definer set search_path='' as $f$
declare u uuid:=auth.uid(); d bytea; n int; size int; m int:=0; v_pay bigint; v_bal bigint;
  red int[]:=array[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36];
begin
  if not exists(select 1 from public.profiles where user_id=u and coalesce(is_suspended,false)=false) then
    raise exception 'Compte introuvable ou suspendu.'; end if;
  if p_stake is null or p_stake<1000 or p_stake>100000 then raise exception 'Mise autorisée : 1 000 à 100 000 MGA.'; end if;
  if p_game='roulette' and p_choice ~ '^(red|black|even|odd|([0-9]|[12][0-9]|3[0-6]))$' then size:=37;
  elsif p_game='dice' and p_choice in ('48','32','12') then size:=100;
  else raise exception 'Choix invalide.'; end if;
  loop d:=extensions.gen_random_bytes(2); n:=get_byte(d,0)*256+get_byte(d,1); exit when n<(65536/size)*size; end loop;
  n:=n%size;
  if p_game='dice' then
    if n<p_choice::int then m:=96/p_choice::int; end if;
  elsif p_choice='red' then if n=any(red) then m:=2; end if;
  elsif p_choice='black' then if n>0 and not n=any(red) then m:=2; end if;
  elsif p_choice='even' then if n>0 and n%2=0 then m:=2; end if;
  elsif p_choice='odd' then if n%2=1 then m:=2; end if;
  elsif n=p_choice::int then m:=36; end if;
  v_pay:=p_stake*m;
  update public.cash_wallets set balance=balance-p_stake+v_pay, updated_at=now()
    where user_id=u and balance>=p_stake returning balance into v_bal;
  if not found then raise exception 'Solde insuffisant.'; end if;
  insert into public.mb_casino_plays(user_id,game,choice,stake,result,payout) values(u,p_game,p_choice,p_stake,n,v_pay);
  return jsonb_build_object('result',n,'payout',v_pay,'balance',v_bal);
end $f$;
revoke all on function public.mb_casino_play(text,text,bigint) from public, anon;
grant execute on function public.mb_casino_play(text,text,bigint) to authenticated;
commit;
