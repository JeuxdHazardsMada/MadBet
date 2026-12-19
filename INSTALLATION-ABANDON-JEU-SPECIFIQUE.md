MADBET v2.5.0 — ABANDON D'UNE MISE PAR JEU

OBJECTIF
Quand un joueur quitte Aviator, JetX, SkyMe MG, OriZ MG, ProteX, SpliX MG ou MinoS MG, seules ses mises encore actives dans le jeu quitté sont marquées perdues. Aucun remboursement ni ajustement de portefeuille côté navigateur.

ORDRE D'INSTALLATION
1. Dans Supabase Dashboard > SQL Editor, exécuter le fichier :
   supabase/migrations/20261218_madbet_v39_game_scoped_abandon.sql
2. Déployer les fichiers JavaScript modifiés :
   - app.js
   - app/app.js
   (Les deux copies sont fournies car le projet contient les deux points d'entrée.)
3. Recharger l'application en vidant le cache du navigateur si nécessaire.

COMPORTEMENT
- Aviator : abandonne uniquement les tickets actifs `klsbet_game_bets` du jeu `aviator`.
- JetX : abandonne uniquement les tickets actifs `klsbet_game_bets` du jeu `jetx`.
- SkyMe / OriZ / ProteX / SpliX : abandonne uniquement les mises `pending` et anciennes sessions `active` du même jeu.
- MinoS : abandonne uniquement les parties `active` du joueur.
- KenoD et Foot Virtuel ne sont pas concernés : leurs tickets ne suivent pas le même cycle de mise active.

SÉCURITÉ / COMPATIBILITÉ
- L'ancien appel sans paramètre est neutralisé : il renvoie une erreur et ne peut plus abandonner toutes les mises du joueur.
- Le nouveau RPC exige `p_game` et vérifie l'utilisateur via `auth.uid()`.
- Aucun code de dépôt, retrait, authentification ou solde n'est modifié.

VÉRIFICATION
Après installation, placer une mise test dans un jeu, quitter ce jeu, puis vérifier dans la table correspondante que son statut passe à `lost` et que `payout` vaut 0. Placer ensuite une mise dans un autre jeu et vérifier qu'elle reste inchangée lorsque le premier jeu est quitté.
