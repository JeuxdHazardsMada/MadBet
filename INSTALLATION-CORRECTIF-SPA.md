# MadBet 3.2.34 — Correctif Cloudflare SPA

## Cause
Cloudflare refuse les règles `_redirects` qui réécrivent les routes vers `/index.html` dans cette configuration : le nettoyage automatique de `/index.html` peut réactiver la règle et créer une boucle (Error 100324).

## Fichiers
- `wrangler.jsonc` : active le mode SPA natif des Workers Static Assets.

## Installation obligatoire
1. À la racine du dépôt GitHub, ajouter/remplacer `wrangler.jsonc` par celui de ce correctif.
2. **Supprimer le fichier `_redirects`** de la racine du dépôt. Ne pas le remplacer par une autre règle catch-all vers `/index.html`.
3. Vérifier que la commande de déploiement reste `npx wrangler deploy`.
4. Commit et Push, puis relancer le déploiement.

Le mode `single-page-application` sert l'application SPA pour les chemins non résolus sans règles de redirection `_redirects`.

Ce correctif cible uniquement l'erreur de configuration de routage Cloudflare. Il ne modifie pas les écrans ni les fonctions métier de MadBet.
