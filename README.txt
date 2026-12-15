MadBet — correction du comportement Aviator

Fichier modifié : app.js

Correction : suppression de l'ancien gestionnaire de clic qui lançait une partie instantanée aléatoire parallèle au tour Aviator. Les boutons de mise utilisent désormais uniquement le cycle de tour déjà présent (attente -> vol -> crash -> tour suivant). Le clic sur une mise ne relance donc pas un tour parallèle et ne réinitialise pas le multiplicateur en cours.

Important : cette correction ne connecte PAS les mises au portefeuille des dépôts approuvés. Le moteur Aviator présent dans le projet est encore une simulation côté navigateur avec crédits locaux et seeds générées côté client. Il ne faut pas utiliser le solde de dépôt réel avec ce moteur. Pour une intégration monétaire réelle, le règlement du tour et les soldes doivent être gérés côté serveur avec des contrôles transactionnels et un moteur de jeu adapté.

Installation : remplacer le fichier app.js du projet par celui-ci. Conserver une sauvegarde de l'ancien fichier.
