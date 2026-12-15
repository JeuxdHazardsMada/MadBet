# KLSBET — Correctif erreur 404 Connexion / Inscription

## Fichier à remplacer
- `app.js`

## Cause identifiée
Dans la version fournie, le navigateur envoyait l'inscription, la connexion, la vérification e-mail, la récupération de session et la déconnexion vers `${location.origin}/api/auth/...`.
Le site est publié sur `mg.klsbet.workers.dev`, mais le projet fourni ne contient pas de Worker qui expose ces routes `/api/auth`. Le serveur Express (`src/server.js`) existe séparément : s'il n'est pas déployé et relié au domaine, les appels renvoient 404.

## Correctif appliqué
L'authentification du navigateur utilise maintenant directement Supabase Auth via le client Supabase déjà chargé dans `index.html` :
- création de compte avec e-mail et mot de passe;
- code de confirmation e-mail via `verifyOtp` de type `signup`;
- connexion avec `signInWithPassword`;
- récupération et renouvellement de session Supabase;
- déconnexion Supabase.

Les appels `/api/aviator/...` restent dirigés vers l'API KLSBET. Ce correctif supprime uniquement la dépendance à `/api/auth/...`; il ne remplace pas le déploiement backend nécessaire aux fonctions Aviator.

## Configuration Supabase à vérifier
Dans le même projet Supabase dont l'URL et la clé publishable sont configurées dans `index.html` :
1. Authentication → Sign In / Providers → Email : activé.
2. Si « Confirm email » est activé, le modèle « Confirm signup » doit contenir `{{ .Token }}` pour que l'utilisateur puisse saisir le code à 6 chiffres dans l'application.
3. Authentication → URL Configuration : ajouter `https://mg.klsbet.workers.dev` aux URL autorisées si des liens e-mail de confirmation sont utilisés.
4. Vérifier que la clé dans `index.html` est une clé publishable/anon du même projet. Ne jamais mettre une clé `service_role` dans le navigateur.

## Déploiement
1. Remplacer `app.js` à la racine du site.
2. Redéployer le site Cloudflare.
3. Ouvrir le site dans un onglet privé ou vider le cache.
4. Tester une nouvelle adresse e-mail, confirmer le code, puis se déconnecter et tester la connexion.

## Limites de vérification
Le code client a été contrôlé syntaxiquement. Je ne peux pas vérifier la création réelle d'un utilisateur sans accès au projet Supabase, à la configuration Email et à la livraison des e-mails. Les fonctions Aviator qui utilisent `/api/aviator/...` nécessitent toujours que le backend Express soit déployé et que `KLSBET_API_URL` pointe vers son URL réelle.
