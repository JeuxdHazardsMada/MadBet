# KLSBET 1.3.4 — Profil et navigation

## Fichiers modifiés
- `index.html` : remplacement du libellé « Mes paris » par « Profil » dans la navigation basse et nouvelle structure de la page Profil.
- `styles.css` : interface Profil mobile inspirée de la capture fournie, avec cartes, solde, actions, raccourcis et pied de page vert.
- `app.js` : actualisation du portefeuille à l’ouverture du Profil, masquage/affichage du solde, accès aux onglets et raccourcis d’administration réservés aux administrateurs.
- `package.json` : version 1.3.4.

## Installation
1. Décompresser l’archive.
2. Copier les fichiers modifiés à la racine du projet en remplaçant les versions précédentes.
3. Déployer le site Cloudflare Pages/Workers selon le déploiement actuel.
4. Vider le cache du navigateur ou recharger la page.
5. Se connecter avec le compte administrateur `madbet.mg@gmail.com` pour voir la carte « Espace administrateur » dans Profil.

Les actions Déposer et Retirer affichent uniquement les écrans d’information déjà prévus dans l’application. Aucun paiement réel n’est activé par cette mise à jour. Les fonctions d’administration continuent d’utiliser les RPC Supabase sécurisées déjà configurées.
