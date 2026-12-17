# MadBet v2.4.26 — synchronisation AviaD / JetAv

## Fichiers à remplacer
- `app.js`
- `index.html`
- `package.json` (version uniquement)

## Correctifs
- AviaD lit le `crashAt` serveur présent dans `current.crashAt` et plafonne l'animation à ce résultat.
- AviaD estime le décalage d'horloge à partir du milieu de la requête API et bloque localement le cashout dès que l'heure serveur estimée atteint le crash.
- JetAv repart du `elapsedMs` serveur pour chaque interpolation au lieu de réutiliser un coefficient déjà arrondi, ce qui évite l'accumulation d'écarts entre les polls.
- JetAv conserve le plafond `crashAt` fourni par Supabase.
- Version et cache-busting frontend mis à jour en `2.4.26`.

## Installation
Remplacer ces trois fichiers à la racine du frontend déployé sur Cloudflare Pages/Workers, puis redéployer.

Aucun changement dans les RPC Supabase, les seeds, les taux, les mises, le cashout serveur, le portefeuille, l'authentification, le dépôt ou le retrait.

Le backend `src/server.js` et les routes `src/routes/aviator.js` / `src/routes/jetx.js` ont été vérifiés : ils transmettent directement les réponses RPC sans transformer les champs de résultat. Ils ne nécessitent pas de modification pour ce correctif.
