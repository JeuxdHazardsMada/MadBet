# KLSBET — correctif authentification

Fichiers à remplacer uniquement :
- `index.html`
- `app.js`

## Corrections
- Le formulaire utilise maintenant l'adresse e-mail (plus de champ téléphone).
- Le profil affiche l'e-mail.
- Les inscriptions, vérifications OTP et connexions passent directement par Supabase Auth côté navigateur. Elles ne dépendent donc plus de `/api/auth/*` sur le domaine Cloudflare Pages/Workers.
- Les sessions sont relues depuis Supabase et le token est conservé localement pour les appels API protégés.
- Les erreurs d'API non JSON indiquent explicitement que le backend n'est pas déployé ou que son URL est incorrecte.
- Le polling Aviator ne démarre qu'après connexion.

## Configuration Supabase requise
Dans Supabase Dashboard :
1. Authentication → Providers → Email : activer Email.
2. Authentication → URL Configuration : ajouter le domaine public du site dans Site URL / Redirect URLs si demandé.
3. Pour une confirmation par code, le modèle « Confirm signup » doit afficher `{{ .Token }}`. Sinon, adapter le parcours au lien de confirmation utilisé par votre modèle.
4. Authentication → Users : vérifier qu'un compte de test est bien créé.

## Important : backend du jeu
L'authentification e-mail est indépendante du backend Express. Les routes Aviator (`/api/aviator/live`) nécessitent toujours que `src/server.js` soit déployé sur un hébergeur Node.js et que `window.KLSBET_API_URL` dans `index.html` pointe vers son URL publique, par exemple `https://votre-api.example.com/api`.
Le domaine `mg.klsbet.workers.dev` ne devient pas automatiquement un serveur Express simplement parce que les fichiers frontend y sont publiés. Sans URL réelle du backend, le jeu en direct peut encore afficher une erreur 404 ; je ne peux pas garantir le fonctionnement complet du jeu sans ce déploiement.

## Sécurité
Ne publiez jamais le fichier `.env` dans le dépôt frontend. Le secret `AVIATOR_ROUND_SECRET` présent dans l'archive fournie doit être remplacé par une nouvelle valeur aléatoire privée, car il a été inclus dans l'archive. Ne publiez jamais une clé `service_role`.
