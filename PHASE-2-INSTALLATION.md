# MadBet MG — Phase 2 : sécurisation financière

## Fichier

`supabase/migrations/20261217_madbet_v35_financial_hardening.sql`

## Ce que fait la migration

- Ajoute un journal comptable dédié aux mises des quatre jeux Crash (`madbet_v35_crash_wallet_ledger`).
- Enregistre chaque débit de mise et chaque crédit de cashout avec une contrainte unique `(bet_id, entry_type)`.
- Conserve le portefeuille `cash_wallets` et les soldes existants ; aucune remise à zéro ni modification des soldes n'est effectuée.
- Renforce `madbet_v30_place_bet` : validation de compte, verrouillage, contrôle du solde et débit + ticket + journal dans la même transaction.
- Renforce `madbet_v33_cashout` : verrouillage du ticket, calcul serveur, crédit + journal atomiques et réponse de reçu lors d'un nouvel appel après cashout.
- Retire l'accès authentifié à l'ancienne RPC `madbet_v30_cashout`, qui utilise une ancienne formule. Le frontend du projet utilise `madbet_v33_cashout`.
- N'altère pas Auth, profil, dépôts, retraits, Mvola, Orange Money, JetAv ou AviaD.

## Déploiement

1. Sauvegarder la base Supabase.
2. Ouvrir Supabase → SQL Editor.
3. Exécuter intégralement le fichier SQL de migration.
4. Vérifier que la requête se termine par `COMMIT` sans erreur.
5. Ne pas supprimer les anciennes tables ou fonctions.

## Vérifications SQL après migration

```sql
select to_regclass('public.madbet_v35_crash_wallet_ledger') as ledger_table;

select routine_name, privilege_type, grantee
from information_schema.routine_privileges
where routine_schema='public'
  and routine_name in ('madbet_v30_place_bet','madbet_v30_cashout','madbet_v33_cashout')
order by routine_name, grantee;

select entry_type, count(*) as entries, coalesce(sum(amount),0) as total_mga
from public.madbet_v35_crash_wallet_ledger
group by entry_type order by entry_type;
```

## Limites des tests

Le ZIP source seul ne contient pas les identifiants d'un projet Supabase connecté. La migration a été relue statiquement, mais son exécution PostgreSQL, les tests multi-sessions, les tests de concurrence et les paiements réels ne sont pas déclarés réussis. Effectuer d'abord des essais avec des comptes et soldes de test, jamais sur des soldes clients réels.
