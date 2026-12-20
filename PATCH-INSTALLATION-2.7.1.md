# MadBet v2.7.1 — correctif Jeux natifs

## Ce que corrige ce patch
- Remplace les cartes « CATALOGUÉ » qui affichaient les alertes des captures par les interfaces natives jouables.
- Branche les 9 jeux RNG sur les routes API déjà présentes dans `src/server.js` :
  Roulette, Blackjack, Baccarat, Plinko, Dice, 777, Fruit, Gems et Lucky Wheel.
- Ajoute les formulaires de mise, résultats, historique et actions Blackjack.
- Laisse Live Roulette et Live Baccarat verrouillés : ils nécessitent un véritable fournisseur Live Dealer (flux vidéo, tables et règlement). Aucun faux direct n'est affiché.
- Met à jour la version applicative en 2.7.1.

## Fichiers à remplacer
Remplacer à la racine du dépôt les fichiers `index.html`, `app.js`, `styles.css`, `manifest.json` et `package.json` fournis dans ce patch.

## Base de données Supabase — obligatoire
Exécuter une seule fois dans Supabase SQL Editor, dans cet ordre :
1. `supabase/migrations/20261220_madbet_native_wallet_integration.sql`
2. `supabase/migrations/20261220_madbet_roulette.sql`
3. `supabase/migrations/20261220_madbet_blackjack.sql`
4. `supabase/migrations/20261220_madbet_baccarat.sql`
5. `supabase/migrations/20261220_madbet_instant_games.sql`
6. `supabase/migrations/20261220_madbet_native_slots.sql`
7. `supabase/migrations/20261220_madbet_lucky_wheel.sql`

Ces migrations utilisent le portefeuille `public.cash_wallets` existant. Ne pas créer un deuxième portefeuille.

## API de production — obligatoire
Déployer le backend Node du dépôt (il contient déjà les routeurs `/api/v1/...`) et vérifier :
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (secret uniquement côté serveur)
- `FRONTEND_ORIGIN` autorisant le domaine MadBet.
- `window.MadBet_API_URL` doit pointer vers l'URL publique du backend suivie de `/api` si le backend n'est pas servi sur le même domaine.

Ne jamais mettre la clé `SUPABASE_SERVICE_ROLE_KEY` dans le navigateur.

## Vérifications avant activation
1. Vérifier `/api/health`.
2. Se connecter avec un compte de test authentifié.
3. Vérifier chaque jeu avec une mise de test conforme aux limites 400–500 000 MGA.
4. Vérifier le solde, l'historique, les refus de solde insuffisant et l'isolation entre deux comptes.
5. Tester les migrations et les jeux d'abord en environnement de préproduction.

Le code ne peut pas être connecté ni testé contre votre projet Supabase/serveur de production depuis ce ZIP. La mise en production n'est donc pas déclarée « vérifiée » tant que les étapes ci-dessus ne sont pas exécutées.
