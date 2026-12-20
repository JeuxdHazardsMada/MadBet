# MadBet 2.8.4 — correctifs ciblés Premium

## Changements
- Tableau d'administration avec les 7 jeux principaux et les 11 jeux du catalogue casino natif.
- Confirmations de suppression de compte et autres actions administrateur via la fenêtre Premium MadBet (sans popup navigateur ni affichage de l'URL).
- Notifications toast enrichies avec icône, couleurs d'état et annonces accessibles.
- Écran Premium dédié pour les jeux en attente de vérification / mise à jour.
- Historique des dépôts et retraits ouvert en plein écran, thème sombre et contraste renforcé.
- Vues Dépôt et Retrait maintenues en plein écran sombre avec champs et instructions lisibles.

## Fichiers
Les fichiers à la racine sont les fichiers de déploiement. Les copies sous `app/` sont synchronisées pour les projets qui servent cette variante.

## Installation
1. Décompresser le correctif à la racine du dépôt MadBet.
2. Autoriser le remplacement des fichiers portant le même nom.
3. Vérifier que `src/server.js`, les variables d'environnement et les migrations existantes restent inchangés.
4. Commit + push vers le dépôt connecté à Render, puis attendre le redéploiement.
5. Recharger l'application en vidant le cache du navigateur si l'ancien CSS/JS reste affiché.

## Vérifications effectuées
- `node --check app.js`
- `node --check admin-enhancements.js`
- `node --check app/app.js`
- JSON valide pour `package.json` et les deux manifestes
- Aucun `window.confirm`, `window.prompt` ou `window.alert` restant dans les deux scripts principaux
- Intégrité ZIP contrôlée après création

## Limites
Aucun test navigateur réel, transaction réelle, suppression de compte réelle ni déploiement Render n'a été exécuté ici. Le tableau de jeux est une vue catalogue ; il ne modifie pas l'activation des jeux côté serveur. Les deux jeux Live Dealer affichent explicitement qu'un fournisseur Live Dealer est requis.
