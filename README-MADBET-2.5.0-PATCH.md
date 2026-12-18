# MadBet v2.5.0 — patch d'amélioration

## Fichiers fournis
- `app.js` et `app/app.js` : navigation sécurisée des jeux, abandon serveur des mises actives lors d'un changement de page, contrôle de disponibilité des jeux, correction du cashout des jeux partagés (RPC `madbet_v33_cashout`), conservation des mises sélectionnées et pagination de l'historique.
- `index.html` et `app/index.html` : version 2.5.0, avertissement avant les mises et commandes de pagination.
- `styles.css` et `app/styles.css` : présentation des avertissements et de la pagination.
- `admin-enhancements.js` et `app/admin-enhancements.js` : onglet Admin d'activation/désactivation des 22 entrées de jeux, affiché par groupes de cinq; l'interface distingue les moteurs intégrés, les contrôles serveur actifs et les entrées catalogue seulement.
- `src/server.js` : montage de la route API Foot Virtuel existante.
- `package.json`, `manifest.json` : version 2.5.0.
- `supabase/migrations/20261218_madbet_v38_game_controls_and_abandon.sql` : contrôles persistants des jeux, journal Admin, abandon des mises, historique paginé et distribution bornée des nouveaux tours SkyMe/OriZ/ProteX/SpliX.

## Installation
1. Sauvegarder le dépôt actuel.
2. Remplacer les fichiers fournis en conservant leur emplacement (les copies racine et `app/` sont toutes deux incluses pour les déploiements MadBet existants).
3. Dans Supabase SQL Editor, exécuter une seule fois `20261218_madbet_v38_game_controls_and_abandon.sql`.
4. Déployer le backend Render (`npm start`) et le frontend Cloudflare.
5. Vérifier l'onglet Administration → Contrôle jeux. Tester chaque activation/désactivation avec un compte utilisateur normal.

## Changements importants
- Le frontend Crash partagé appelle maintenant `madbet_v33_cashout`, qui est la RPC financière idempotente autorisée par la migration v2.4.39. L'ancien `madbet_v30_cashout` avait été révoqué; c'était la cause directe du cashout refusé dans cette interface.
- Les montants de mise SkyMe/OriZ/ProteX/SpliX sont mémorisés séparément pour chaque jeu et chaque position, même quand le tour change.
- La sortie d'une page de jeu appelle `madbet_abandon_active_bets()`. Les tickets Aviator/JetX et Crash partagé encore actifs, ainsi que les parties MinoS actives, deviennent perdants sans remboursement. La mise en portefeuille n'est jamais ajustée côté navigateur.
- Les moteurs des tours partagés continuent de tourner quand un jeu est désactivé. Le contrôle bloque les nouvelles mises au niveau des insertions serveur; la réactivation n'arrête ni ne redémarre les tours.
- Les nouveaux coefficients SkyMe/OriZ/ProteX/SpliX sont plafonnés à 20.00x selon une distribution déterministe basée sur le seed; les tours déjà créés ne sont pas modifiés. La distribution est commune à tous les joueurs et ne dépend ni du montant ni du profil.

## Limites à connaître avant production
- Le contrôle serveur des mises est appliqué aux tables `klsbet_game_bets`, `madbet_v30_shared_bets`, `madbet_minos_games` et `madbet_kenod_rounds`. L'archive source ne contient pas la définition SQL de `klsbet_virtual_v4_place_bet` ni le schéma de ses tables; Foot Virtuel reçoit le contrôle à l'ouverture et juste avant le placement, mais sa vérification SQL serveur et l'abandon de ses coupons ne peuvent pas être garantis par ce patch sans la migration/schema source correspondante.
- L'abandon automatique dépend de l'événement de navigation dans l'application. Une fermeture brutale du navigateur, une perte réseau ou un crash avant l'appel RPC peut empêcher l'appel; le serveur ne peut pas déduire avec certitude une navigation volontaire depuis un onglet fermé.
- Les 22 entrées du catalogue sont présentes dans `madbet_game_controls`. Les moteurs réellement intégrés sont identifiés dans l'Admin. Les entrées catalogue sans moteur ne deviennent pas jouables par simple activation : leur moteur doit être développé/intégré séparément.
- Les interfaces séparées existantes de SkyMe, OriZ, ProteX, SpliX, KenoD et MinoS sont conservées; ce patch corrige leur logique et leur historique, mais ne remplace pas intégralement leur direction artistique par six nouveaux designs.
- Aucun fichier historique/migration n'a été supprimé : les copies racine et `app/` sont conservées parce que les notes de déploiement du dépôt montrent que les deux chemins ont été utilisés. Une suppression sans test de déploiement risquerait de casser la version publiée.
- Le ZIP ne peut pas valider la configuration réelle du projet Supabase, ses permissions existantes, ni les secrets Render/Cloudflare. La migration doit être exécutée et testée sur votre projet avant toute mise en production.

## Tests réalisés sur le paquet
- Vérification syntaxique Node.js (`node --check`) sur les scripts frontend et backend modifiés.
- Vérification de cohérence des versions frontend/package.
- Pas de test de connexion au projet Supabase réel ni de simulation de transactions de portefeuille en production.
