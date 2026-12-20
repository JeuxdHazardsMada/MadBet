# MadBet — Dingana 12: API route mounting

## File included
- `src/server.js` — version based on the current `main` branch, with six native game routers imported and mounted.

## Routes added
- `/api/v1/roulette` — Roulette
- `/api/v1/blackjack` — Blackjack
- `/api/v1/baccarat` — Baccarat
- `/api/v1/instant` — Plinko and Dice
- `/api/v1/slots` — 777, Fruit, Gems
- `/api/v1/lucky-wheel` — Lucky Wheel

All these routers apply `requireAuth`. Requests therefore need the user's valid Supabase access token as `Authorization: Bearer <token>`.

## Apply safely
1. Make a backup of the current `src/server.js` in GitHub.
2. Replace only `src/server.js` with the supplied file.
3. Do not replace `.env`, database migrations, wallet tables, or any other files in this step.
4. Deploy to a staging environment first and check server startup and authenticated route responses.

## Important limitations
- This patch only mounts existing route modules. It does not create or apply SQL migrations, and it does not prove that the required RPCs/tables exist in the target Supabase project.
- It does not connect the browser game interfaces to these endpoints.
- Live Roulette and Live Baccarat are not included: real dealer/video infrastructure is still required.
- Do not enable real-money wagering until the migrations, RPC permissions, wallet debit/credit atomicity, idempotency, and per-user history are verified against staging.
