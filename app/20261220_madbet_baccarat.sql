-- MadBet Native Baccarat / Punto Banco. Additive only; reuses existing wallet tables.
begin;
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.madbet_baccarat_rounds (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete restrict,
 reference text not null unique,
 stake bigint not null check (stake between 400 and 500000),
 bet text not null check (bet in ('player','banker','tie')),
 player_cards smallint[] not null,
 banker_cards smallint[] not null,
 player_total smallint not null check (player_total between 0 and 9),
 banker_total smallint not null check (banker_total between 0 and 9),
 winner text not null check (winner in ('player','banker','tie')),
 payout bigint not null default 0 check (payout >= 0),
 net_result bigint not null,
 balance_after bigint not null check (balance_after >= 0),
 created_at timestamptz not null default clock_timestamp()
);
create index if not exists madbet_baccarat_user_recent_idx on public.madbet_baccarat_rounds(user_id,created_at desc);
alter table public.madbet_baccarat_rounds enable row level security;
revoke all on public.madbet_baccarat_rounds from public,anon,authenticated;
grant select on public.madbet_baccarat_rounds to authenticated;
drop policy if exists madbet_baccarat_select_own on public.madbet_baccarat_rounds;
create policy madbet_baccarat_select_own on public.madbet_baccarat_rounds for select to authenticated using (user_id=(select auth.uid()));

create or replace function public.madbet_baccarat_bet(p_user_id uuid,p_reference text,p_stake bigint,p_bet text)
returns jsonb language plpgsql security definer set search_path='' as $function$
declare
 v_balance bigint; v_cards smallint[]; v_player smallint[]; v_banker smallint[];
 v_pt integer; v_bt integer; v_pthird integer; v_winner text; v_payout bigint:=0; v_net bigint; v_after bigint;
 v_bytes bytea; v_existing public.madbet_baccarat_rounds%rowtype;
