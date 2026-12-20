# MadBet Native Baccarat — étape 6

## Contenu
- `src/native/baccarat.js`: règles et validation d'entrée.
- `src/routes/baccarat.js`: routes authentifiées `/rules`, `/bet`, `/history`.
- `supabase/migrations/20261220_madbet_baccarat.sql`: table de parties et RPC serveur atomique utilisant les tables existantes `cash_wallets` et `cash_transactions`.
- `tests/baccarat.test.js`: tests unitaires du moteur de règles.

## Intégration prudente
1. Sauvegarder le projet et tester d'abord dans un projet Supabase de préproduction.
2. Vérifier que `cash_wallets` expose `user_id`, `balance`, `updated_at` et que `cash_transactions` accepte `kind`, `method`, `amount`, `status`, `admin_note`, `created_at`, `updated_at`.
3. Appliquer la migration SQL une seule fois dans l'environnement de test.
4. Ajouter uniquement les deux lignes de `SERVER-MOUNT-PATCH.txt` au `src/server.js` existant. Ne pas remplacer le serveur entier.
5. Définir `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` uniquement côté serveur. Ne jamais exposer la clé service-role au navigateur.
6. Exécuter `node --test tests/baccarat.test.js`.
7. Tester les appels authentifiés et les débits/crédits avec un compte de test avant toute activation réelle.

## API
- `GET /api/v1/baccarat/rules`
- `POST /api/v1/baccarat/bet` body: `{ "stake": 400, "bet": "player|banker|tie", "reference": "round_1234" }`
- `GET /api/v1/baccarat/history?limit=30`

## Règles de paiement
- Player: paiement brut 2x (mise incluse).
- Banker: paiement brut 1.95x (commission 5%, arrondi à l'entier inférieur en MGA).
- Tie: paiement brut 9x (mise incluse).
- Les mises perdantes ne sont pas remboursées.

## Limites et validation
Le tirage et le règlement sont côté serveur via RPC SECURITY DEFINER. La migration est additive et ne supprime ni ne modifie les tables existantes. Elle n'a pas été appliquée au projet Supabase du propriétaire et le jeu ne doit pas être ouvert aux mises réelles avant validation de la migration, des noms de colonnes, du comportement wallet et des tests de bout en bout.
