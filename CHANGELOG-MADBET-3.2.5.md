# MadBet 3.2.5 — Compte, Découvrir, SMS et suppression de compte

- Déplacement du bloc « Jeux actifs » (7 jeux existants) du Menu vers Découvrir, sans changer leurs actions.
- Boutons Déposer / Retirer côte à côte.
- Étape SMS mise en évidence pour dépôt et retrait. Le bouton de validation finale reste désactivé tant que l’utilisateur n’a pas coché la confirmation d’envoi.
- Mise en page des informations du compte simplifiée et responsive.
- Ajout d’une suppression définitive du compte en une seule RPC protégée, avec confirmation UI et verrou anti-double-clic.
- Migration SQL requise : `20261230_madbet_self_account_delete.sql`.

Note : l’application peut ouvrir l’application SMS du téléphone et demander une confirmation explicite, mais un navigateur web ne peut pas prouver techniquement qu’un SMS a réellement été envoyé par l’opérateur. La case d’attestation est donc une confirmation utilisateur, pas une preuve opérateur.
