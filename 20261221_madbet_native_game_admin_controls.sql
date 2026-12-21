-- MadBet UI/admin catalogue alignment — additive, does not modify wallet/auth/game engines.
BEGIN;
DELETE FROM public.madbet_game_controls WHERE game_key IN (
  'split-x','chicken-highway','infinity-crash','aviashow','nebula-crash','balloonx',
  'air-boss','rocketon','dont-crash','helicopterx','spaceman','cricketx','limbo-rider'
);
INSERT INTO public.madbet_game_controls (game_key,game_label,engine_ready,server_guarded,is_active) VALUES
 ('roulette','Roulette Royale',true,true,true),
 ('blackjack','Blackjack 21',true,true,true),
 ('baccarat','Baccarat Privé',true,true,true),
 ('plinko','Plinko Drop',true,true,true),
 ('dice','Dice Precision',true,true,true),
 ('777','777 Grand Slots',true,true,true),
 ('fruit','Fruit Palace',true,true,true),
 ('gems','Diamond Vault',true,true,true),
 ('lucky-wheel','Lucky Wheel',true,true,true),
 ('live-roulette','Live Roulette',false,true,false),
 ('live-baccarat','Live Baccarat',false,true,false)
ON CONFLICT (game_key) DO UPDATE SET game_label=EXCLUDED.game_label, engine_ready=EXCLUDED.engine_ready, server_guarded=EXCLUDED.server_guarded;
COMMIT;
