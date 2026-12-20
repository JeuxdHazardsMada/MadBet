# MadBet Step 7 — Plinko & Dice

## Included
- Native API route for Plinko and Dice, protected by the existing `requireAuth` middleware.
- Server-side Supabase RPCs and additive migration; both games debit and credit the existing `public.cash_wallets` wallet atomically and record entries in `public.cash_transactions`.
- User-scoped histories and unit tests for validation and payout calculations.

## Install
1. Back up the Supabase project and apply `supabase/migrations/20261220_madbet_instant_games.sql` in a staging project first. It creates only two new history tables and two new RPC functions; it does not replace existing wallet tables or RPCs.
2. Ensure the backend has `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (or the existing supported `SUPABASE_SECRET_KEY`). Never expose the service-role key in browser code.
3. Copy `src/native/instant.js` and `src/routes/instant.js` into the existing backend.
4. Apply `SERVER-MOUNT-PATCH.txt` to the existing `src/server.js`; preserve all current routes and middleware.
5. Run `node --test tests/instant.test.js` from this delivery folder. In the application, test with a staging wallet and verify balance, transaction rows, idempotent replay, and per-user history before enabling real-money play.

## Rules
- Stakes: 400–500,000 MGA.
- Plinko: 8 rows, 9 landing slots; risk tables `low`, `medium`, `high` are returned by `/rules`.
- Dice: roll 0–99; `over` wins when roll > target and `under` wins when roll < target. Payout is `floor(stake * 98 / (98 - target))` including returned stake. This has a nominal 2% edge under the stated discrete outcome model.
- All results are generated server-side. References must be unique per game and request; replays return the original result without another wallet debit.

## Important validation
The migration assumes the existing `cash_wallets(user_id,balance,updated_at)` and `cash_transactions` columns/constraints documented by the project foundation migration. Verify these assumptions against the deployed schema before applying. Supabase migration, real wallet integration, route mounting, and production security have not been executed by this package build. Do not enable real-money wagering until staging checks pass.
