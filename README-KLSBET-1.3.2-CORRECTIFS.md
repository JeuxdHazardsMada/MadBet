# KLSBET 1.3.2 — correctifs ciblés

## Fichiers modifiés / ajoutés
- `index.html` : adresse e-mail du service client mise à jour, libellés de la plateforme jeux en ligne & casino, console Admin.
- `app.js` : protection contre la copie ordinaire du texte, contrôle des comptes suspendus, fonctions de gestion Admin.
- `styles.css` : présentation premium de la console Admin et sélection de texte désactivée (les champs restent utilisables).
- `legal/conditions.html` et `legal/confidentialite.html` : ajout de l’adresse e-mail de contact.
- `package.json` : version 1.3.2.
- `supabase/migrations/20261212_klsbet_admin_console.sql` : tables/profils de base si absents, portefeuille initial à zéro, gestion Admin sécurisée et journal d’activité.

## Déploiement
1. Sauvegardez votre projet actuel.
2. Remplacez uniquement les fichiers fournis dans leurs dossiers correspondants.
3. Dans Supabase > SQL Editor, exécutez `supabase/migrations/20261212_klsbet_admin_console.sql` avec le compte propriétaire du projet.
4. Assurez-vous que le compte `klsbet.mg@gmail.com` existe déjà dans Authentication > Users et que l’adresse est confirmée.
5. Si ce compte n'existait pas lors de l'exécution de la migration, relancez uniquement :

```sql
UPDATE public.profiles p
SET role = 'admin', is_suspended = false, updated_at = now()
FROM auth.users u
WHERE u.id = p.user_id
  AND lower(u.email) = lower('klsbet.mg@gmail.com');
```

6. Déployez le frontend sur Cloudflare Pages/Workers selon votre configuration.
7. Connectez-vous avec `klsbet.mg@gmail.com`, ouvrez Menu > Administration et testez la recherche et les actions sur un compte de test.

## Fonctions Admin ajoutées
- Indicateurs : comptes inscrits, actifs sur 30 jours, administrateurs, comptes suspendus et total des crédits démo.
- Recherche de comptes par nom ou e-mail (jusqu'à 100 résultats).
- Promotion / retrait du rôle administrateur.
- Suspension / réactivation d'un compte. Un compte suspendu est renvoyé vers l'écran d'authentification lors du prochain contrôle de session.
- Journal des actions d'administration.
- Un administrateur ne peut pas modifier ou suspendre son propre compte depuis cette console.

## Important
- L'adresse de contact devient `klsbet.mg@gmail.com`.
- La protection empêche la copie ordinaire du texte depuis l'interface, mais ne peut pas empêcher les captures d'écran ou toutes les méthodes techniques d'extraction.
- KLSBET conserve ici son fonctionnement de démonstration : les soldes sont des crédits démo et aucun dépôt, retrait ou pari en argent réel n'est activé. Une exploitation avec argent réel nécessite les autorisations applicables, des fournisseurs agréés, des contrôles d'âge et de jeu responsable, ainsi qu'un système de paiement et de jeu audité.
- Ne publiez jamais `.env`, `service_role` ou des secrets backend dans le frontend ou un dépôt public. Le ZIP correctif n'inclut pas `.env`.
