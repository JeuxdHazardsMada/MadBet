# MadBet — fichiers modifiés uniquement

Cette archive contient uniquement les fichiers à ajouter/remplacer dans le projet existant.

## Fichiers
- `index.html`, `app.js`, `styles.css` : interface premium, parcours Connexion/Inscription, masquage du menu supérieur sur l'écran d'authentification, affichage du flux Aviator partagé et suppression des libellés/écrans démo.
- `src/server.js`, `src/supabase.js`, `src/routes/auth.js` : connexion API à Supabase et création/connexion de compte par e-mail.
- `src/routes/aviator.js` : horloge de tours commune, coefficient calculé côté serveur, historique commun des 30 tours, seed/hash révélés après la fin de chaque tour.
- `.env.example` : configuration du projet Supabase et du secret privé du moteur de tours.

## Installation
1. Décompressez cette archive à la racine du projet en remplaçant uniquement les fichiers homonymes et en ajoutant les nouveaux fichiers.
2. Copiez `.env.example` vers `.env` sur le serveur backend.
3. Remplacez `AVIATOR_ROUND_SECRET` par une chaîne secrète privée aléatoire d'au moins 32 caractères. Ne la mettez jamais dans le frontend ou dans un dépôt public.
4. Ajustez `FRONTEND_ORIGIN` avec le domaine réel du site.
5. Dans Supabase Dashboard → Authentication → Providers → Email, activez Email provider. Vérifiez que les e-mails de confirmation sont correctement configurés. Pour saisir un code dans l’application, le modèle « Confirm signup » doit afficher `{{ .Token }}`. Si la confirmation e-mail est désactivée, le compte est créé et connecté immédiatement.
6. Installez les dépendances déjà déclarées dans le `package.json` du projet (`npm install`), puis démarrez l'API (`npm start`).
7. Déployez le frontend et le backend. Le frontend utilise par défaut `${location.origin}/api`; si l'API est sur un autre domaine, définissez `window.KLSBET_API_URL` avant `app.js` avec l'URL publique correspondante.

## À propos des tours Aviator GM
Les tours sont synchronisés par horloge serveur et identiques pour tous les visiteurs. Le flux inclut un numéro commun, un coefficient commun, l'heure serveur, 30 tours d'historique et un engagement SHA-256 avec révélation de seed après le crash.

Ce moteur est un jeu MadBet indépendant qui génère ses propres tours partagés. Il n'est pas le moteur officiel Aviator. Cette mise à jour ne met pas en place de portefeuille, de dépôt, de retrait ou de pari en argent réel. Un jeu d'argent réel exige les autorisations légales applicables, un moteur audité, des contrôles d'équité et une infrastructure de paiement conforme.

## Dépannage de l’inscription
- L’inscription et la connexion utilisent désormais une adresse e-mail et un mot de passe (10 caractères minimum).
- Dans Supabase, vérifiez Authentication → Providers → Email et Authentication → Users.
- Si la confirmation est activée, vérifiez la boîte de réception et le dossier Spam. Le modèle « Confirm signup » doit contenir `{{ .Token }}` pour le code demandé par l’application.
- Si Supabase signale que l’adresse existe déjà, utilisez Connexion au lieu de créer un nouveau compte.
- N'utilisez jamais une clé `service_role` dans le navigateur. La clé publishable fournie est prévue pour être exposée, avec les règles d'accès adaptées.


## Compteurs en ligne et activité automatisée
- Le compteur « Joueurs en ligne » utilise Supabase Realtime Presence et compte les sessions authentifiées connectées au canal partagé.
- Exécutez `supabase/realtime_presence.sql` dans Supabase SQL Editor et vérifiez que Realtime est activé.
- Les huit profils d'activité sont explicitement identifiés « BOT · SIMULÉ » : ils sont générés côté serveur, identiques pour tous les visiteurs du même tour et n'effectuent aucun pari réel. Les mises/gains affichés sont virtuels.
- Le nombre de bots est séparé du nombre de vrais joueurs en ligne. Si Realtime n'est pas disponible, le compteur de joueurs affiche `—` plutôt qu'un nombre inventé.
- Le flux est un crash game MadBet indépendant, pas le jeu officiel Aviator.
