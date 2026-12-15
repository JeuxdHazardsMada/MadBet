KLSBET FOOT VIRTUEL — VERSION 6
Synchronisation Realtime + règlement automatique des tickets terminés

CONTENU DU PATCH
- app.js : écoute Realtime des changements sur les matchs et événements ; conserve le rafraîchissement de secours toutes les 15 secondes ; ferme proprement le canal à la sortie de la page.
- index.html : retire le texte obsolète qui disait qu'aucun montant n'était débité dans cette version.
- supabase/migrations/20261213_klsbet_virtual_v6_realtime_cron.sql : active pg_cron, planifie le règlement V5 chaque minute et ajoute les tables de matchs/événements à la publication Realtime si elle existe.

PRÉREQUIS OBLIGATOIRES
Les migrations V1, V4 et V5 doivent déjà être appliquées dans le même projet Supabase.
V6 ne remplace pas ces migrations et ne doit pas être appliquée avant elles.

INSTALLATION
1. Faire une sauvegarde de la base Supabase.
2. Supabase Dashboard > SQL Editor : exécuter le fichier
   supabase/migrations/20261213_klsbet_virtual_v6_realtime_cron.sql
   avec le rôle postgres.
3. Remplacer dans GitHub le fichier app.js par celui du ZIP.
4. Remplacer index.html par celui du ZIP.
5. Ne pas remplacer styles.css : aucun changement CSS n'est requis pour V6.
6. Commit/Push puis attendre le déploiement du site.
7. Dans l'application, ouvrir Foot Virtuel et vérifier le statut de synchronisation.

VÉRIFICATION CRON
Exécuter dans SQL Editor :
  select jobid, jobname, schedule, active
  from cron.job
  where jobname = 'klsbet-virtual-ticket-settlement-v6';

Voir l'historique :
  select j.jobname, r.status, r.start_time, r.end_time, r.return_message
  from cron.job j
  join cron.job_run_details r using (jobid)
  where j.jobname = 'klsbet-virtual-ticket-settlement-v6'
  order by r.start_time desc limit 10;

CE QUE V6 FAIT
- Le règlement V5 des tickets dont les matchs sont déjà marqués finished/cancelled est appelé automatiquement chaque minute.
- Les changements des matchs et événements peuvent rafraîchir l'interface en temps réel via Supabase Realtime.
- Un rafraîchissement de secours toutes les 15 secondes reste actif.
- Le canal Realtime est fermé lorsque l'utilisateur quitte Foot Virtuel.

CE QUE V6 NE FAIT PAS
- V6 ne crée pas de matchs et ne génère pas de scores/buteurs.
- V6 ne démarre ni ne termine les matchs automatiquement : il faut toujours qu'un moteur serveur de confiance écrive les statuts et résultats dans klsbet_virtual_match_results et les événements dans klsbet_virtual_match_events.
- V6 n'ajoute aucun fournisseur/API sportive externe.
- La génération de rencontres et de résultats virtuels nécessite une règle de compétition clairement définie et auditée. Ne pas présenter des résultats synthétiques comme des résultats de rencontres réelles.

SÉCURITÉ
- Le règlement V5 reste réservé au rôle de confiance ; le navigateur ne peut pas l'appeler.
- Ne jamais mettre la clé service_role dans app.js ou index.html.
- La migration V6 planifie seulement la fonction de règlement V5 ; elle ne modifie pas les soldes directement depuis le navigateur.
- Tester sur un projet staging avec des soldes fictifs avant toute activation. Une revue juridique et de sécurité indépendante est nécessaire avant tout usage avec de l'argent réel.
