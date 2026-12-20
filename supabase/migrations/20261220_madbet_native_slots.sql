-- MadBet Native Slots: 777, Fruit, Gems. Additive migration; reuses cash_wallets/cash_transactions.
begin;
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.madbet_slot_rounds (
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete restrict,
 reference text not null unique,
 game text not null check(game in ('777','fruit','gems')),
 stake bigint not null check(stake between 400 and 500000),
 reel_1 text not null, reel_2 text not null, reel_3 text not null,
 winning_symbol text,
 multiplier numeric(8,2) not null check(multiplier>=0),
 payout bigint not null check(payout>=0), net_result bigint not null,
 balance_after bigint not null check(balance_after>=0),
 created_at timestamptz not null default clock_timestamp()
);
create index if not exists madbet_slot_user_recent_idx on public.madbet_slot_rounds(user_id,game,created_at desc);
alter table public.madbet_slot_rounds enable row level security;
revoke all on public.madbet_slot_rounds from public,anon,authenticated;
grant select on public.madbet_slot_rounds to authenticated;
drop policy if exists madbet_slot_select_own on public.madbet_slot_rounds;
create policy madbet_slot_select_own on public.madbet_slot_rounds for select to authenticated using(user_id=(select auth.uid()));

create or replace function public.madbet_slots_spin(p_user_id uuid,p_reference text,p_stake bigint,p_game text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 v_balance bigint; v_after bigint; v_payout bigint:=0; v_mult numeric:=0;
 v_a integer; v_b integer; v_c integer; v_symbols text[]:=array['CHERRY','LEMON','ORANGE','GRAPE','GEM','SEVEN'];
 v_weights integer[]; v_r1 text; v_r2 text; v_r3 text; v_win text; v_i integer; v_bytes bytea;
 v_existing public.madbet_slot_rounds%rowtype;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Accès réservé au serveur MadBet.' using errcode='42501'; end if;
 if p_user_id is null or p_reference is null or p_reference !~ '^[A-Za-z0-9:_-]{8,80}$' or p_stake is null or p_stake not between 400 and 500000 or p_game is null or p_game not in ('777','fruit','gems') then raise exception 'Paramètres machine à sous invalides.'; end if;
 select * into v_existing from public.madbet_slot_rounds where reference=p_reference;
 if found then
  if v_existing.user_id<>p_user_id or v_existing.stake<>p_stake or v_existing.game<>p_game then raise exception 'Référence déjà utilisée.'; end if;
  return jsonb_build_object('reference',v_existing.reference,'game',v_existing.game,'stake',v_existing.stake,'reels',jsonb_build_array(v_existing.reel_1,v_existing.reel_2,v_existing.reel_3),'winningSymbol',v_existing.winning_symbol,'multiplier',v_existing.multiplier,'payout',v_existing.payout,'netResult',v_existing.net_result,'balanceAfter',v_existing.balance_after,'replayed',true);
 end if;
 select balance into v_balance from public.cash_wallets where user_id=p_user_id for update;
 if not found then raise exception 'Solde introuvable.'; end if;
 if v_balance<p_stake then raise exception 'Solde insuffisant pour cette mise.'; end if;
 -- Game-specific symbol distributions. Server-side cryptographic random bytes select each reel.
 v_weights:=case p_game when '777' then array[24,22,18,15,13,8] when 'fruit' then array[30,25,20,13,8,4] else array[24,20,18,16,14,8] end;
 for v_i in 1..3 loop
  v_bytes:=extensions.gen_random_bytes(4);
  declare v_roll integer:=mod((get_byte(v_bytes,0)::bigint*16777216+get_byte(v_bytes,1)::bigint*65536+get_byte(v_bytes,2)::bigint*256+get_byte(v_bytes,3)::bigint),100)::integer; v_sum integer:=0; v_idx integer:=1;
  begin
   while v_idx<=6 loop v_sum:=v_sum+v_weights[v_idx]; exit when v_roll<v_sum; v_idx:=v_idx+1; end loop;
   if v_i=1 then v_r1:=v_symbols[v_idx]; elsif v_i=2 then v_r2:=v_symbols[v_idx]; else v_r3:=v_symbols[v_idx]; end if;
  end;
 end loop;
 if v_r1=v_r2 and v_r2=v_r3 then
  v_win:=v_r1;
  v_mult:=case v_win when 'CHERRY' then 2 when 'LEMON' then 3 when 'ORANGE' then 5 when 'GRAPE' then 8 when 'GEM' then 20 when 'SEVEN' then case p_game when '777' then 100 when 'fruit' then 60 else 80 end else 0 end;
  v_payout:=floor(p_stake*v_mult)::bigint;
 end if;
 v_after:=v_balance-p_stake+v_payout;
 update public.cash_wallets set balance=v_after,updated_at=clock_timestamp() where user_id=p_user_id;
 insert into public.cash_transactions(user_id,reference,kind,method,amount,status,admin_note,created_at,updated_at) values(p_user_id,'slots:'||p_reference,'bet','slots-'||p_game,p_stake,'completed','MadBet Native Slots mise',clock_timestamp(),clock_timestamp());
 if v_payout>0 then insert into public.cash_transactions(user_id,reference,kind,method,amount,status,admin_note,created_at,updated_at) values(p_user_id,'slots-win:'||p_reference,'win','slots-'||p_game,v_payout,'completed','MadBet Native Slots gain',clock_timestamp(),clock_timestamp()); end if;
 insert into public.madbet_slot_rounds(user_id,reference,game,stake,reel_1,reel_2,reel_3,winning_symbol,multiplier,payout,net_result,balance_after) values(p_user_id,p_reference,p_game,p_stake,v_r1,v_r2,v_r3,v_win,v_mult,v_payout,v_payout-p_stake,v_after);
 return jsonb_build_object('reference',p_reference,'game',p_game,'stake',p_stake,'reels',jsonb_build_array(v_r1,v_r2,v_r3),'winningSymbol',v_win,'multiplier',v_mult,'payout',v_payout,'netResult',v_payout-p_stake,'balanceAfter',v_after,'replayed',false);
end; $fn$;
revoke all on function public.madbet_slots_spin(uuid,text,bigint,text) from public,anon,authenticated;
grant execute on function public.madbet_slots_spin(uuid,text,bigint,text) to service_role;
commit;
