KLSBET — FOOT VIRTUEL / BASE DE MIGRATION
========================================

CONTENU
- supabase/migrations/20261213_klsbet_virtual_mga_foundation.sql

IMPORTANT — STATUT
Ce paquet est une migration de fondation et non une activation de paris MGA.
Le ZIP source KLSBET-main (3).zip contient actuellement :
- src/routes/virtual.js avec POST /bet qui renvoie HTTP 423 ;
- des migrations de paris et résultats en lecture seule ;
- cash_wallets protégé contre les écritures directes depuis le navigateur.

La migration ci-jointe prépare le stockage partagé des matchs, les jambes de coupon,
les clés d'idempotence et le ledger. Elle ne débite pas encore cash_wallets et ne
règle pas les gains. Cela est volontaire : activer des mises réelles avec des cotes
ou des résultats que le navigateur peut falsifier pourrait entraîner une perte
financière pour les utilisateurs.

INSTALLATION DE TEST
1. Sauvegarder le projet Supabase et la base avant toute migration.
2. Ouvrir Supabase > SQL Editor.
3. Coller le fichier SQL et l'exécuter sur un projet de TEST, pas sur la production.
4. Vérifier que les tables et index sont créés sans erreur.
5. Ne pas retirer le verrou HTTP 423 de src/routes/virtual.js.

CE QUI RESTE À FAIRE AVANT UNE ACTIVATION
- Générateur serveur autoritaire qui crée et persiste les matchs et marchés partagés.
- Planification serveur persistante (cron/pg_cron ou tâche backend) pour faire évoluer
  les matchs même sans utilisateur connecté.
- Endpoint backend authentifié utilisant une clé service_role conservée uniquement
  dans les secrets serveur, jamais dans app.js, index.html ou un dépôt public.
- Transaction atomique vérifiant statut upcoming, cote canonique, montant, solde,
  idempotence et débit cash_wallets.
- Règlement serveur idempotent, journal de crédit et contrôle contre le double paiement.
- Tests d'intégration et audit de sécurité sur un environnement isolé.
- Vérification des autorisations/licences applicables avant toute mise en argent réel.

AUCUNE CLÉ PRIVÉE N'EST INCLUSE.
Ne jamais publier .env, .dev.vars, service_role key ou KLSBET_VIRTUAL_API_KEY.
