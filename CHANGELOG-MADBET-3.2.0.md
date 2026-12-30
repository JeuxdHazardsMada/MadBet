# MadBet 3.2.0 — Version réelle, parcours Wallet et téléphone
- Version locale synchronisée sur les deux pages, les deux manifestes et les libellés de pied de page.
- Affichage de la dernière version publiée via RPC Supabase, avec actualisation Realtime et contrôle de secours toutes les 60 secondes. Une version distante plus ancienne ne peut pas faire régresser le numéro déployé.
- Parcours Dépôt et Retrait en trois écrans distincts avec vérification obligatoire avant création de demande. Les RPC de paiement existantes sont conservées.
- Ajout du numéro de téléphone au compte via les métadonnées du profil Auth Supabase. Le retrait reprend ce numéro en lecture seule et bloque la demande si le numéro n’est pas enregistré.
- Libellés d’historique des transactions affinés pour distinguer attente, traitement, validation, refus et annulation.
- Le menu Admin Versions et sa migration Supabase précédente sont inclus.
- À déployer sur Cloudflare; exécuter la migration SQL si elle n’a pas encore été appliquée.
