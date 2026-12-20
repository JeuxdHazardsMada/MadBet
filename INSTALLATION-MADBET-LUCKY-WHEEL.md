# MadBet — Étape 9 : Lucky Wheel

## Fichiers
- `src/native/wheel.js` : validation des mises et configuration des 12 secteurs.
- `src/routes/wheel.js` : routes authentifiées.
- `supabase/migrations/20261220_madbet_lucky_wheel.sql` : table, RLS et RPC atomique.
- `tests/wheel.test.js` : tests unitaires.

## Installation
1. Faire une sauvegarde et appliquer la migration d'abord sur un projet Supabase de préproduction.
2. Vérifier le schéma wallet existant : `cash_wallets(user_id,balance,updated_at)` et les colonnes utilisées de `cash_transactions`.
3. Ajouter dans le `src/server.js` existant : `import wheelRoutes from './routes/wheel.js';`
4. Monter la route : `app.use('/api/v1/wheel', wheelRoutes);`
5. Garder `SUPABASE_SERVICE_ROLE_KEY` uniquement côté serveur.

## API
- `GET /api/v1/wheel/rules`
- `POST /api/v1/wheel/spin` avec `{ "stake": 400, "reference": "wheel:unique-0001" }`
- `GET /api/v1/wheel/history?limit=30`

Toutes les routes nécessitent l'authentification MadBet existante. Le tirage et le débit/crédit sont exécutés par une RPC côté serveur. Une référence rejouée retourne le résultat original sans nouveau débit.

## Secteurs
12 secteurs de probabilités égales : 0x (4), 0.5x (3), 1x (3), 1.5x (1), 3x (1). Les multiplicateurs sont bruts : le payout inclut la mise retournée. Le résultat est aléatoire et aucun gain n'est garanti.

## Limites
Les tests unitaires ne prouvent pas l'intégration à votre instance Supabase. La migration n'est pas appliquée ici et aucun débit/crédit réel n'a été exécuté. L'interface visuelle doit encore être reliée à ces endpoints.
