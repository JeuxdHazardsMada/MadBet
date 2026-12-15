# KLSBET 2.2.0 — correctifs livrés dans cette archive

## Modifications incluses
- Version applicative 2.2.0 et cache-busting CSS/JS.
- Retrait bloqué côté base de données entre 20:00 et 05:00, heure `Indian/Antananarivo`; dépôt inchangé.
- Catalogue Crash/Casino limité à Aviator, seul jeu câblé dans cette base de code; les jeux fictifs non opérationnels sont masqués.
- Suppression des lignes de bots synthétiques dans l'activité publique: le compteur et les mises affichent uniquement les données réellement enregistrées.
- Total des mises et nombre de participants du tour via RPC.
- Bandeau des 30 derniers coefficients réellement clôturés.
- Contrôles Auto mise et Auto cashout côté navigateur. Ils nécessitent que la page reste ouverte et connectée; le cashout final est toujours validé par la fonction serveur.

## Installation
1. Remplacer les fichiers du projet par le contenu de cette archive (ou fusionner les fichiers modifiés).
2. Exécuter `supabase/migrations/20261212_klsbet_v220_controls.sql` dans Supabase SQL Editor après les migrations précédentes du projet.
3. Déployer le frontend et redémarrer/redéployer l'API si elle est hébergée séparément.
4. Tester avec un compte de test avant toute utilisation.

## Non inclus / non certifié
- Cette base de code ne contient pas encore de mécanisme Provably Fair cryptographique complet avec engagement préalable du hash de seed, seed secrète révélée après le tour et vérification reproductible. Le libellé ne doit donc pas prétendre que le jeu est Provably Fair.
- L'Auto mise et l'Auto cashout sont pilotés par le navigateur: ils ne s'exécutent pas si l'application est fermée, suspendue ou déconnectée. Une automatisation garantie nécessite une logique serveur et une politique de risque testée.
- Aucun audit de sécurité, test de concurrence multi-joueurs ou test de production Supabase n'a été effectué ici. Ne pas activer en argent réel avant audit indépendant et vérification des obligations légales locales.
