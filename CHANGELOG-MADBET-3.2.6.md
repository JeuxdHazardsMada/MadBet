# MadBet 3.2.6

- Compte: dépôt/retrait restent côte à côte, y compris petits écrans; détails en texte simple avec séparateurs plutôt que cadres autour de chaque texte.
- Accueil/Jeux: espacements et alignement des cartes renforcés.
- Suppression de compte: parcours en 5 étapes (solde 0 MGA, nom et e-mail du compte, réauthentification mot de passe sans stockage, CIN image privée, confirmation). La demande reste en attente de l’administration; l’authentification est bloquée via `auth.users.banned_until`.
- Admin: liste des demandes, consultation CIN par URL signée, approbation (suppression) ou refus (déblocage). Le téléphone est conservé dans `madbet_reserved_phones` après approbation.

Migration requise: `20261230_madbet_admin_approved_account_deletion.sql`.
