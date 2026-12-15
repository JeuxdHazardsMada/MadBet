# KLSBET — correctif inscription / connexion

## Fichiers à remplacer
- `index.html`
- `app.js`
- `styles.css`

Ce correctif répare le décalage qui bloquait l'ouverture du formulaire : le JavaScript cherchait `#authEmail`, alors que la page ne contenait que `#authPhone`. Il corrige aussi la référence au champ de profil absent.

## Authentification
L'inscription, la vérification e-mail, la connexion, la récupération de session et la déconnexion utilisent maintenant directement Supabase Auth depuis le navigateur. Cela évite les appels `/api/auth/...` qui renvoyaient 404 sur le déploiement statique `workers.dev`. L'API Express reste nécessaire séparément pour les routes du jeu (`/api/aviator/...`), mais elle n'est plus requise pour créer un compte ou se connecter.

## Configuration Supabase obligatoire
Dans Supabase Dashboard :
1. `Authentication` → `Providers` → activer `Email`.
2. Régler les paramètres de confirmation selon le fonctionnement souhaité.
3. Si vous utilisez une confirmation par code, modifier le modèle e-mail **Confirm signup** pour afficher `{{ .Token }}` (et non uniquement un lien de confirmation).
4. Ajouter le domaine public du site dans `Authentication` → `URL Configuration` → `Site URL` et `Redirect URLs` si vous utilisez des liens de confirmation.
5. Vérifier que l'URL Supabase et la clé **publishable/anon** du script de `index.html` correspondent au même projet Supabase. Ne jamais mettre une `service_role` key dans le navigateur.

## Déploiement
Remplacer uniquement les trois fichiers listés ci-dessus dans le projet, puis redéployer le site Cloudflare Pages/Workers. Vider le cache du navigateur ou ouvrir le site dans un onglet privé pour tester.

## Tests à effectuer
- Ouvrir **Créer un compte** : le formulaire doit s'ouvrir.
- Créer un compte avec une adresse e-mail non utilisée et un mot de passe de 10 caractères minimum.
- Si la confirmation est activée, saisir le code reçu par e-mail.
- Se déconnecter puis tester **Connexion** avec le même e-mail et mot de passe.
- Vérifier l'utilisateur dans `Supabase → Authentication → Users`.

Le succès final dépend de la configuration du projet Supabase, de la délivrabilité des e-mails et du déploiement effectif. Ce correctif ne peut pas tester ces services distants depuis le ZIP.
