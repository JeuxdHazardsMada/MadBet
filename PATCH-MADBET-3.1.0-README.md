# MadBet 3.1.0 — patch d'interface

## Fichiers à remplacer / ajouter
- `app/index.html` : charge le nouveau thème et met à jour le numéro de version.
- `app/reference-skin.css` : nouveau thème responsive inspiré des captures fournies, appliqué aux vues existantes.
- `package.json` : version du projet `3.1.0`.

## Installation
Depuis la racine du dépôt MadBet :
1. Remplacer `app/index.html` par celui du patch.
2. Ajouter `app/reference-skin.css`.
3. Remplacer `package.json`.
4. Commit puis déployer le projet Cloudflare comme d'habitude.

## Portée
Le patch conserve le routage existant, les fonctions JavaScript, les appels Supabase/API, les jeux et leurs contrôles. Il ne simule pas les API absentes : les sections qui dépendent encore d'un fournisseur restent dans leur état d'attente/indisponibilité actuel.

## Vérification effectuée
- `node --check` sur les scripts principaux : OK.
- `node --test` : 33 tests réussis.
