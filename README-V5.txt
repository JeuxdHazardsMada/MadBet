KLSBET FOOT VIRTUEL — V5 : RÈGLEMENT DES TICKETS

CONTENU
- app.js, index.html, styles.css : interface V4 conservée sans changement visuel.
- migrations V1 et V4 : prérequis de la fondation matchs partagés et du placement MGA.
- migration V5 : règlement transactionnel des tickets dont tous les matchs sont terminés.

CE QUE FAIT V5
- Attend que tous les matchs d'un ticket soient finished ou cancelled.
- Évalue le marché 1X2 standard : home/1/local, draw/X/N, away/2/visitor.
- Si toutes les sélections sont gagnantes, crédite potential_payout dans cash_wallets.
- Si au moins une sélection est perdante, le ticket est perdu sans crédit.
- Si un match est annulé, rembourse la mise totale du ticket (void).
- Écrit le mouvement dans klsbet_virtual_wallet_ledger.
- Verrouille les tickets et les portefeuilles ; le traitement est transactionnel et évite un second règlement.
- Les marchés non reconnus restent pending : ils ne sont jamais considérés perdants automatiquement.
- La fonction de règlement est réservée à service_role / postgres, pas au navigateur.

PRÉREQUIS
1. La migration originale du projet doit déjà avoir créé : profiles, cash_wallets et klsbet_virtual_match_results.
2. Appliquer V1 puis V4 si elles ne sont pas encore installées.
3. Appliquer ensuite V5 : supabase/migrations/20261213_klsbet_virtual_v5_settlement.sql.
4. Garder les droits d'écriture des résultats et des marchés réservés au backend de confiance.

INSTALLATION
1. Faire une sauvegarde de la base Supabase.
2. Ouvrir Supabase Dashboard > SQL Editor.
3. Exécuter dans l'ordre : V1, V4, puis V5 (uniquement celles qui ne sont pas déjà appliquées).
4. Ne pas réexécuter une migration si elle est déjà appliquée dans le projet ; gérer les migrations via le suivi habituel du projet.
5. Tester sur un projet de staging avec de petits montants fictifs avant toute activation.

LANCER LE RÈGLEMENT (TEST / OPÉRATION MANUELLE)
Depuis le SQL Editor en rôle postgres :
  select public.klsbet_virtual_v5_settle_finished_tickets(100);

Pour l'automatiser, appeler cette fonction depuis une tâche planifiée ou un backend de confiance avec une clé service_role stockée côté serveur uniquement. Ne jamais mettre service_role dans app.js, index.html, styles.css ou tout fichier public.

VÉRIFICATION
  select id, status, stake, potential_payout, settled_at
  from public.klsbet_virtual_tickets
  order by created_at desc limit 30;

  select ticket_id, entry_type, amount, balance_after, created_at
  from public.klsbet_virtual_wallet_ledger
  order by created_at desc limit 50;

LIMITES V5
- V5 ne génère pas les matchs et ne calcule pas leurs scores ; elle règle seulement les tickets à partir de résultats déjà enregistrés de façon fiable dans klsbet_virtual_match_results.
- V5 ne règle que le marché 1X2 avec les identifiants indiqués. Les autres marchés restent pending et nécessitent une règle vérifiée.
- La fonction ne crée pas de cron automatiquement. La planification doit être configurée séparément.
- Le navigateur n'a pas accès à la fonction de règlement.
- Cette archive est un patch V5, pas une copie complète du dépôt KLSBET.

SÉCURITÉ / CONFORMITÉ
Ne pas exploiter des paris en argent réel avant audit indépendant, tests de concurrence et de règlement, validation des règles de jeu et vérification des autorisations légales applicables. Tester d'abord sur staging.
