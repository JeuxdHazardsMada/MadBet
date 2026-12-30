# MadBet 3.2.34 — Pages d’information premium et navigation URL

## Modifications
- Ajout de pages autonomes premium pour FAQ, Jeu responsable et Règles des paris sportifs.
- Contenus structurés par sections et questions/réponses dépliables.
- Navigation par URL : `/faq`, `/jeu-responsable`, `/regles-paris-sportifs`, `/sports`, `/sports/football`, `/sports/basketball`, `/jeux`, `/decouvrir` et `/compte`.
- Gestion du bouton précédent/suivant du navigateur via `history` et `popstate`.
- NBA/Basketball reste dans le parcours Jeux : l’onglet Jeux reste actif et l’utilisateur ne bascule pas vers Découvrir.
- Ajout d’une règle de réécriture SPA `_redirects` pour les liens profonds.

## Déploiement
Remplacer uniquement les fichiers inclus dans le ZIP correctif, puis commit/push et attendre le déploiement du frontend.
