KLSBET — PATCH 9 : FINAL SECURITY & PROVABLY FAIR AUDIT

CONTENU
- verifier.html : version hors ligne corrigée.
- audit_final_readonly.sql : contrôles SQL en lecture seule.

CORRECTION IMPORTANTE
La version précédente du vérificateur hors ligne encodait le Server Seed hexadécimal comme du texte UTF-8 pour la clé HMAC. Le moteur SQL utilise decode(server_seed,'hex'), donc les 32 octets représentés par l'hexadécimal. Cette différence pouvait produire un faux échec de vérification. Cette version importe désormais la clé HMAC comme octets hexadécimaux bruts, comme le moteur SQL.

INSTALLATION
1. Remplacer le fichier de l'outil hors ligne par verifier.html de ce patch (ou ouvrir directement ce fichier localement).
2. Dans Supabase SQL Editor, exécuter séparément les blocs SELECT de audit_final_readonly.sql.
3. Conserver les résultats des contrôles A à F.
4. Ne pas interpréter les tours antérieurs au PATCH 1 comme des erreurs automatiques : ils peuvent ne pas avoir de preuve.

LIMITES ET PRÉCAUTIONS
- Ce patch est un audit en lecture seule et un correctif du vérificateur local. Il ne modifie aucune table, aucun solde, aucune mise, aucun dépôt/retrait, aucun Auto Cashout et aucun résultat.
- Il ne certifie pas indépendamment le système et ne peut pas prouver qu'un administrateur de base de données privilégié n'a jamais modifié l'environnement.
- Le résultat du contrôle A doit être interprété selon les patches SQL réellement installés. Le contrôle D nécessite une revue manuelle des dates d'installation.
- Le endpoint Express src/routes/aviator.js visible dans le projet utilise un calcul temporel distinct de la partie Aviator GM pilotée par Supabase. Ne pas le considérer comme une preuve du moteur réel sans vérifier qu'il est effectivement utilisé par l'interface déployée.
- Aucun déploiement ni accès à votre projet Supabase/GitHub n'a été effectué depuis ce ZIP. Les contrôles doivent être exécutés dans votre environnement de test avant production.
