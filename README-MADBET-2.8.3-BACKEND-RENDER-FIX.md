# MadBet 2.8.3 — correctif backend Render

## Fichier modifié
- `src/server.js` : ajout de `app.set(\'trust proxy\', 1)` juste après la création de l'application Express.

## Pourquoi
Render place un proxy devant le serveur et transmet `X-Forwarded-For`. Express doit connaître ce proxy pour que `express-rate-limit` identifie correctement les adresses IP. Le réglage à un saut (`1`) évite de faire confiance à toute la chaîne de proxies.

## Installation
Remplacer `src/server.js` dans le dépôt Git par ce fichier, commit/push, puis laisser Render redéployer le service `madbet-1`. Ne pas modifier les variables Supabase ni les données.

## Vérification
Après déploiement, consulter `https://madbet-1.onrender.com/api/health` et vérifier que la réponse JSON contient `status: \"ok\"`. Vérifier aussi les logs : l'avertissement `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR` ne doit plus apparaître.
