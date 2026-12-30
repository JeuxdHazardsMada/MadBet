# MadBet 3.2.12 — Basketball BALLDONTLIE

- Ajout de l’intégration backend BALLDONTLIE NBA via `BALLDONTLIE_API_KEY` (clé conservée côté serveur).
- Ajout des routes `/api/sport/basketball/status`, `/api/sport/basketball/games` et `/api/sport/basketball/games/:id` avec cache et validation des paramètres.
- Activation de l’écran Basketball : calendrier NBA par date, scores, statut, pagination et détail avec scores par quart-temps.
- Conservation du fournisseur API-Football pour le football.
- Les statistiques détaillées des joueurs ne sont pas affichées car elles ne sont pas incluses dans l’offre gratuite BALLDONTLIE.
