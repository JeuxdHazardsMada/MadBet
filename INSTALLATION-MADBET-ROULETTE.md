# MADBET — Étape 4/11 : Roulette native

## Périmètre

Cette étape ajoute le moteur serveur d'une roulette européenne (0–36), son endpoint sécurisé, son historique personnel et une migration SQL additive. Elle ne modifie aucun fichier de production dans le ZIP d'origine.

## Fichiers à ajouter/remplacer

- `src/native/roulette.js` — règles et validations pures.
- `src/routes/roulette.js` — endpoints Express authentifiés.
- `src/games/registry.js` — version du registre de l'étape 2, avec Roulette marquée comme implémentée.
- `supabase/migrations/20261220_madbet_roulette.sql` — table, RLS et fonction atomique de spin.
- `tests/roulette.test.js` — tests unitaires.

## Intégration Express

Dans le `src/server.js` réellement déployé, ajouter l'import :

```js
import rouletteRoutes from './routes/roulette.js';
```

Puis, après les autres `app.use` API :

```js
app.use('/api/v1/roulette', rouletteRoutes);
```

Ne remplacez pas tout `server.js` par un fichier provenant d'une étape antérieure. Conservez les imports et routes existants (Auth, Aviator, JetX, Virtual et Wallet) et ajoutez uniquement ces deux lignes.

## Dépendances et prérequis

- Node.js en mode ESM (`"type": "module"`).
- `@supabase/supabase-js` déjà présent.
- `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` et `SUPABASE_SERVICE_ROLE_KEY` définis côté serveur. La service-role key ne doit jamais être exposée au navigateur.
- Tables existantes `public.cash_wallets` et `public.cash_transactions` présentes.
- Appliquer cette migration dans un environnement de test avant toute mise en production.

## API

- `GET /api/v1/roulette/rules` — règles de la roulette européenne.
- `POST /api/v1/roulette/spin` — un pari/spin authentifié.
- `GET /api/v1/roulette/history?limit=30` — historique du compte connecté uniquement.

Exemple de body pour `POST /spin` :

```json
{
  "reference": "roulette:unique-ref-0001",
  "stake": 400,
  "betType": "color",
  "selection": "red"
}
```

Types acceptés :

- `number`: sélection `0` à `36`, paiement brut 36× la mise.
- `color`: `red` ou `black`, paiement brut 2×.
- `parity`: `even` ou `odd`, paiement brut 2×; zéro perd.
- `half`: `low` (1–18) ou `high` (19–36), paiement brut 2×; zéro perd.
- `dozen`: `1`, `2` ou `3`, paiement brut 3×.
- `column`: `1`, `2` ou `3`, paiement brut 3×.

Mise : 400 à 500 000 MGA. Le paiement brut inclut la mise initiale.

## Sécurité et données

- Le résultat est généré côté serveur dans PostgreSQL avec `pgcrypto`.
- Le client ne transmet jamais le résultat attendu.
- La fonction SQL est réservée à `service_role`; les clients authentifiés ne peuvent pas l'appeler directement.
- Débit, résultat, paiement, transactions et enregistrement du spin se produisent dans une seule transaction SQL.
- La référence idempotente évite de traiter deux fois la même requête.
- RLS autorise la lecture de l'historique uniquement par son propriétaire.
- La migration ajoute une table et une fonction; elle ne supprime ni ne modifie les anciennes tables, RPC ou soldes existants. Elle utilise les tables wallet existantes.

## Tests locaux

Depuis le dossier du projet :

```bash
node --test tests/roulette.test.js
node --check src/native/roulette.js
node --check src/routes/roulette.js
```

## État réel de livraison

Le code et les tests unitaires locaux peuvent être vérifiés avant livraison. La connexion réelle à Supabase, l'exécution de la migration et les tests de débit/crédit doivent encore être réalisés dans le projet Supabase du propriétaire. Ne pas activer les mises en argent réel en production avant validation de la migration, tests de concurrence, audit RNG indépendant, conformité réglementaire et contrôles d'âge.
