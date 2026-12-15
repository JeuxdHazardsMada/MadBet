-- KENOD MG: serveur autoritaire, wallet cash_wallets, RNG pgcrypto et historique privé.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.klsbet_keno_payouts (
  selected_count integer not null check (selected_count between 1 and 10),
  matches integer not null check (matches between 0 and 10),
  multiplier numeric(12,4) not null default 0 check (multiplier >= 0 and multiplier <= 10000),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key(selected_count,matches)
);
-- Table de paiement initiale conservatrice, modifiable par l'administrateur dans Supabase.
insert into public.klsbet_keno_payouts(selected_count,matches,multiplier)
select s,m,case when m=s and s>=2 then (s*2)::numeric else 0 end
from generate_series(1,10) s cross join generate_series(0,10) m where m<=s
on conflict(selected_count,matches) do nothing;

create table if not exists public.klsbet_keno_draws (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id),
 created_at timestamptz not null default now(), selected_numbers integer[] not null,
 drawn_numbers integer[] not null, matches integer not null, stake bigint not null,
 multiplier numeric(12,4) not null, payout bigint not null, balance_after bigint not null,
 client_seed text not null, nonce bigint not null, server_seed text not null,
 server_seed_hash text not null, algorithm text not null default 'HMAC-SHA256 + Fisher-Yates v1',
 constraint keno_selected_valid check(cardinality(selected_numbers) between 1 and 10),
 constraint keno_drawn_valid check(cardinality(drawn_numbers)=10)
);
create index if not exists klsbet_keno_user_created_idx on public.klsbet_keno_draws(user_id,created_at desc);
alter table public.klsbet_keno_draws enable row level security;
revoke all on public.klsbet_keno_draws from anon,authenticated;
revoke all on public.klsbet_keno_payouts from anon,authenticated;

create or replace function public.klsbet_keno_play(p_selected_numbers integer[],p_stake bigint,p_client_seed text default 'klsbet-client')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
 v_uid uuid:=auth.uid(); v_seed text; v_hash text; v_nonce bigint; v_pool integer[]:=array(select generate_series(1,40));
 v_draw integer[]:='{}'; v_i integer; v_j integer; v_tmp integer; v_block bytea; v_counter integer:=0;
 v_matches integer; v_mult numeric(12,4); v_payout bigint; v_balance bigint;
begin
 if v_uid is null then raise exception 'Connexion requise.'; end if;
 if not exists(select 1 from public.profiles where user_id=v_uid and is_suspended=false) then raise exception 'Compte suspendu ou profil introuvable.'; end if;
 if p_selected_numbers is null or cardinality(p_selected_numbers) not between 1 and 10 then raise exception 'Choisissez de 1 à 10 numéros.'; end if;
 if (select count(distinct n) from unnest(p_selected_numbers) n)<>cardinality(p_selected_numbers) or exists(select 1 from unnest(p_selected_numbers) n where n<1 or n>40) then raise exception 'Sélection de numéros invalide.'; end if;
 if p_stake is null or p_stake<100 or p_stake>1000000 then raise exception 'Mise invalide (100 à 1 000 000 MGA).'; end if;
 if p_client_seed is null or length(p_client_seed)>128 then raise exception 'Client seed invalide.'; end if;
 select coalesce(max(nonce),0)+1 into v_nonce from public.klsbet_keno_draws where user_id=v_uid;
 v_seed:=encode(extensions.gen_random_bytes(32),'hex');
 v_hash:=encode(extensions.digest(v_seed,'sha256'),'hex');
 -- Fisher-Yates piloté par un flux HMAC-SHA256 déterministe dérivé des seeds.
 for v_i in reverse 40..2 loop
   v_block:=extensions.hmac(convert_to(p_client_seed||':'||v_nonce::text||':'||v_counter::text,'UTF8'),convert_to(v_seed,'UTF8'),'sha256');
   v_j:=((get_byte(v_block,0)::bigint*16777216::bigint + get_byte(v_block,1)::bigint*65536::bigint + get_byte(v_block,2)::bigint*256::bigint + get_byte(v_block,3)::bigint) % v_i::bigint)::integer + 1;
   v_tmp:=v_pool[v_i];v_pool[v_i]:=v_pool[v_j];v_pool[v_j]:=v_tmp;v_counter:=v_counter+1;
 end loop;
 v_draw:=v_pool[1:10];
 select count(*) into v_matches from unnest(p_selected_numbers) n where n=any(v_draw);
 select multiplier into v_mult from public.klsbet_keno_payouts where selected_count=cardinality(p_selected_numbers) and matches=v_matches and enabled;
 if v_mult is null then raise exception 'Tableau de paiement non configuré pour ce résultat.'; end if;
 select balance into v_balance from public.cash_wallets where user_id=v_uid for update;
 if coalesce(v_balance,0)<p_stake then raise exception 'Solde insuffisant.'; end if;
 v_payout:=floor(p_stake*v_mult)::bigint;
 update public.cash_wallets set balance=balance-p_stake+v_payout,updated_at=now() where user_id=v_uid returning balance into v_balance;
 insert into public.klsbet_keno_draws(user_id,selected_numbers,drawn_numbers,matches,stake,multiplier,payout,balance_after,client_seed,nonce,server_seed,server_seed_hash)
 values(v_uid,p_selected_numbers,v_draw,v_matches,p_stake,v_mult,v_payout,v_balance,p_client_seed,v_nonce,v_seed,v_hash);
 return jsonb_build_object('drawn_numbers',v_draw,'matches',v_matches,'stake',p_stake,'multiplier',v_mult,'payout',v_payout,'balance',v_balance,'client_seed',p_client_seed,'nonce',v_nonce,'server_seed',v_seed,'server_seed_hash',v_hash,'algorithm','HMAC-SHA256 + Fisher-Yates v1');
end; $$;

create or replace function public.klsbet_keno_history(p_limit integer default 5,p_offset integer default 0)
returns setof jsonb language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null then raise exception 'Connexion requise.'; end if;
 return query select jsonb_build_object('id',d.id,'created_at',d.created_at,'selected_numbers',d.selected_numbers,'drawn_numbers',d.drawn_numbers,'matches',d.matches,'stake',d.stake,'multiplier',d.multiplier,'payout',d.payout,'balance_after',d.balance_after,'server_seed_hash',d.server_seed_hash)
 from public.klsbet_keno_draws d where d.user_id=auth.uid() order by d.created_at desc limit least(greatest(coalesce(p_limit,5),1),5) offset greatest(coalesce(p_offset,0),0);
end; $$;
revoke all on function public.klsbet_keno_play(integer[],bigint,text) from public,anon;
revoke all on function public.klsbet_keno_history(integer,integer) from public,anon;
grant execute on function public.klsbet_keno_play(integer[],bigint,text) to authenticated;
grant execute on function public.klsbet_keno_history(integer,integer) to authenticated;
