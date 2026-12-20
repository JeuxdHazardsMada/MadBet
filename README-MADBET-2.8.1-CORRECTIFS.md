# MadBet 2.8.1 — correctifs ciblés depuis la base 2.8.0

## Fichiers inclus uniquement
- `package.json`, `manifest.json`, `index.html`, `app.js`, `styles.css`
- Miroirs de déploiement sous `app/` : `index.html`, `app.js`, `styles.css`, `manifest.json`

## Changements
- Salon Jeux : cartes premium, animations CSS, hiérarchie visuelle et adaptations mobile.
- Découvrir : les 11 entrées du catalogue restent présentes. Les 9 jeux natifs gardent leurs appels API existants. Les 2 jeux Live affichent un écran premium expliquant qu’un fournisseur Live Dealer est requis (aucun faux jeu n’est simulé).
- Compte : thème sombre renforcé, contrastes, espacement et anti-chevauchement.
- Confirmations : remplacement des boîtes natives `confirm`/`prompt` utilisées pour la déconnexion, les actions administrateur, les validations/refus de dépôt-retrait, la suppression de publicité et le retour de jeu par des fenêtres MadBet premium sans bandeau URL du navigateur.
- Version applicative incrémentée de 2.8.0 à 2.8.1 dans les fichiers actifs inclus.

## Installation
Remplacer uniquement les fichiers correspondants dans le répertoire racine de l’application. Si le serveur sert le sous-répertoire `app/`, remplacer également les fichiers miroirs correspondants sous `app/`. Ne pas supprimer les autres fichiers.

## Préservation des données
Aucune migration SQL, table, donnée, variable d’environnement, secret ou configuration serveur n’est incluse ou modifiée dans ce patch. Faire une sauvegarde avant déploiement.

## Vérifications effectuées
- `node --check app.js` : OK.
- JSON `package.json` et manifests : valides, version 2.8.1.
- Catalogue source : 11 jeux présents.
- Aucun appel `window.confirm` ou `window.prompt` restant dans `app.js`.

## Limites
La disponibilité des 9 jeux natifs dépend des endpoints API en production. Live Roulette et Live Baccarat nécessitent un fournisseur Live Dealer réel avant activation. Le déploiement et les transactions réelles n’ont pas été testés ici.
