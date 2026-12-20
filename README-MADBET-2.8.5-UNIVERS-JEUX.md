MADBET 2.8.5 — UNIVERS DE JEUX PREMIUM

Correctifs ciblés uniquement.

Modifications :
- Présentation des 7 jeux en trois univers distincts : CRASH (AviaD MG, JetAv MG), ESPACE (SkyMe, ProteX, OriZ, SpliX), VIRTUEL (Foot Virtuel).
- Grille responsive côte à côte : 2 cartes par rangée sur mobile et desktop, Foot Virtuel sur une carte large dédiée.
- Création de 7 logos SVG dédiés.
- Conservation des attributs data-* existants pour garder les actions d'ouverture de jeu.
- Version 2.8.5 et copies app/ synchronisées.

Installation : remplacer les fichiers du même chemin dans le dépôt, puis commit/push et laisser Render redéployer. Les nouveaux SVG doivent être copiés dans assets/.

Aucun changement des soldes, comptes, transactions, tables SQL ou API. Contrôles effectués : node --check app.js, JSON valides et archive ZIP testée. Pas de test navigateur ni de déploiement production effectué.
