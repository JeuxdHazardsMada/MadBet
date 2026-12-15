# KLSBET 2.3.0 — Améliorations Aviator

## Inclus
- Bouton Auto Cashout ON/OFF indépendant pour chacun des deux emplacements.
- Seuil Auto Cashout configurable (1,01x à 1000x). Le navigateur déclenche une demande de cashout, mais le serveur décide et valide le paiement.
- Indicateur de connexion : en cours, hors ligne/serveur indisponible, connexion rétablie et synchronisation automatique par polling.
- Fenêtre Règles du jeu.
- Fenêtre Provably Fair / SHA-512 avec transparence sur les données absentes.
- Historique des 30 derniers tours et coefficients réellement enregistrés en base, via une fonction SQL dédiée.

## Installation
1. Remplacer les fichiers `index.html`, `app.js` et `styles.css` dans le projet.
2. Exécuter `supabase/migrations/20261214_klsbet_aviator_round_history.sql` dans le SQL Editor Supabase.
3. Déployer le frontend et tester avec un compte de test : perte réseau, retour réseau, mise, Auto Cashout ON/OFF et historique.

## Limite importante — Provably Fair SHA-512
Le backend actuellement présent dans le projet ne stocke ni seed serveur/client ni nonce vérifiable et ne calcule pas de SHA-512 pour chaque tour. L'interface le signale explicitement et n'invente pas de seeds ou de hashes. Le panneau Provably Fair complet, comparable à la capture fournie, nécessite une évolution du moteur serveur et de son schéma de données avant de pouvoir afficher des valeurs cryptographiques authentiques. Le hash ne doit jamais être fabriqué côté navigateur ni présenté comme une preuve.

## Sécurité
L'Auto Cashout est une demande automatique côté client ; la fonction SQL `klsbet_aviator_cashout` reste l'autorité pour vérifier le statut du tour, le coefficient et le paiement. Cette livraison n'est pas un audit de sécurité ni une certification du jeu.
