# KLSBET 1.3.3 — correctif Auth et activation Admin

## Fichiers inclus
- `index.html` : version 1.3.3 et cache-busting des fichiers CSS/JS.
- `app.js` : affichage du champ 18+, lecture fiable du rôle Admin via RPC et fallback UI limité à l'adresse Admin configurée. Les opérations Admin restent contrôlées par les fonctions SQL sécurisées.
- `styles.css` : vraie case à cocher 18+ visible et bouton premium « Déjà inscrit ? Connexion / Créer un compte ».
- `supabase/migrations/20261212_klsbet_admin_access_fix.sql` : RPC sécurisée pour lire le rôle et réactivation du compte Admin existant.

## Installation
1. Décompresser l'archive à la racine du projet KLSBET.
2. Remplacer les fichiers `index.html`, `app.js`, `styles.css` et `package.json`.
3. Dans Supabase SQL Editor, exécuter `supabase/migrations/20261212_klsbet_admin_access_fix.sql`.
4. Vérifier que le résultat affiche `klsbet.mg@gmail.com | admin | false`.
5. Déployer le site et vider le cache du navigateur / recharger la page.
6. Se connecter avec `klsbet.mg@gmail.com`, ouvrir Menu : le bouton Administration doit apparaître.

Important : l'affichage du bouton côté navigateur n'accorde aucun droit à lui seul. Les appels Admin restent validés côté Supabase par les fonctions `klsbet_admin_overview`, `klsbet_admin_users`, `klsbet_admin_update_user` et `klsbet_admin_audit_log`. Si elles n'existent pas encore, exécuter d'abord la migration complète `20261212_klsbet_admin_console.sql` du correctif 1.3.2.
