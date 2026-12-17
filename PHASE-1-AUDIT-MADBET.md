# MadBet MG — Phase 1 : audit du moteur backend

Date : 17 décembre 2026  
Projet audité : `MadBet Team.zip` — version `2.4.38`

## Périmètre inspecté

- `src/server.js`, `src/supabase.js`
- `app.js`, `app/app.js`
- migrations `20261217_madbet_v29_distinct_games.sql`, `v30_shared_rounds.sql`, `v33_distinct_engines.sql`, `v34_always_on_four_games.sql`, `v34_always_on_shared_crash_scheduler.sql`
- migration portefeuille MGA `20261215_madbet_cash_wallet_foundation.sql`
- appels RPC du frontend et documentation d'installation v2.4.38

## Architecture réellement trouvée

- Tables partagées : `madbet_v30_shared_rounds` et `madbet_v30_shared_bets`.
- Lecture/état : `madbet_v33_state(p_game)`.
- Placement : `madbet_v30_place_bet(p_game,p_slot,p_stake)`.
- Cashout : `madbet_v33_cashout(p_bet_id)`.
- Historique des mises personnelles : `madbet_v30_my_history(p_game,p_limit)`.
- Scheduler Node : `madbet_v34_scheduler_tick()` appelé toutes les secondes.
- Scheduler PostgreSQL : `madbet_v34_tick_all()` planifié chaque minute par pg_cron.
- Les quatre identifiants de jeu autorisés dans les tables sont `splix`, `oriz`, `protex`, `skyme`.

## Constats et risques

### P1 — Trois chemins peuvent faire avancer/créer les manches

1. `madbet_v33_state` prend un advisory lock, crée une manche si aucune n'existe, démarre une manche, constate le crash et finalise une manche.
2. `madbet_v34_scheduler_tick` pilote les quatre jeux depuis Node.js chaque seconde.
3. `madbet_v34_tick_all` pilote également les quatre jeux via pg_cron chaque minute.

Les advisory locks et l'index unique partiel réduisent les risques de courses et de manches actives en double. Néanmoins, la responsabilité du cycle de vie est répartie entre une RPC appelée par chaque client et deux schedulers. Cela complique l'observabilité et rend la lecture d'état non pure. Recommandation : un seul chemin serveur autoritaire pour les transitions; les RPC client doivent lire l'état et accepter les actions sans piloter le cycle.

### P1 — La preuve affichée n'utilise pas réellement le nonce

`madbet_v30_crash_point(seed)` calcule le résultat à partir de SHA-256 du seed seul. Le `round_no` est exposé dans l'historique comme `seed_nonce`, mais il n'entre pas dans le calcul du résultat. Aucun `client_seed` n'est visible dans ce schéma. Le hash du seed constitue un engagement préalable, mais la preuve actuelle n'est pas une construction complète seed + nonce vérifiable selon les exigences du prompt. Ne pas présenter le nonce actuel comme un élément cryptographique effectivement utilisé.

### P1 — Synchronisation client par polling intensif

`app.js` et `app/app.js` appellent `madbet_v33_state` toutes les 500 ms. Aucune publication Realtime de `madbet_v30_shared_rounds` ou `madbet_v30_shared_bets` n'a été trouvée dans les migrations examinées. Cela multiplie les appels RPC et fait intervenir la fonction d'état mutatrice à chaque rafraîchissement.

### P2 — Contrôle du scheduler incomplet dans le health check

Le serveur expose l'état du scheduler dans `/api/health`, mais il exécute une seule RPC partagée pour les quatre jeux puis marque les quatre entrées comme réussies. Les horodatages des quatre jeux ne sont donc pas des confirmations indépendantes. Le statut peut aussi rester trompeur si le dernier succès est ancien.

### Points positifs vérifiés statiquement

- Les tables de manches et de mises ont RLS activé et aucun accès direct `anon`/`authenticated` n'est accordé sur les tables.
- Les RPC de mise et cashout sont `SECURITY DEFINER`, avec `search_path=''` et des droits d'exécution limités à `authenticated`.
- Le placement vérifie le compte, la fenêtre de mise, le solde et verrouille le portefeuille. L'insertion de la mise et le débit sont dans la même transaction SQL. La contrainte unique `(round_id,user_id,slot)` protège contre un second placement sur le même emplacement; en cas d'échec de contrainte, le débit transactionnel est annulé.
- Le cashout verrouille la mise, vérifie son propriétaire et son statut, puis marque la mise et crédite le portefeuille dans la même transaction SQL.
- La clé `SERVICE_ROLE` n'est référencée que dans le backend Node et dans `.env.example`, pas dans les fichiers frontend examinés.
- Les fonctions de cashout et de mise utilisées par le frontend correspondent aux migrations présentes.

## Tests effectués

- `node --check src/server.js` : OK
- `node --check app.js` : OK
- `node --check app/app.js` : OK
- Inspection statique des appels RPC, des droits SQL, des verrous, des contraintes et des références de clés : effectuée.

## Tests non effectués / non déclarés réussis

Aucun accès aux secrets ni à un projet Supabase de production n'est fourni dans le ZIP. Les tests réels multi-comptes, SQL transactionnels, scheduler hébergé, pg_cron, Realtime, cashout, paiement et reprise après redémarrage n'ont donc pas été exécutés. Aucune affirmation de fonctionnement 24/7 ou de paiement en production n'est faite sur la seule base du code source.

## Décision Phase 1

Audit terminé. Aucun fichier de production ni aucune migration existante n'a été modifié pendant cette phase d'audit. Les soldes, comptes, Auth, dépôts/retraits, JetAv et AviaD sont restés hors périmètre. Les correctifs doivent être livrés dans une migration additive après validation du modèle cible, sans supprimer les RPC historiques utilisées par d'autres composants.
