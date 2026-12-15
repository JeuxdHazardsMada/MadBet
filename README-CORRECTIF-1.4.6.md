# KLSBET 1.4.6 — Activité et historique Aviator

## Inclus
- Onglets Toutes les mises / Précédent / Haut.
- Identifiants utilisateur masqués côté SQL (2 caractères + astérisques + 2 caractères).
- Mise, payout et multiplicateur provenant des enregistrements de paris réels.
- Historique des 30 derniers cashouts, du plus récent au plus ancien.
- Activité BOT explicitement marquée comme simulation et séparée des mises/gains réels.
- Nombre de participants calculé depuis les comptes ayant réellement misé sur le tour courant.

## Installation obligatoire
1. Déployer les fichiers frontend/backend de cette archive.
2. Dans Supabase SQL Editor, exécuter `supabase/migrations/20261212_klsbet_aviator_public_history.sql`.
3. Vérifier que la migration précédente `20261213_klsbet_aviator_cash_wallet.sql` est déjà appliquée et que les RPC de jeu fonctionnent.
4. Tester avec deux comptes : miser, cashout, vérifier Tous les mises, Précédent, Haut et historique.

Les bots sont visuellement présents à titre de simulation seulement. Ils ne débitent aucun portefeuille et ne génèrent aucun gain réel. Les montants des vrais joueurs viennent exclusivement des lignes `klsbet_aviator_bets`.
