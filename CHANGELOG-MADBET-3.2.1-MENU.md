# MadBet 3.2.1 — Menu principal

## Interface
- Refonte du Menu avec recherche intégrée et six univers : Sports, Casino, Virtuel, Hippique, Loterie et Betcode/Ticket.
- Ajout de raccourcis À la une, Live, Football, Tennis, Basketball et Volleyball.
- Ajout d'un répertoire de compétitions populaires, de rubriques d'aide, de règles, de promotions et du lien de téléchargement Android.
- Conservation des sept accès de jeux déjà présents dans le Menu.
- Adaptation responsive pour les écrans mobiles et maintien de la palette sombre MadBet.

## Fonctionnement et transparence
- La recherche filtre les univers, les compétitions, les rubriques d'aide et les jeux affichés.
- Les raccourcis de sport et les compétitions ouvrent une page dédiée.
- Les calendriers, cotes et résultats sportifs restent signalés comme indisponibles tant qu'un fournisseur officiel n'est pas connecté. Aucun match ni aucune cote fictive n'est généré.
- Les fonctions de jeux, de portefeuille, d'authentification et d'administration n'ont pas été remplacées par cette mise à jour.

## Validation effectuée
- `node --check` sur les fichiers JavaScript modifiés.
- 33 tests Node existants réussis.
- Vérification syntaxique HTML et CSS ; identifiants HTML uniques.
- Vérification statique des contrôles du Menu et des chemins APK.
- Le test navigateur automatisé n'a pas pu être exécuté dans l'environnement de travail, qui bloque l'accès Chromium aux pages locales.
