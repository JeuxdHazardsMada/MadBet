# MadBet — correctif abandon sécurisé des mises (frontend)

## Fichiers à remplacer
- `app.js`
- `app/app.js`

Les deux fichiers doivent rester identiques. Ce correctif ne modifie ni les tables de solde, ni les dépôts/retraits, ni les fonctions de cashout.

## Comportement
1. Lors d'une navigation interne hors d'un jeu, le frontend attend la réponse de `madbet_abandon_active_bets({ p_game })` avant de masquer la page du jeu.
2. Si le RPC échoue, la navigation est interrompue et un message d'erreur est affiché. L'utilisateur peut réessayer au lieu de quitter avec une mise dont l'abandon n'a pas été confirmé.
3. Lorsqu'on passe directement d'un jeu v30 (SkyMe/OriZ/ProteX/SpliX) à un autre, l'ancien jeu est abandonné avant de démarrer le nouveau.
4. Lors d'une fermeture/recharge réelle de l'onglet, un appel `fetch(..., keepalive: true)` tente l'abandon du seul jeu affiché.

## Prérequis Supabase
La fonction suivante doit déjà exister et être exécutable par `authenticated` :
`public.madbet_abandon_active_bets(p_game text)`

Les clés `KLSBET_SUPABASE_URL`/`MadBet_SUPABASE_URL` et `KLSBET_SUPABASE_KEY`/`MadBet_SUPABASE_KEY` doivent être celles déjà utilisées par l'application.

## Limite importante
Les navigations internes attendent la confirmation serveur. En revanche, aucun navigateur ne garantit l'exécution d'une requête pendant une fermeture forcée, une panne réseau ou l'arrêt brutal du système. Le `keepalive` est une protection au mieux, pas une garantie absolue. Pour une garantie totale, il faudrait aussi ajouter une expiration/settlement serveur des mises actives après déconnexion ou dépassement du délai du tour.

## Vérification
Les deux fichiers JavaScript ont été vérifiés avec `node --check` et comparés : ils sont identiques.
