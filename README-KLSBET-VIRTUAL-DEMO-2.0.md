# KLSBET Virtual Demo 2.0

## Contenu du correctif
- `index.html` : version de l'application mise à jour.
- `app.js` : catalogue de jeux démo, API virtuelle locale, football simulé, coupon et historique démo.
- `styles.css` : interface responsive premium pour les pages virtuelles.

## Installation
1. Faire une sauvegarde du projet actuel.
2. Remplacer les fichiers `index.html`, `app.js` et `styles.css` à la racine du projet par ceux du ZIP.
3. Commit et Push vers le dépôt connecté au déploiement.
4. Ouvrir le site et faire une actualisation forcée / vider le cache si nécessaire.

Aucune migration SQL n'est requise pour cette version démo.

## Fonctionnement et limites
- Le moteur `KLSBETVirtualAPI` est une Fake API côté navigateur. Son portefeuille de départ est de 50 000 points virtuels et il est stocké dans le `localStorage` de l'appareil.
- Les points démo sont totalement séparés du portefeuille MGA, des dépôts MVola/Orange Money et des retraits. Ils ne peuvent pas être convertis, retirés ou transférés.
- Les matchs, scores, équipes, joueurs, marchés et cotes de football sont fictifs et générés pour la simulation. Les mentions LIVE signifient simulation accélérée, pas un événement sportif réel.
- Les résultats et les crédits locaux ne sont pas sécurisés comme un portefeuille serveur : effacer les données du navigateur peut réinitialiser la démo, et les données ne sont pas partagées entre appareils/comptes.
- Les autres jeux du catalogue sont des mini-simulations de démonstration. Aviator conserve son flux de multiplicateur de démonstration existant et ses mises démo utilisent les points virtuels locaux.
- Aucun fournisseur de jeux ou de données sportives n'est connecté. Aucun pari en argent réel n'est activé.


## Correctif 2.1.0 — Aviator et pied de page
- Pied de page réagencé avec liens Conditions, Confidentialité, Service client, logo et version clairement visibles au-dessus de la barre de navigation.
- Aviator démo : compte à rebours de 5 secondes, décollage animé, multiplicateur qui démarre à 1.00x, avion en mouvement, gain potentiel calculé en continu, cashout de points démo, crash simulé.
- Historique local des 30 derniers tours avec numéro, multiplicateur final, durée, empreinte SHA-256 et seed révélée après le tour.
- Le portefeuille Aviator est un portefeuille de points démo local distinct du portefeuille MGA. Il ne débite ni dépôt réel et ne permet aucun retrait réel.
- Les résultats sont générés localement pour la démonstration : ils ne constituent pas un système de jeu certifié ni un mécanisme de pari en argent réel.