begin
 if coalesce(auth.role(),'') <> 'service_role' then raise exception 'Accès réservé au serveur MadBet.' using errcode='42501'; end if;
 if p_user_id is null or p_reference is null or p_reference !~ '^[A-Za-z0-9:_-]{8,80}$' or p_stake is null or p_stake<400 or p_stake>500000 or p_bet not in ('player','banker','tie') then
  raise exception 'Paramètres de pari Baccarat invalides.' using errcode='22023'; end if;
 select * into v_existing from public.madbet_baccarat_rounds where reference=p_reference;
 if found then
  if v_existing.user_id<>p_user_id or v_existing.stake<>p_stake or v_existing.bet<>p_bet then raise exception 'Référence déjà utilisée.'; end if;
  return jsonb_build_object('reference',v_existing.reference,'stake',v_existing.stake,'bet',v_existing.bet,'playerCards',v_existing.player_cards,'bankerCards',v_existing.banker_cards,'playerTotal',v_existing.player_total,'bankerTotal',v_existing.banker_total,'winner',v_existing.winner,'payout',v_existing.payout,'netResult',v_existing.net_result,'balanceAfter',v_existing.balance_after,'replayed',true);
 end if;
 select balance into v_balance from public.cash_wallets where user_id=p_user_id for update;
 if not found then raise exception 'Solde introuvable.'; end if;
 if v_balance<p_stake then raise exception 'Solde insuffisant pour cette mise.'; end if;
 -- Secure server-side card sampling; ranks 0..12 map to A,2..10,J,Q,K.
 v_bytes:=extensions.gen_random_bytes(6);
 v_cards:=array[(get_byte(v_bytes,0)%52)::smallint,(get_byte(v_bytes,1)%52)::smallint,(get_byte(v_bytes,2)%52)::smallint,(get_byte(v_bytes,3)%52)::smallint,(get_byte(v_bytes,4)%52)::smallint,(get_byte(v_bytes,5)%52)::smallint];
 v_player:=array[v_cards[1],v_cards[3]]; v_banker:=array[v_cards[2],v_cards[4]];
 v_pt:=((case when mod(v_player[1],13)=0 then 1 when mod(v_player[1],13)>=9 then 0 else mod(v_player[1],13)+1 end)+(case when mod(v_player[2],13)=0 then 1 when mod(v_player[2],13)>=9 then 0 else mod(v_player[2],13)+1 end))%10;
 v_bt:=((case when mod(v_banker[1],13)=0 then 1 when mod(v_banker[1],13)>=9 then 0 else mod(v_banker[1],13)+1 end)+(case when mod(v_banker[2],13)=0 then 1 when mod(v_banker[2],13)>=9 then 0 else mod(v_banker[2],13)+1 end))%10;
 if v_pt<8 and v_bt<8 then
  if v_pt<=5 then
   v_pthird:=case when mod(v_cards[5],13)=0 then 1 when mod(v_cards[5],13)>=9 then 0 else mod(v_cards[5],13)+1 end;
   v_player:=array_append(v_player,v_cards[5]); v_pt:=(v_pt+v_pthird)%10;
   if v_bt<=2 or (v_bt=3 and v_pthird<>8) or (v_bt=4 and v_pthird between 2 and 7) or (v_bt=5 and v_pthird between 4 and 7) or (v_bt=6 and v_pthird between 6 and 7) then
    v_banker:=array_append(v_banker,v_cards[6]);
    v_bt:=(v_bt+(case when mod(v_cards[6],13)=0 then 1 when mod(v_cards[6],13)>=9 then 0 else mod(v_cards[6],13)+1 end))%10;
   end if;
  elsif v_bt<=5 then
   v_banker:=array_append(v_banker,v_cards[5]);
   v_bt:=(v_bt+(case when mod(v_cards[5],13)=0 then 1 when mod(v_cards[5],13)>=9 then 0 else mod(v_cards[5],13)+1 end))%10;
  end if;
 end if;
 v_winner:=case when v_pt>v_bt then 'player' when v_bt>v_pt then 'banker' else 'tie' end;
 if p_bet=v_winner then
  v_payout:=case p_bet when 'player' then p_stake*2 when 'banker' then floor(p_stake*1.95)::bigint else p_stake*9 end;
 end if;
 v_net:=v_payout-p_stake; v_after:=v_balance-p_stake+v_payout;
 update public.cash_wallets set balance=v_after,updated_at=clock_timestamp() where user_id=p_user_id;
 insert into public.cash_transactions(user_id,reference,kind,method,amount,status,admin_note,created_at,updated_at)
 values(p_user_id,'baccarat:'||p_reference,'bet','baccarat',p_stake,'completed','MadBet Native Baccarat mise',clock_timestamp(),clock_timestamp());
 if v_payout>0 then
  insert into public.cash_transactions(user_id,reference,kind,method,amount,status,admin_note,created_at,updated_at)
  values(p_user_id,'baccarat-win:'||p_reference,'win','baccarat',v_payout,'completed','MadBet Native Baccarat gain',clock_timestamp(),clock_timestamp());
 end if;
 insert into public.madbet_baccarat_rounds(user_id,reference,stake,bet,player_cards,banker_cards,player_total,banker_total,winner,payout,net_result,balance_after)
 values(p_user_id,p_reference,p_stake,p_bet,v_player,v_banker,v_pt,v_bt,v_winner,v_payout,v_net,v_after);
 return jsonb_build_object('reference',p_reference,'stake',p_stake,'bet',p_bet,'playerCards',v_player,'bankerCards',v_banker,'playerTotal',v_pt,'bankerTotal',v_bt,'winner',v_winner,'payout',v_payout,'netResult',v_net,'balanceAfter',v_after,'replayed',false);
end;
$function$;
revoke all on function public.madbet_baccarat_bet(uuid,text,bigint,text) from public,anon,authenticated;
grant execute on function public.madbet_baccarat_bet(uuid,text,bigint,text) to service_role;
commit;
