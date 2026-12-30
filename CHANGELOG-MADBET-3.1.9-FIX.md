# MadBet 3.1.9 — Correctif gestion des versions
- Intégration dans les deux entrées réellement déployables : `/` et `/app/`.
- Onglet Versions ajouté à la navigation Admin avec affichage du panneau et chargement des données.
- Publication réservée au rôle `admin` via RPC Supabase.
- Notification des utilisateurs via Supabase Realtime et contrôle périodique de secours.
- Mise à jour des versions et paramètres cache-busting des deux pages et manifestes.
- Migration SQL à exécuter avant usage : `supabase/migrations/20261230_madbet_app_release_manager.sql`.
- La publication de version n’effectue pas le déploiement Cloudflare des fichiers : déployer d’abord, publier ensuite.
