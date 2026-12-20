# MadBet — Étape 10 : affichage du catalogue des 11 jeux

## Fichiers modifiés
- `index.html` : remplace la grille de 7 entrées par les 11 jeux demandés, rangés dans les 5 catégories.
- `app.js` : ajoute une réponse d'information au clic sur chaque carte, sans débiter le portefeuille ni prétendre qu'un jeu est raccordé.
- `styles.css` : ajoute le style responsive des cartes et catégories.

## Installation
Remplacer les trois fichiers correspondants dans le projet MadBet par ceux du dossier `delivery/`. Ne pas remplacer d'autres fichiers.

## Important — état réel
Cette livraison corrige l'affichage du catalogue : les 11 jeux sont visibles. Elle ne signifie pas que les 11 interfaces de jeu sont toutes opérationnelles dans l'application. Les cartes 1 à 9 affichent une information de raccordement en attendant l'intégration et la validation des API/écrans correspondants. Les deux cartes Live Casino sont informatives : un vrai Live Roulette ou Live Baccarat exige un fournisseur Live Dealer, des flux vidéo et les autorisations/intégrations nécessaires. Aucun faux flux vidéo n'est présenté comme un direct.

Aucune migration Supabase n'est appliquée par cette livraison. Aucun fichier d'authentification, portefeuille, transaction ou RPC existant n'est modifié.
