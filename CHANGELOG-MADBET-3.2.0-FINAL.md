# MadBet 3.2.0 — Version déployée, wallet par étapes et téléphone du compte

## Interface / parcours inspirés des captures fournies
- Résumé du compte, identifiant, raccourcis Mes paris et Mes transactions.
- Historique des transactions avec filtres Tout / Dépôts / Retraits, période 7 / 30 / 90 jours ou toutes dates, statut et copie de référence.
- Parcours Dépôt et Retrait en trois écrans distincts : saisie, vérification, confirmation. Impossible de créer une demande avant l’étape finale.
- MVola et Orange Money restent les seuls moyens actifs. Airtel Africa et BettingShop sont affichés comme non disponibles tant que leurs systèmes réels ne sont pas intégrés.
- Coordonnées du support via l’adresse de service MadBet fournie par l’utilisateur. Aucun numéro de support tiers des captures n’est repris.

## Version réelle
- `app-version.json` est la source du numéro de version réellement déployé.
- La page le relit sans cache et actualise l’affichage automatiquement.
- `_headers` définit `Cache-Control: no-store` pour les deux fichiers de version.
- `scripts/bump-version.js` synchronise les deux manifestes, les deux fichiers de version, `package.json`, les metas, les libellés et les paramètres cache-busting.
- Le workflow GitHub stage tous ces fichiers synchronisés.

## Téléphone et retrait
- Ajout de `profiles.phone` et d’un RPC sécurisé pour enregistrer le numéro du compte.
- Le champ de retrait est prérempli et en lecture seule.
- La fonction SQL de retrait ignore le numéro envoyé par le navigateur et utilise exclusivement `profiles.phone`.
- Le serveur vérifie aussi la cohérence du préfixe avec le moyen de retrait choisi.

## Historique des jeux
- Les statuts inconnus ne sont plus affichés à tort comme « En cours ».
- Les statuts correspondant à des opérations de portefeuille sont écartés de l’historique des paris.

## Installation
1. Déployer les fichiers du ZIP sur Cloudflare.
2. Exécuter `supabase/migrations/20261230_madbet_phone_and_withdrawal_lock.sql`.
3. Si le menu Admin Versions n’est pas encore installé, exécuter `supabase/migrations/20261230_madbet_app_release_manager.sql`.
4. Recharger l’application après le déploiement.

## Validation
JavaScript vérifié avec `node --check`, CSS/HTML contrôlés statiquement, script de version bump testé dans une copie temporaire, ZIP CRC vérifié. Aucun paiement MVola/Orange Money réel, aucune connexion à la base Supabase de production et aucun déploiement Cloudflare n’ont été exécutés depuis cette livraison.
