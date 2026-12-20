# MadBet — Dingana 12 / Fizarana 2 (Roulette)

## Rakitra
- `roulette-ui.js` — interface Roulette mifandray amin'ny API `/api/v1/roulette`.

## Fametrahana ao amin'ny GitHub
1. Ampidiro ao amin'ny root repository (mitovy toerana amin'ny `app.js`) ny `roulette-ui.js`.
2. Ao amin'ny `index.html`, tadiavo ny faran'ny script:
   `<script src="app.js?v=2.6.4"></script>`
3. Ampidiro avy hatrany aorian'io:
   `<script src="roulette-ui.js?v=12.2"></script>`
4. Commit ireo fanovana roa ireo.

Ny script dia misakana ny old catalogue notice ho an'ny Roulette ihany, manokatra interface vaovao, miantso `/api/v1/roulette/rules`? (not required for play), `/spin` ary `/history`.

## Fepetra
- Mila efa tafapetraka ny API mount ao amin'ny `src/server.js`.
- Mila efa nampiharina tao amin'ny Supabase ny migration Roulette sy RPC `madbet_roulette_spin`.
- Mila `SUPABASE_SERVICE_ROLE_KEY` ao amin'ny backend ihany; aza apetraka ao amin'ny frontend.
- Tsy voasedra amin'ny Supabase production ity patch ity. Aza manao mise tena izy raha tsy vita ny fitsapana amin'ny staging sy fanamarinana ny RPC.
