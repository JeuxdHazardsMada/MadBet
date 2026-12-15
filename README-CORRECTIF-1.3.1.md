# KLSBET 1.3.1 — Correctif Auth, Admin, portefeuille et icônes

## Fichiers
- `index.html`, `app.js`, `styles.css` : authentification Supabase directe, tableau admin, icônes SVG officielles et version.
- `supabase/migrations/20261211_klsbet_131_profiles_admin_zero_wallet.sql` : profils, rôle admin, portefeuille initial à 0 MGA et RPC admin.
- `package.json` : version 1.3.1.

## Installation obligatoire
1. Déployer les fichiers front-end.
2. Dans Supabase > SQL Editor, exécuter toute la migration SQL fournie.
3. Dans Supabase > Authentication > Providers > Email, activer Email. Pour la vérification par code, configurer le modèle de confirmation avec `{{ .Token }}`.
4. Dans Authentication > URL Configuration, ajouter l'URL exacte du site dans Site URL et Redirect URLs.
5. Créer le compte `klsbet.mg@gmail.com` depuis l'écran Créer un compte, confirmer l'adresse e-mail, puis exécuter à nouveau la dernière instruction `UPDATE ... role='admin'` de la migration (si le compte n'existait pas au moment du premier passage).
6. Se déconnecter puis se reconnecter. Le bouton Administration apparaît dans Menu.

## Sécurité et limites
- L'application utilise la clé Supabase publishable déjà prévue côté navigateur. Ne jamais exposer une service-role key.
- Le rôle admin est vérifié côté base via `profiles.role`; masquer un bouton dans le navigateur ne constitue pas une sécurité à lui seul.
- Le compte n'est pas créé automatiquement: le propriétaire doit choisir son mot de passe et confirmer son e-mail.
- Tous les nouveaux portefeuilles démarrent à 0 MGA. Aucun dépôt/retrait réel n'est simulé; un prestataire de paiement et des contrôles serveur sont nécessaires avant activation.
- Les soldes déjà existants ne sont pas remis à zéro par cette migration.
- L'authentification ne dépend plus des routes `/api/auth/*` du Worker/Express; l'authentification et le renouvellement de session sont gérés par Supabase JS. Les API `/api/aviator/*` restent séparées et nécessitent leur backend.
