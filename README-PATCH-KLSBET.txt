KLSBET – correctifs combinés

Fichiers inclus :
- app.js et app/app.js : dialogues Admin Premium + affichage des résultats Foot Virtuel et lecture via klsbet_virtual_my_bets_with_results.
- styles.css et app/styles.css : styles des dialogues Admin et de la page APK.
- index.html et app/index.html : entrée Menu et page de téléchargement APK.
- downloads/KLSBET.apk : fichier APK fourni dans le patch Menu.

Installation : remplacez uniquement les fichiers correspondants dans votre projet, en conservant vos fichiers .env et .dev.vars.

Important :
- La demande Dépôt/Retrait est déjà créée côté Supabase par klsbet_create_cash_request dans le code source examiné; ce patch ne modifie pas son workflow.
- Le compteur réel de téléchargements APK n'est PAS inclus : le patch Menu existant ne contient pas de compteur backend fiable. Aucun chiffre simulé n'est affiché.
- Le crédit automatique des gains Foot Virtuel dépend de la fonction de règlement serveur déjà déployée et de son ordonnanceur Supabase/cron. Ce patch affiche les résultats retournés par klsbet_virtual_my_bets_with_results; il ne remplace pas le règlement serveur et ne peut pas confirmer votre configuration live.
- Si la migration SQL shared_results_readonly n'est pas déjà appliquée, appliquez supabase/migrations/20261213_klsbet_virtual_shared_results_readonly.sql depuis le projet d'origine.
