# KLSBET — API Foot Virtuel indépendante

## Ce patch ajoute
- Un moteur KLSBET autonome pour les événements de football virtuel.
- Un cycle partagé de 2 minutes : mêmes rencontres, horaires, scores et cotes pour tous les comptes au même instant.
- Une API privée serveur-à-serveur protégée par `x-klsbet-api-key`.
- Une API applicative protégée par la session Supabase de chaque utilisateur.
- La lecture du solde individuel depuis `cash_wallets.balance`, en lecture seule.
- Les routes de compétitions, rencontres en cours et historique.

## Fichiers
- `src/routes/virtual.js` : remplacer le fichier existant.
- `.env.virtual.example` : exemple de variable d'environnement.
- `INSTALLATION-KLSBET-FOOT-VIRTUEL-API.md` : cette notice.

## Configuration de la clé privée
1. Ouvrir les variables d'environnement du backend KLSBET (Render, Railway, VPS, etc.).
2. Ajouter `KLSBET_VIRTUAL_API_KEY` et coller la valeur du fichier séparé `KLSBET-FOOT-VIRTUEL-API-KEY.txt`.
3. Redémarrer/redéployer le backend.
4. Garder le fichier de clé privé et ne jamais l'ajouter au frontend ni au dépôt Git.

La clé n'est pas envoyée au navigateur. Les utilisateurs de l'application continuent d'être identifiés par leur jeton Supabase.

## Routes API privées (clé obligatoire)
Toutes les routes ci-dessous exigent l'en-tête `x-klsbet-api-key` :
- `GET /api/virtual/system/status`
- `GET /api/virtual/system/competitions`
- `GET /api/virtual/system/live`
- `GET /api/virtual/system/history?limit=30`

Exemple d'appel serveur :
```bash
curl -H "x-klsbet-api-key: $KLSBET_VIRTUAL_API_KEY" \
  https://VOTRE-DOMAINE-API/api/virtual/system/status
```

## Routes de l'application (session Supabase obligatoire)
- `GET /api/virtual/status`
- `GET /api/virtual/competitions`
- `GET /api/virtual/wallet`
- `GET /api/virtual/live`
- `GET /api/virtual/markets`
- `GET /api/virtual/results`
- `GET /api/virtual/history`

## Important sur la nature des matchs
Il s'agit d'événements de football VIRTUEL générés par le moteur KLSBET, et non de matchs réels ni de résultats sportifs vérifiés. Les équipes sont des noms utilisés dans l'univers virtuel ; ce patch ne prétend pas qu'elles jouent réellement ces rencontres.

## Solde et paris
Le solde est lu depuis `cash_wallets.balance` pour l'utilisateur connecté et reste en lecture seule. `POST /api/virtual/bet` est verrouillé (HTTP 423). Aucun débit, crédit, pari ou règlement en argent réel n'est activé par ce patch. Ne pas activer les mises réelles avant d'avoir un grand livre transactionnel atomique, des règles de règlement vérifiables, des contrôles anti-fraude et les autorisations légales applicables.

## Portée
Seul le backend Foot Virtuel est modifié. Ne remplacez pas `app.js`, les routes JetX/Aviator, les pages Menu/Auth/Profil ni les configurations Supabase existantes.
