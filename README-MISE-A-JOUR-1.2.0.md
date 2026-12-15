# KLSBET — mise à jour interface 1.2.0

## Fichiers inclus
- `index.html` : nouvelle page d’accueil mobile, catégories, catalogue, navigation basse, profil et liens légaux.
- `app.js` : navigation, authentification e-mail, flux Aviator GM, chargement du portefeuille démo et de l’historique des paris démo.
- `styles.css` : interface sombre, vert émeraude et or, cartes de jeux, bandeau promotionnel défilant et navigation mobile.
- `legal/conditions.html` : page Conditions d’utilisation.
- `legal/confidentialite.html` : page Politique de confidentialité.
- `package.json` : version 1.2.0.

## Installation
1. Faites une copie de sauvegarde du projet.
2. Remplacez les fichiers correspondants par ceux du ZIP.
3. Ajoutez les deux pages du dossier `legal/` à la racine du site.
4. Redéployez le frontend.

## Configuration API obligatoire
Le frontend appelle par défaut `${location.origin}/api`. Le projet fourni contient un backend Express séparé (`src/server.js`). Un déploiement statique sur `mg.klsbet.workers.dev` ne démarre pas automatiquement ce serveur Express.

Après avoir déployé le backend sur un hébergeur Node.js, remplacez dans `index.html` la valeur de `window.KLSBET_API_URL` par l’URL publique réelle du backend, par exemple `https://VOTRE-API.example.com/api` (remplacez l’exemple par votre vraie URL). Configurez aussi `FRONTEND_ORIGIN=https://mg.klsbet.workers.dev` dans l’environnement du backend, puis vérifiez `https://VOTRE-API.example.com/api/health`.

Les routes nécessaires sont `/api/auth/*` et `/api/aviator/live`. Sans backend accessible et autorisé par CORS, l’inscription, la connexion et le flux Aviator ne peuvent pas fonctionner.

## Portefeuille et paiements
Cette version affiche un portefeuille de démonstration et peut lire `demo_wallets` / `demo_bets` si la migration `supabase/schema.sql` a été exécutée. Les dépôts et retraits en argent réel ne sont pas activés : aucun prestataire de paiement, compte marchand, webhook ou processus de rapprochement n’a été fourni. Les onglets Dépôt et Retrait expliquent donc que le service n’est pas encore disponible et ne débitent aucun utilisateur.

## Aviator GM
Aviator GM reste une expérience originale KLSBET avec un flux partagé de démonstration. Elle n’est pas le jeu officiel Aviator et n’est ni affiliée ni autorisée par Spribe. Les autres tuiles du catalogue sont signalées comme bientôt disponibles tant que leurs fournisseurs/API ne sont pas intégrés.

## Sécurité
Ne publiez jamais `.env`, les clés privées, `service_role` ou `AVIATOR_ROUND_SECRET` dans le frontend ou un dépôt public. Gardez les secrets uniquement dans l’environnement backend. Si un secret a été exposé, faites-le tourner.
