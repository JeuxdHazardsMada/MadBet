KLSBET — Correctif ciblé du placement Football Virtuel

FICHIER À REMPLACER
- app.js : version racine chargée par index.html.

CORRECTION APPORTÉE
- Réutilise le même request_id lorsque le même coupon est renvoyé après une coupure réseau.
- Cela permet à l'idempotence SQL V4 d'éviter un deuxième débit si le premier appel a été validé par PostgreSQL mais que la réponse n'a pas atteint le téléphone.
- Un nouveau request_id est créé si la sélection ou le montant change.
- Affiche le message, le code, les détails et l'indication Supabase pour faciliter le diagnostic d'un refus réel.

À SAVOIR
- L'interface racine utilise directement Supabase RPC `klsbet_virtual_v4_place_bet`.
- Elle n'appelle pas `/api/virtual/bet`. Le routeur src/routes/virtual.js n'est d'ailleurs pas monté dans src/server.js dans cette archive ; son HTTP 423 n'est donc pas le chemin emprunté par ce bouton.
- Le débit doit rester effectué uniquement par la fonction SQL V4 transactionnelle. Ne pas autoriser d'UPDATE direct sur cash_wallets depuis le navigateur.
- Le correctif ne simule pas de solde, ne crédite pas artificiellement de fonds et ne désactive aucun contrôle de sécurité.

INSTALLATION
1. Faire une sauvegarde du dépôt et de Supabase.
2. Remplacer uniquement le fichier racine `app.js` par celui fourni.
3. Commit/push sur la branche de déploiement et attendre le nouveau déploiement.
4. Dans Supabase SQL Editor, exécuter `VERIFICATION-PLACEMENT-VIRTUEL.sql` (lecture seule).
5. Vérifier que toutes les lignes `present` sont `true`, que les matchs `scheduled` existent avec `market_data.markets`, et que `authenticated_can_place_via_rpc` vaut `true`.
6. Faire le test uniquement avec un compte de test et une petite mise autorisée, en environnement de staging avant toute mise en production.

Si le placement échoue encore, le message affiché dans l'application inclura maintenant le code et les détails Supabase. Ce message est nécessaire pour corriger précisément la contrainte ou la migration manquante ; ne pas enlever les contrôles SQL.

ATTENTION
Ce correctif ne remplace pas un audit réglementaire, de sécurité, de lutte contre la fraude et de règlement des paris. Les marchés générés par le moteur sont des événements virtuels KLSBET, pas des matchs/résultats officiels.
