# MadBet — Étape 5 : Blackjack natif

## Contenu
- `src/native/blackjack.js` : règles et validation côté serveur.
- `src/routes/blackjack.js` : API authentifiée, actions deal/hit/stand et historique.
- `src/games/registry.js` : Blackjack passe en natif et activable ; les autres jeux restent inchangés.
- `supabase/migrations/20261220_madbet_blackjack.sql` : tables de partie/actions et RPC serveur.
- `tests/blackjack.test.js` : tests unitaires du moteur pur.
- `SERVER-MOUNT-PATCH.txt` : deux lignes à ajouter au vrai serveur.

## Règles
- Blackjack classique avec shoe de six jeux de 52 cartes.
- Mise : 400 à 500 000 MGA.
- Blackjack naturel : paiement brut 2,5× la mise (gain net 1,5×).
- Victoire normale : paiement brut 2× ; égalité : mise restituée ; défaite : mise perdue.
- Le dealer reste sur soft 17.
- Le navigateur ne choisit jamais les cartes ou le résultat. Le tirage et le règlement sont exécutés par le RPC côté base.

## Installation prudente
1. Faire une sauvegarde et appliquer la migration dans un projet Supabase de test d'abord.
2. Vérifier que `cash_wallets` et `cash_transactions` existent comme dans le socle MadBet. La migration n'altère ni ne remplace ces tables.
3. Copier les trois fichiers `src/` dans les mêmes chemins du projet.
4. Ajouter les deux lignes de `SERVER-MOUNT-PATCH.txt` au `src/server.js` existant. Ne pas remplacer le serveur entier : conserver auth, Aviator, JetX, Virtual et le scheduler.
5. Garder `SUPABASE_SERVICE_ROLE_KEY` uniquement côté serveur.
6. Redémarrer l'API puis vérifier `GET /api/v1/blackjack/rules` avec un token valide.

## API
- `GET /api/v1/blackjack/rules`
- `POST /api/v1/blackjack/action` avec `{ "action":"deal", "stake":4000, "reference":"hand_...", "actionId":"action_..." }`
- Pour continuer la même partie, envoyer `action` égal à `hit` ou `stand`, avec le même `reference` et un nouvel `actionId` unique.
- `GET /api/v1/blackjack/history?limit=30`

Chaque action doit recevoir un `actionId` unique stable lors d'une répétition réseau : le RPC mémorise la réponse afin d'éviter de tirer une carte ou de payer deux fois en cas de retry.

## Validation
Lancer `node --test tests/blackjack.test.js` depuis le dossier du projet. La migration SQL doit encore être validée sur un Supabase de test ; elle n'a pas été exécutée sur le projet de production et le jeu ne doit pas être ouvert aux mises réelles avant ce contrôle.
