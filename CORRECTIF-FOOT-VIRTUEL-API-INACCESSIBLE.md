# Correctif KLSBET — Foot Virtuel

## Cause identifiée
L'interface appelait en dur `https://klsbet-virtual-api.klsbet.workers.dev`.
Dans le ZIP fourni, aucun dossier/code de Cloudflare Worker n'est présent : seul un guide de déploiement est inclus. Si ce Worker ou son domaine n'est pas effectivement déployé, les rencontres et le solde affichent « API inaccessible ».

## Correctif appliqué
- `index.html` : suppression de l'URL Cloudflare codée en dur.
- `app.js` : les appels Foot Virtuel passent désormais par le backend KLSBET principal (`KLSBET_API_URL`), avec la même session Bearer Supabase et le mécanisme de renouvellement déjà utilisé par l'application.
- Le backend fourni contient déjà `src/routes/virtual.js` et son montage `/api/virtual` dans `src/server.js`.

## Déploiement
1. Remplacer `index.html` et `app.js` dans le site par les deux fichiers corrigés.
2. Déployer/redémarrer le backend Node.js avec `src/routes/virtual.js` et `src/server.js` depuis ce projet.
3. Si le backend n'est pas sur le même domaine que le site, définir `window.KLSBET_API_URL` dans `index.html` vers l'URL publique du backend suivie de `/api` (ex. `https://api.votre-domaine.tld/api`).
4. Vérifier d'abord `https://VOTRE-API/api/health`, puis se connecter au site et ouvrir Foot Virtuel. La route `/api/virtual/status` demande une session utilisateur valide.

## Sécurité
Ne publiez jamais `.env`, `.dev.vars` ou un fichier contenant des clés secrètes. Le ZIP d'origine conteniny ireo rakitra config mety misy secrets; aza averina ampidirina amin'ny dépôt public ireo.
