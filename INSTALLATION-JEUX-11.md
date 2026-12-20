# MadBet — correctif Découvrir / 11 jeux

Ce paquet est un correctif ciblé. Il ne remplace pas le reste du projet.

## Fichiers à remplacer
- `app/index.html`
- `app/app.js`
- `app/styles.css`

## Base Supabase
Vérifier que les migrations natives suivantes sont appliquées dans le projet Supabase, dans l’ordre indiqué :
1. `20261220_madbet_native_wallet_integration.sql`
2. `20261220_madbet_roulette.sql`
3. `20261220_madbet_blackjack.sql`
4. `20261220_madbet_baccarat.sql`
5. `20261220_madbet_instant_games.sql`
6. `20261220_madbet_native_slots.sql`
7. `20261220_madbet_lucky_wheel.sql`

Les migrations doivent être appliquées une seule fois. Elles créent les fonctions RPC, tables d’historique et écritures de portefeuille nécessaires. Ne pas exécuter les fonctions avec une clé service-role dans le navigateur.

## Backend
Le `src/server.js` du projet fourni contient déjà les routes `/api/v1/roulette`, `/blackjack`, `/baccarat`, `/instant`, `/slots` et `/lucky-wheel`. Conserver ce backend et vérifier que `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` (ou `SUPABASE_SECRET_KEY`) sont configurés côté serveur. Redémarrer / redéployer l’API après toute modification serveur.

## Contenu fonctionnel
- Roulette, Blackjack, Baccarat
- Plinko, Dice
- 777 Slots, Fruit Slots, Gems Slots
- Lucky Wheel
- Live Roulette et Live Baccarat sont listés mais restent volontairement désactivés : ils nécessitent un véritable fournisseur Live Dealer, vidéo/table et règlement. Ce correctif ne fabrique pas de faux flux en direct.

Les mises sont limitées à 400–500 000 MGA. Les résultats et le solde sont traités côté serveur via les RPC existantes. L’historique personnel affiche jusqu’à 30 parties selon les endpoints déjà présents.

## Vérifications effectuées
- `node --check app/app.js`
- `node --check src/server.js` (backend inchangé)

Ce paquet n’a pas accès à votre instance Supabase ni à votre hébergement : il ne peut donc pas confirmer l’application des migrations en production. Après déploiement, tester chaque jeu avec un compte de test et un petit montant.
