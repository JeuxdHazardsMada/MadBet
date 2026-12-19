# MadBet 2.6.1 — Correctifs de stabilité

Date : 19 décembre 2026

## Correctifs inclus
- Sécurisation des abonnements Realtime lorsque le compteur de présence optionnel n'est pas présent.
- Le bouton de déconnexion du profil est maintenant présent dans la page Compte et son listener est tolérant à l'absence de l'élément.
- Initialisation du formulaire de dépôt protégée : les éléments requis sont contrôlés avant l'ajout des événements.
- Les éléments d'aperçu USSD et de solde sont vérifiés avant mise à jour pour éviter une exception DOM.
- Synchronisation des copies `index.html`, `app.js`, `styles.css`, `admin-enhancements.js` et `network-status.js` entre la racine et `app/`.
- Version applicative unifiée en 2.6.1 et cache-busting des scripts.
- Migration SQL additive pour rendre compatibles les deux anciens schémas `madbet_public_ads` (`object_path/mime_type` et `storage_path/public_url`).

## Validation locale effectuée
- `node --check` réussi sur les 15 fichiers JavaScript du projet.
- Les listeners jQuery ciblant des IDs absents du HTML statique ont été contrôlés ; aucun listener direct non protégé ne cible désormais un ID absent.
- Les copies racine et `app/` des fichiers d'entrée sont identiques.

## À exécuter avant déploiement
1. Sauvegarder la base Supabase.
2. Exécuter `supabase/migrations/20261219_madbet_repair_public_ads_schema.sql` dans Supabase SQL Editor.
3. Déployer le contenu de la racine du projet sur l'hébergement frontend.
4. Redémarrer le service backend avec les variables d'environnement existantes.
5. Tester en production : inscription, confirmation e-mail, connexion, actualisation de page, déconnexion, navigation, dépôt/retrait en demande, et accès admin.

## Limites de cette livraison
Les appels réels à Supabase, Render et les flux de paiement MVola/Orange Money ne peuvent pas être certifiés depuis le ZIP seul. Aucun dépôt ni retrait n'est crédité par ce correctif ; les demandes restent soumises aux RPC et à la validation administrative déjà configurées.
