# MadBet 2.8.0 — correctifs ciblés

Ce paquet contient uniquement les fichiers modifiés, pas le projet complet.

## Fichiers
- `index.html` et `app/index.html` : version affichée, cache-busting et navigation principale limitée à Jeux / Découvrir / Compte.
- `app.js` et `app/app.js` : diagnostic des erreurs API avec cause et URL concernée.
- `styles.css` et `app/styles.css` : interfaces premium Jeux, Découvrir et Compte, avec adaptations mobiles et anti-chevauchement.
- `network-status.js` et `app/network-status.js` : indicateur de connexion/API détaillé.
- `package.json` et `manifest.json` : version alignée sur 2.8.0.

## Installation
Remplacer les fichiers homonymes dans le dossier réellement servi par l'hébergement. Si l'hébergement sert le sous-dossier `app/`, utiliser les fichiers de ce sous-dossier. Déployer ensuite et vider le cache navigateur/PWA.

## Limites vérifiées
- Syntaxe JavaScript vérifiée avec `node --check`.
- JSON package/manifest valides et version alignée.
- Le catalogue contient bien 11 entrées : 9 jeux natifs utilisant les routes API existantes et 2 tables Live Dealer.
- Les deux tables Live Dealer ne peuvent pas fonctionner comme jeux en direct sans fournisseur officiel (flux vidéo, tables et règlement). Aucun résultat fictif n'est créé.
- L'URL API de production n'a pas pu être jointe depuis l'environnement de vérification (échec DNS). Le fonctionnement réel des routes, paiements, soldes et historiques reste donc à tester après déploiement.
- Aucune migration SQL ni donnée de l'utilisateur n'est modifiée ou supprimée par ce correctif.

La version 2.8.0 est le numéro de release du code livré ici, correspondant au correctif d'interfaces 2.8.0 présent dans le projet. Cela ne prouve pas qu'un déploiement serveur externe ait déjà été effectué.
