# MadBet — Étape 3 : Wallet Integration

## Fichiers
- `src/server.js` (modifié) : monte les routes wallet versionnées.
- `src/routes/native-wallet.js` (nouveau) : lecture du solde et des 20 dernières transactions, avec le JWT utilisateur et RLS.
- `src/native/wallet.js` (nouveau) : helpers serveur pour débit de mise idempotent et crédit de gain réservé au service role.
- `supabase/migrations/20261220_madbet_native_wallet_integration.sql` (nouveau) : ledger séparé et deux RPC atomiques.

## Installation
1. Copier les fichiers aux chemins indiqués, en fusionnant le changement dans `src/server.js` sans remplacer les autres modifications éventuelles.
2. Exécuter la migration SQL dans Supabase SQL Editor après sauvegarde. Elle est additive : elle ne modifie pas les lignes existantes et ne crédite/débite aucun compte à l'installation.
3. Conserver `SUPABASE_SERVICE_ROLE_KEY` uniquement dans les variables d'environnement du backend. Ne jamais l'ajouter au frontend.
4. Redémarrer le backend.

## Endpoints
- `GET /api/v1/wallet` : solde MGA et 20 dernières transactions du compte connecté.
- `GET /api/v1/wallet/transactions?limit=30` : historique du compte connecté (limite 1–100).

Les deux endpoints exigent `Authorization: Bearer <access_token>`.

## Écritures wallet
- `debitStake(userSupabase, { gameCode, reference, amount })` : helper serveur destiné aux handlers de jeux, avec RPC authentifiée `madbet_native_wallet_debit`.
- `creditPayout({ userId, gameCode, reference, amount })` : helper serveur réservé au règlement des gains validés, via `madbet_native_wallet_credit` et la clé service-role.

Les références sont idempotentes. Réutiliser une référence avec des paramètres différents déclenche une erreur. Chaque opération verrouille la ligne wallet et écrit son ledger dans la même transaction SQL.

## Limites de cette étape
Aucun endpoint public ne permet de débiter ou créditer directement un portefeuille. Les helpers ne sont pas encore branchés aux jeux : cela se fera dans les étapes de développement des jeux, avec validation serveur des mises et résultats. Aucun jeu n'est donc activé pour argent réel par cette étape seule.

## Vérifications recommandées après migration
- Confirmer que `cash_wallets` et `cash_transactions` conservent leurs nombres de lignes et soldes.
- Tester les deux endpoints avec deux comptes différents et confirmer l'isolation RLS.
- Tester les RPC en environnement de staging avant toute utilisation avec de l'argent réel.
