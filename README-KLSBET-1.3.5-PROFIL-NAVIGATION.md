# KLSBET 1.3.5 — Profil et navigation

## Fichiers modifiés
- `index.html` : icônes SVG du profil, raccourcis supérieurs compacts, catégories dans Casino et navigation simplifiée.
- `app.js` : identifiant de compte numérique stable côté interface, pages de détail du profil avec retour, navigation des catégories Casino.
- `styles.css` : styles des icônes, sous-pages du profil et raccourcis supérieurs.
- `package.json` : version 1.3.5.

## Installation
Remplacer uniquement les fichiers fournis dans le projet, puis redéployer le site.

## Notes
L’identifiant numérique affiché est un identifiant d’affichage déterministe dérivé de l’identifiant Supabase ; il ne remplace pas l’UUID utilisé par la base de données. Les rubriques Casino en direct, Sports, tournois et nouveautés sont des entrées d’interface : elles nécessitent leurs fournisseurs/services respectifs avant de proposer des événements ou jeux réels. Les dépôts/retraits restent désactivés tant qu’un prestataire de paiement n’est pas intégré.
