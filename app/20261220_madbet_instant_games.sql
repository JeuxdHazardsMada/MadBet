-- MadBet Native Plinko + Dice. Additive migration; reuses existing cash_wallets/cash_transactions.
begin;
create extension if not exists pgcrypto with schema extensions;
create table if not exists public.madbet_plinko_rounds (
 id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete restrict,
 reference text not null unique, stake bigint not null check(stake between 400 and 500000), risk text not null check(risk in('low','medium','high')),
 slot smallint not null check(slot between 0 and 8), multiplier numeric(8,2) not null, payout bigint not null check(payout>=0), net_result bigint not null,
 balance_after bigint not null check(balance_after>=0), created_at timestamptz not null default clock_timestamp()
);
create index if not exists madbet_plinko_user_recent_idx on public.madbet_plinko_rounds(user_id,created_at desc);
alter table public.madbet_plinko_rounds enable row level security;
revoke all on public.madbet_plinko_rounds from public,anon,authenticated;
grant select on public.madbet_plinko_rounds to authenticated;
drop policy if exists madbet_plinko_select_own on public.madbet_plinko_rounds;
create policy madbet_plinko_select_own on public.madbet_plinko_rounds for select to authenticated using(user_id=(select auth.uid()));

create table if not exists public.madbet_dice_rounds (
 id bigint generated always as identity primary key, user_id uuid not null references auth.users(id) on delete restrict,
 reference text not null unique, stake bigint not null check(stake between 400 and 500000), target smallint not null check(target between 2 and 98),
 direction text not null check(direction in('over','under')), roll smallint not null check(roll between 0 and 99), won boolean not null,
 payout bigint not null check(payout>=0), net_result bigint not null, balance_after bigint not null check(balance_after>=0),
 created_at timestamptz not null default clock_timestamp()
);
create index if not exists madbet_dice_user_recent_idx on public.madbet_dice_rounds(user_id,created_at desc);
alter table public.madbet_dice_rounds enable row level security;
revoke all on public.madbet_dice_rounds from public,anon,authenticated;
grant select on public.madbet_dice_rounds to authenticated;
drop policy if exists madbet_dice_select_own on public.madbet_dice_rounds;
create policy madbet_dice_select_own on public.madbet_dice_rounds for select to authenticated using(user_id=(select auth.uid()));

