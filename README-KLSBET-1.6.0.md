# KLSBET 1.6.1 — Dépôts et retraits

## Fichiers de ce correctif

- `index.html`
- `app.js`
- `styles.css`
- `supabase/migrations/20261212_klsbet_cashier_requests.sql`

## Installation

1. Faites une sauvegarde de votre projet et de votre base Supabase.
2. Remplacez `index.html`, `app.js` et `styles.css` par ceux du correctif.
3. Dans Supabase Dashboard → SQL Editor, exécutez le fichier `20261212_klsbet_cashier_requests.sql` **après** les migrations KLSBET qui créent `profiles` et `klsbet_admin_audit_logs`.
4. Vérifiez que le compte `klsbet.mg@gmail.com` a bien `role = 'admin'` dans `public.profiles`.
5. Déployez le site et videz le cache du navigateur.

## Fonctionnement

- Dépôt MVola : 1 000 à 100 000 Ar. Sélection du préfixe 034, 036 ou 038 puis saisie des 7 chiffres restants. Le code USSD est construit avec le montant choisi.
- Dépôt Orange Money : 1 000 à 100 000 Ar. Sélection du préfixe 032 ou 037 puis saisie des 7 chiffres restants. Le numéro bénéficiaire 0379594257 est affiché avec un bouton copier, puis le code `#144#1#`.
- Les dépôts restent `pending`. L'administrateur doit vérifier le paiement réel dans le compte opérateur avant de les approuver. L'approbation crédite le portefeuille `cash_wallets`.
- Retrait MVola / Orange Money : 5 000 à 500 000 Ar. Le nom, le numéro du portefeuille et le montant sont obligatoires.
- La demande de retrait réserve le montant immédiatement. Deux demandes maximum sur toute période glissante de 24 heures.
- Le SMS est préparé dans l'application SMS du téléphone avec la référence, la date et l'heure automatiques. L'utilisateur doit encore appuyer sur Envoyer.
- L'administrateur ne doit approuver un retrait qu'après avoir effectué le transfert externe. Un refus restitue le montant réservé.
- Les retraits en attente expirent après 8 minutes et sont automatiquement remboursés si `pg_cron` est actif.
- Les mouvements sont inscrits dans `cash_transactions`; les écritures de solde passent par des fonctions SQL sécurisées. Les utilisateurs ne peuvent pas modifier directement leurs soldes.

## Vérification pg_cron

La migration tente d'activer `pg_cron` et de planifier le contrôle chaque minute. Vérifiez avec :

```sql
select jobname, schedule, command
from cron.job
where jobname = 'klsbet-expire-withdrawals-every-minute';
```

Si aucun résultat n'apparaît, activez l'extension `pg_cron` dans Supabase Database → Extensions, puis planifiez :

```sql
select cron.schedule(
  'klsbet-expire-withdrawals-every-minute',
  '* * * * *',
  'select public.klsbet_expire_pending_withdrawals();'
);
```

## Limites importantes avant toute utilisation réelle

- Les codes USSD et numéros opérateurs sont repris des informations fournies par le propriétaire du projet. Ils n'ont pas été vérifiés auprès de Yas/MVola ou Orange Money. Testez-les et confirmez les numéros de réception avant toute diffusion.
- L'application ne reçoit aucun callback bancaire/opérateur : le contrôle des paiements est manuel par l'administrateur.
- Le lien `sms:` ouvre un brouillon SMS. Le navigateur ne peut pas garantir que le SMS a été envoyé.
- L'approbation d'un dépôt ne doit être faite qu'après constat du paiement reçu. L'approbation d'un retrait ne doit être faite qu'après transfert effectif au joueur.
- Le portefeuille `cash_wallets` est séparé des crédits `demo_wallets`. Les jeux de cette version restent en démonstration et ne misent pas le solde réel.
- Le délai d'expiration automatique est fixé à 8 minutes. Si `pg_cron` n'est pas actif, les remboursements automatiques ne seront pas exécutés.
- Ce correctif ne fournit pas de licence de jeu, d'intégration opérateur officielle, ni de conformité réglementaire. Vérifiez les autorisations applicables avant d'accepter des fonds réels.


## KLSBET 1.6.1 — nouveau parcours de dépôt

Après la création de la référence, le joueur effectue le paiement via USSD / transfert, revient dans l’application et clique sur « Valider le dépôt et préparer le SMS ». Le SMS prérempli contient référence, opérateur, numéro ayant effectué le dépôt, montant, date et heure. Il est adressé au service client de l’opérateur concerné (Yas pour MVola, Orange pour Orange Money). Le joueur doit confirmer l’envoi dans son application SMS. Le statut reste « En cours de traitement » jusqu’à la vérification manuelle par l’administrateur. Le numéro de dépôt est enregistré avec la demande et visible dans la file admin.

La migration additionnelle vérifie côté base de données que le numéro fait 10 chiffres et que son préfixe correspond à l’opérateur choisi.
