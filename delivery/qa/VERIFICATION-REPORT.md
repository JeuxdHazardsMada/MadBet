# MadBet — Étape 11 : vérification et intégration finale (QA)

## Contrôles exécutés dans cet environnement
- 37 fichiers JavaScript de livraison vérifiés avec `node --check` : aucune erreur de syntaxe.
- 10 fichiers de tests unitaires distincts exécutés avec `node --test` : 48 tests réussis, 0 échec.
- Les archives sources ont été ouvertes et leur arborescence vérifiée avant assemblage.
- Le catalogue frontend de l'étape 10 contient les 11 entrées demandées et les 5 catégories.

## Limites qui restent à lever avant production
- Les tests sont des tests unitaires locaux. Ils ne prouvent pas une intégration de bout en bout avec le projet Supabase réel.
- Aucune migration SQL n'a été appliquée à la base de production/staging ; les migrations doivent être relues et exécutées d'abord sur une copie de staging.
- Les patches API des étapes précédentes ne sont pas encore montés automatiquement dans `src/server.js` de l'application. Les `SERVER-MOUNT-PATCH.txt` et guides de chaque étape donnent les points de montage. Ne pas remplacer le serveur entier.
- Les étapes 7/8/9 contiennent des fichiers de jeux instantanés/slots partagés. Utiliser une seule version consolidée de ces fichiers (celle de l'étape 9) et ne pas copier des doublons par-dessus elle.
- Le catalogue frontend de l'étape 10 est informatif : les cartes 1 à 9 ne deviennent pas toutes jouables simplement parce qu'elles sont visibles. Les écrans de jeu et API doivent être raccordés et testés individuellement.
- Live Roulette et Live Baccarat ne sont pas de vrais jeux dealer en direct sans fournisseur agréé, flux vidéo et intégration contractuelle. Ne pas les annoncer comme live opérationnels.
- Les étapes 2 (API catalogue/core) et le branchement complet de tous les jeux ne sont pas inclus dans ce paquet QA consolidé ; ne pas supposer que l'ensemble est déjà déployé.

## Ordre d'intégration recommandé
1. Sauvegarder le projet et la base Supabase.
2. Appliquer les migrations additives sur staging, une par une, et vérifier les colonnes/RPC/policies avant production.
3. Copier les modules `src/native` et `src/routes` des patches requis en respectant les chemins ; résoudre les imports communs puis monter chaque route dans `src/server.js` une seule fois.
4. Vérifier que chaque RPC utilise la clé service-role uniquement côté serveur, que les endpoints exigent `requireAuth`, et que les écritures de wallet sont atomiques/idempotentes.
5. Installer les trois fichiers du catalogue frontend uniquement si cette version correspond bien au build actuellement déployé.
6. Effectuer des tests staging : solde avant/après, mises invalides, double requête, deux comptes distincts, historique isolé par utilisateur, rollback/erreur RPC, et parcours Auth.
7. Ne déployer en production qu'après validation manuelle de ces tests.

## Protection des fonctionnalités existantes
Ce paquet ne contient aucune modification de l'authentification, des tables de wallet existantes, des transactions existantes ou des RPC existants du projet. Il fournit les patches et les preuves de tests ; il ne prétend pas avoir modifié votre instance Supabase.
