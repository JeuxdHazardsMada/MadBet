-- Lecture seule : mises perdues sur un tour arrêté avant son coefficient prévu (SkyMe/OriZ/ProteX/SpliX)
select b.id as bet_id, b.user_id, b.game, r.round_no, b.stake, r.crash_multiplier,
       public.madbet_v33_multiplier(r.game, extract(epoch from (r.crashed_at-r.started_at))) as coefficient_atteint,
       r.crashed_at
from public.madbet_v30_shared_bets b
join public.madbet_v30_shared_rounds r on r.id=b.round_id
where b.status='lost'
  and r.crashed_at < r.started_at
      + (public.madbet_v33_crash_elapsed(r.game,r.crash_multiplier)-0.05)::double precision * interval '1 second'
order by r.crashed_at desc;
