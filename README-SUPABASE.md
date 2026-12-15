# KLSBET — fichiers modifiés pour Supabase

Ces fichiers remplacent les fichiers homonymes du projet. Les autres fichiers existants restent inchangés.

## Configuration
Copiez `.env.example` vers `.env`, puis installez les dépendances avec `npm install`.
Le projet utilise le vrai endpoint Supabase indiqué dans la configuration et la clé publishable fournie.

## Base de données
Exécutez `supabase/schema.sql` dans Supabase Dashboard > SQL Editor.
Activez Email dans Authentication > Providers > Email. Si la confirmation d’adresse est activée, configurez le modèle « Confirm signup » pour afficher `{{ .Token }}` : l’application demande ce code avant la première connexion.

## Démarrage
`npm run dev` lance l'API sur le port 4000.
Pour un site hébergé, changez `FRONTEND_ORIGIN` et configurez `window.KLSBET_API_URL` dans le HTML avant `app.js` pour pointer vers l'URL publique de votre API.

## Important
Le portefeuille et les parties restent strictement en crédits démo. La clé publishable est conçue pour être exposée côté client; ne communiquez jamais une secret/service_role key.
Le moteur de partie est une simulation simple, pas le jeu officiel Aviator ni un système certifié. Aucune transaction en argent réel n'est incluse.
