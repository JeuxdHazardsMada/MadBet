KLSBET FOOT VIRTUEL — V4 (placement de pari MGA)

Cette archive est un patch ciblé pour le dépôt KLSBET-main (3). Elle n'est pas un projet complet.

CONTENU
- app.js, index.html, styles.css : fichiers frontend mis à jour (à copier à la racine du projet, qui est leur emplacement dans l'archive source KLSBET-main (3)).
- migration V1 : nécessaire si elle n'a pas encore été appliquée; elle ajoute market_data, events et la RPC de lecture des matchs.
- migration V4 : crée les tickets, leurs sélections, le ledger et la RPC transactionnelle de placement.

ORDRE DE DÉPLOIEMENT
1. Sauvegarder le projet et la base Supabase.
2. Si V1 n'a pas été appliquée, exécuter d'abord 20261213_klsbet_virtual_v1_shared_matches.sql dans Supabase SQL Editor.
3. Exécuter ensuite 20261213_klsbet_virtual_v4_place_bet.sql.
4. Copier app.js, index.html et styles.css à la racine du dépôt (remplacer uniquement ces trois fichiers).
5. Commit/Push GitHub et attendre le déploiement du site.

PRÉREQUIS EXACTS
- Les migrations existantes du projet qui créent public.klsbet_virtual_match_results, public.cash_wallets et public.profiles doivent déjà être appliquées.
- profiles.user_id, profiles.is_suspended, cash_wallets.user_id, cash_wallets.balance et cash_wallets.updated_at doivent exister.
- La migration V1 ajoute market_data et la RPC klsbet_virtual_v1_get_matches.
- Les matchs doivent déjà être insérés dans klsbet_virtual_match_results avec des market_data conformes :
  {"markets":[{"id":"1x2","name":"Résultat","selections":[{"id":"home","label":"1","odds":2.1},{"id":"draw","label":"N","odds":3.2},{"id":"away","label":"2","odds":3.4}]}]}

CE QUE V4 FAIT
- Vérifie la session, le profil non suspendu, la mise (1 000 à 500 000 MGA), le solde et les sélections.
- Revalide dans PostgreSQL que chaque match est encore scheduled et que le coup d'envoi est futur.
- Reprend les cotes depuis market_data côté base; les cotes envoyées par le navigateur ne sont pas la source d'autorité.
- Verrouille le portefeuille avec SELECT ... FOR UPDATE puis débite cash_wallets dans la même transaction que la création du ticket et du ledger.
- Empêche le double débit pour le même request_id.
- L'utilisateur authentifié ne peut lire que ses propres tickets et mouvements via les RPC prévues.

LIMITES IMPORTANTES
- V4 ne génère pas encore automatiquement le calendrier/matchs au niveau serveur.
- V4 ne calcule ni ne paie encore les gains. Les tickets restent pending; ne les considérez pas comme des gains disponibles.
- Les marchés et cotes doivent être insérés par un processus de confiance. N'autorisez jamais les clients à modifier match_results ou market_data.
- Ce patch utilise Supabase RPC comme backend transactionnel. Il n'utilise aucun fournisseur/API sportif externe.
- Ne déployez pas de paris en argent réel avant audit de sécurité, tests sur un projet de staging et validation des autorisations légales applicables.

TESTS MANUELS OBLIGATOIRES EN STAGING
- Solde inférieur à la mise : RPC refuse, solde inchangé, aucun ticket.
- Match live/finished ou coup d'envoi passé : RPC refuse, solde inchangé.
- Cote/sélection inconnue : RPC refuse, solde inchangé.
- Coupon valide : un ticket et un ledger bet_debit sont créés, solde diminué exactement de la mise.
- Même user_id + même request_id : aucun second débit.
- Deux paris concurrents avec solde insuffisant pour les deux : un seul doit réussir si le solde ne couvre qu'une mise.
- Utilisateur A ne peut pas lire les tickets/ledger de B.