create or replace function public.madbet_plinko_drop(p_user_id uuid,p_reference text,p_stake bigint,p_risk text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare v_balance bigint; v_after bigint; v_slot integer:=0; v_i integer; v_mult numeric; v_payout bigint; v_bytes bytea; v_existing public.madbet_plinko_rounds%rowtype;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Accès réservé au serveur MadBet.' using errcode='42501'; end if;
 if p_user_id is null or p_reference is null or p_reference !~ '^[A-Za-z0-9:_-]{8,80}$' or p_stake is null or p_stake not between 400 and 500000 or p_risk is null or p_risk not in('low','medium','high') then raise exception 'Paramètres Plinko invalides.'; end if;
 select * into v_existing from public.madbet_plinko_rounds where reference=p_reference;
 if found then if v_existing.user_id<>p_user_id or v_existing.stake<>p_stake or v_existing.risk<>p_risk then raise exception 'Référence déjà utilisée.'; end if;
 return jsonb_build_object('reference',v_existing.reference,'stake',v_existing.stake,'risk',v_existing.risk,'slot',v_existing.slot,'multiplier',v_existing.multiplier,'payout',v_existing.payout,'netResult',v_existing.net_result,'balanceAfter',v_existing.balance_after,'replayed',true); end if;
 select balance into v_balance from public.cash_wallets where user_id=p_user_id for update;
 if not found then raise exception 'Solde introuvable.'; end if; if v_balance<p_stake then raise exception 'Solde insuffisant pour cette mise.'; end if;
 -- Eight cryptographic bits determine the landing bucket (0..8).
 for v_i in 1..8 loop v_bytes:=extensions.gen_random_bytes(1); v_slot:=v_slot+(get_byte(v_bytes,0)&1); end loop;
 v_mult:=case p_risk when 'low' then (array[5.60,2.10,1.10,1.00,0.50,1.00,1.10,2.10,5.60])[v_slot+1] when 'medium' then (array[13.00,3.00,1.30,0.70,0.40,0.70,1.30,3.00,13.00])[v_slot+1] else (array[29.00,4.00,1.50,0.30,0.20,0.30,1.50,4.00,29.00])[v_slot+1] end;
 v_payout:=floor(p_stake*v_mult)::bigint; v_after:=v_balance-p_stake+v_payout;
 update public.cash_wallets set balance=v_after,updated_at=clock_timestamp() where user_id=p_user_id;
 insert into public.cash_transactions(user_id,reference,kind,method,amount,status,admin_note,created_at,updated_at) values(p_user_id,'plinko:'||p_reference,'bet','plinko',p_stake,'completed','MadBet Native Plinko mise',clock_timestamp(),clock_timestamp());
 if v_payout>0 then insert into public.cash_transactions(user_id,reference,kind,method,amount,status,admin_note,created_at,updated_at) values(p_user_id,'plinko-win:'||p_reference,'win','plinko',v_payout,'completed','MadBet Native Plinko gain',clock_timestamp(),clock_timestamp()); end if;
 insert into public.madbet_plinko_rounds(user_id,reference,stake,risk,slot,multiplier,payout,net_result,balance_after) values(p_user_id,p_reference,p_stake,p_risk,v_slot,v_mult,v_payout,v_payout-p_stake,v_after);
 return jsonb_build_object('reference',p_reference,'stake',p_stake,'risk',p_risk,'slot',v_slot,'multiplier',v_mult,'payout',v_payout,'netResult',v_payout-p_stake,'balanceAfter',v_after,'replayed',false);
end; $fn$;
revoke all on function public.madbet_plinko_drop(uuid,text,bigint,text) from public,anon,authenticated;
grant execute on function public.madbet_plinko_drop(uuid,text,bigint,text) to service_role;

create or replace function public.madbet_dice_roll(p_user_id uuid,p_reference text,p_stake bigint,p_target integer,p_direction text)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare v_balance bigint; v_after bigint; v_roll integer; v_won boolean; v_payout bigint:=0; v_existing public.madbet_dice_rounds%rowtype; v_bytes bytea;
begin
 if coalesce(auth.role(),'')<>'service_role' then raise exception 'Accès réservé au serveur MadBet.' using errcode='42501'; end if;
 if p_user_id is null or p_reference is null or p_reference !~ '^[A-Za-z0-9:_-]{8,80}$' or p_stake is null or p_stake not between 400 and 500000 or p_target is null or p_target not between 2 and 98 or p_direction is null or p_direction not in('over','under') then raise exception 'Paramètres Dice invalides.'; end if;
 select * into v_existing from public.madbet_dice_rounds where reference=p_reference;
 if found then if v_existing.user_id<>p_user_id or v_existing.stake<>p_stake or v_existing.target<>p_target or v_existing.direction<>p_direction then raise exception 'Référence déjà utilisée.'; end if;
 return jsonb_build_object('reference',v_existing.reference,'stake',v_existing.stake,'target',v_existing.target,'direction',v_existing.direction,'roll',v_existing.roll,'won',v_existing.won,'payout',v_existing.payout,'netResult',v_existing.net_result,'balanceAfter',v_existing.balance_after,'replayed',true); end if;
 select balance into v_balance from public.cash_wallets where user_id=p_user_id for update;
 if not found then raise exception 'Solde introuvable.'; end if; if v_balance<p_stake then raise exception 'Solde insuffisant pour cette mise.'; end if;
 v_bytes:=extensions.gen_random_bytes(4); v_roll:=mod((get_byte(v_bytes,0)::bigint*16777216+get_byte(v_bytes,1)::bigint*65536+get_byte(v_bytes,2)::bigint*256+get_byte(v_bytes,3)::bigint),100)::integer;
 v_won:=case p_direction when 'over' then v_roll>p_target else v_roll<p_target end;
 if v_won then v_payout:=floor(p_stake*98.0/(98-p_target))::bigint; end if;
 v_after:=v_balance-p_stake+v_payout;
 update public.cash_wallets set balance=v_after,updated_at=clock_timestamp() where user_id=p_user_id;
 insert into public.cash_transactions(user_id,reference,kind,method,amount,status,admin_note,created_at,updated_at) values(p_user_id,'dice:'||p_reference,'bet','dice',p_stake,'completed','MadBet Native Dice mise',clock_timestamp(),clock_timestamp());
 if v_payout>0 then insert into public.cash_transactions(user_id,reference,kind,method,amount,status,admin_note,created_at,updated_at) values(p_user_id,'dice-win:'||p_reference,'win','dice',v_payout,'completed','MadBet Native Dice gain',clock_timestamp(),clock_timestamp()); end if;
 insert into public.madbet_dice_rounds(user_id,reference,stake,target,direction,roll,won,payout,net_result,balance_after) values(p_user_id,p_reference,p_stake,p_target,p_direction,v_roll,v_won,v_payout,v_payout-p_stake,v_after);
 return jsonb_build_object('reference',p_reference,'stake',p_stake,'target',p_target,'direction',p_direction,'roll',v_roll,'won',v_won,'payout',v_payout,'netResult',v_payout-p_stake,'balanceAfter',v_after,'replayed',false);
end; $fn$;
revoke all on function public.madbet_dice_roll(uuid,text,bigint,integer,text) from public,anon,authenticated;
grant execute on function public.madbet_dice_roll(uuid,text,bigint,integer,text) to service_role;
commit;
