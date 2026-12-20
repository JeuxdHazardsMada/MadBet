# MadBet — API unifiée des 11 jeux

## Fichier central
`src/routes/games.js` est le point d'entrée unique des API des 11 jeux.
Il regroupe les 9 jeux RNG en réutilisant les routeurs déjà présents dans le dépôt :
Roulette, Blackjack, Baccarat, Plinko, Dice, 777, Fruit, Gems et Lucky Wheel.

## Installation
1. Ajouter `src/routes/games.js` au même chemin dans le dépôt.
2. Dans `src/server.js`, ajouter `import gamesRoutes from './routes/games.js';`.
3. Retirer les six imports individuels des routeurs Roulette, Blackjack, Baccarat, Instant, Slots et Lucky Wheel.
4. Remplacer les six montages individuels par `app.use('/api/v1', gamesRoutes);`.
5. Déployer le backend puis vérifier `/api/health` et les endpoints `/api/v1/...`.

## Limites importantes
- Ce fichier est un routeur central, pas une copie autonome de toute la logique : les fichiers routeurs existants et leurs modules `src/native/*` doivent rester présents.
- Les migrations SQL et RPC Supabase ne sont pas créées ni appliquées par ce patch. Elles doivent être vérifiées et appliquées séparément sur un environnement de test avant les mises réelles.
- Le catalogue `app.js` doit encore être relié aux interfaces et endpoints de chaque jeu. Le montage API seul ne retire pas les messages de maintenance du catalogue.
- Live Roulette et Live Baccarat sont volontairement indisponibles (HTTP 501) tant qu'un vrai fournisseur Live Dealer et son flux vidéo ne sont pas intégrés.
- Aucun test de bout en bout contre le Supabase de production n'a été effectué.

Ne pas activer les mises réelles avant validation des migrations, RPC, authentification, solde, historique et parcours UI sur staging.
