# MadBet 2.8.2 — interface Dépôt / Retrait et catalogue Jeux

## Fichiers ciblés
- `app.js` et `app/app.js` : nouveaux écrans Dépôt et Retrait, boutons de montants rapides, conservation des fonctions de demande et de validation existantes.
- `styles.css` et `app/styles.css` : vues de caisse plein écran sombres, contraste renforcé pour les champs, consignes, SMS et boutons.
- `index.html` et `app/index.html` : version 2.8.2 et cache-busting des ressources.
- `manifest.json` et `app/manifest.json`, `package.json` : version 2.8.2.

## Jeux
Les 7 entrées existantes (Foot Virtuel, JetAv MG, AviaD MG, SkyMe MG, OriZ MG, ProteX et SpliX MG) sont présentées chacune sur sa propre ligne/carte, avec nom, description et statut lisibles. Les routes d'ouverture des jeux ne sont pas modifiées.

## Données et opérations
Aucune table, migration SQL, fonction RPC, règle de solde, compte utilisateur ou donnée existante n'a été modifiée. Les formulaires conservent les appels sécurisés existants.

## Vérifications effectuées
- `node --check app.js`
- Vérification JSON des manifestes et du package.
- Contrôle des identifiants de formulaire et des fonctions de binding existantes.
- Synchronisation des fichiers racine et du dossier `app/`.

Le rendu réel dans un navigateur et les opérations sur le serveur de production n'ont pas été exécutés ici.
