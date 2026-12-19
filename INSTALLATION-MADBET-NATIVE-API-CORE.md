# MadBet Native API Core — Étape 2

Cette étape ajoute uniquement le noyau catalogue/version de l'API native. Elle ne crée aucune table SQL et ne modifie aucune donnée Supabase.

## Fichiers ajoutés
- `src/games/registry.js` — catégories et registre des 11 jeux.
- `src/routes/native.js` — endpoints de catalogue et vérification d'identité.

## Fichier modifié
- `src/server.js` — montage de la nouvelle API sous `/api/v1`.

## Endpoints
- `GET /api/v1/health` — état du service natif.
- `GET /api/v1/catalog` — catégories et 11 jeux dans l'ordre demandé.
- `GET /api/v1/games/:gameId` — métadonnées d'un jeu (`roulette`, `blackjack`, `baccarat`, `plinko`, `dice`, `slots-777`, `slots-fruit`, `slots-gems`, `lucky-wheel`, `live-roulette`, `live-baccarat`).
- `GET /api/v1/me` — vérifie le token Supabase existant; nécessite `Authorization: Bearer <access_token>`.

## Important
Cette étape est le socle API, pas une implémentation de jeu. `wageringEnabled` reste `false`; aucun endpoint de mise, gain ou débit/crédit wallet n'est exposé. Les moteurs RNG et les transactions seront développés et testés dans les étapes suivantes. Live Casino ne sera qualifié de live qu'après intégration d'un véritable dispositif dealer/vidéo interne.

## Installation
Copier les deux nouveaux fichiers dans les chemins indiqués et appliquer le petit ajout d'import/montage dans `src/server.js`. Aucun SQL n'est requis. Redémarrer le backend puis vérifier `GET /api/v1/health` et `GET /api/v1/catalog`.
