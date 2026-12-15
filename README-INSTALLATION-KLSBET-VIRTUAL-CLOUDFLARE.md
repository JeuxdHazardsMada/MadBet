# KLSBET Foot Virtuel — Cloudflare Workers patch

Ce patch ajoute un Worker Cloudflare indépendant pour les routes `/api/virtual/*` et modifie uniquement le routage du Foot Virtuel dans `app.js` ainsi que l'URL du Worker dans `index.html`. Les autres routes API (auth, JetX, Aviator) continuent d'utiliser leur URL actuelle.

## Ce que fait le Worker
- Moteur d'événements de football **virtuels** KLSBET, partagé par horloge/cycle de 2 minutes.
- Compétitions, rencontres, scores, marchés, historique 30 et résultats calculés côté Worker.
- Vérification des sessions via Supabase Auth.
- Lecture seule du solde dans `cash_wallets` avec le jeton de l'utilisateur et les règles RLS existantes.
- API key privée utilisée uniquement pour `/api/virtual/internal/health`; elle n'est jamais envoyée au navigateur.
- Aucun endpoint de mise/débit/crédit MGA n'est activé.

**Important :** un moteur « Foot Virtuel » produit des événements synthétiques. Ces événements ne sont pas des matchs réels ni des résultats sportifs certifiés. Le solde est affiché en lecture seule; aucun pari en argent réel n'est traité par ce patch.

## Déploiement Cloudflare
1. Décompresser le patch. Dans `cloudflare/virtual-worker`, lancer `npm install -g wrangler` si Wrangler n'est pas installé, puis `wrangler login`.
2. Configurer les variables :
   - `wrangler secret put SUPABASE_URL` → URL du projet Supabase.
   - `wrangler secret put SUPABASE_PUBLISHABLE_KEY` → publishable key Supabase (ou `wrangler secret put` pour garder la valeur hors du dépôt).
   - `wrangler secret put KLSBET_VIRTUAL_API_KEY` → générez une clé privée aléatoire de 32 octets minimum, puis configurez-la comme secret Cloudflare (ne la commitez jamais).
   - `FRONTEND_ORIGIN` est déjà défini dans `wrangler.toml`; ajuster si le domaine du site change.
3. Depuis ce dossier, lancer `wrangler deploy`. Le terminal affichera une URL semblable à `https://klsbet-virtual-api.<subdomain>.workers.dev`.
4. Dans `index.html`, remplacer `https://klsbet-virtual-api.YOUR_SUBDOMAIN.workers.dev` par l'URL exacte affichée par Wrangler.
5. Copier les deux fichiers racine modifiés (`app.js`, `index.html`) vers le dépôt/site KLSBET, puis redéployer le site. Ne remplacer aucun autre fichier.
6. Tester : ouvrir `https://<worker-url>/api/virtual/status`; puis ouvrir le site KLSBET, se connecter et vérifier Menu → Foot Virtuel ainsi que le solde en lecture seule.

## Développement local
Copier `.dev.vars.example` vers `.dev.vars`, renseigner les valeurs, puis lancer `wrangler dev`. Ne jamais committer `.dev.vars` ni le fichier API key.

## API key
La clé est un secret de Worker. Ne pas l'ajouter à `index.html`, `app.js`, ni à un fichier public `.env`. Les endpoints normaux du navigateur sont protégés par la session Supabase; la clé sert uniquement aux appels internes.

## Supabase
Aucune nouvelle table ni migration n'est requise pour cette version : le Worker lit `cash_wallets` avec le token Supabase de l'utilisateur. La lecture dépend donc des politiques RLS déjà en place. Aucun `service_role` n'est nécessaire ou accepté.
