# KLSBET — Connexion du solde approuvé à Aviator

Cette livraison connecte uniquement Aviator au portefeuille `cash_wallets` existant.

## Comportement
- Un dépôt n'est disponible qu'après approbation par l'administrateur, via le mécanisme de caisse déjà présent.
- Une mise Aviator est débitée côté serveur dans une transaction SQL. Le navigateur ne peut pas modifier le solde ni décider du gain.
- Un cashout est calculé et validé côté serveur à partir de l'heure du tour et du multiplicateur serveur.
- Le tour est partagé entre les joueurs. Placer une mise ne redémarre pas le tour.
- Sans solde suffisant, la mise est refusée.

## Installation obligatoire
1. Faire une sauvegarde de la base Supabase.
2. Ouvrir Supabase Dashboard → SQL Editor.
3. Exécuter le fichier `supabase/migrations/20261213_klsbet_aviator_cash_wallet.sql` en entier.
4. Publier les fichiers `app.js` et `index.html` à la place des versions actuelles.
5. Tester avec un compte de test : dépôt → approbation admin → vérifier le solde → miser → cashout → vérifier l'historique du portefeuille.

**Important :** le SQL doit être appliqué avant la mise en production du nouveau `app.js`. Cette livraison concerne Aviator uniquement ; les autres jeux ne sont pas connectés au portefeuille réel. Ne pas activer les mises en argent réel sur les autres jeux tant qu'ils n'ont pas leur propre règlement serveur sécurisé. Le résultat serveur ici n'est pas un audit/certification indépendante ni une licence de jeu.
