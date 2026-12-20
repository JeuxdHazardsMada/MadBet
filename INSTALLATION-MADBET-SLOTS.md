# MadBet Native Slots — Step 8

Adds the 777, Fruit and Gems slot engines through one authenticated server route. Each game uses three server-generated reels and one centre payline. Only three identical symbols pay. The payout table is a gross multiplier (stake included): Cherry 2x, Lemon 3x, Orange 5x, Grape 8x, Gem 20x; three Sevens pay 100x in 777, 60x in Fruit and 80x in Gems.

## Files
- `src/native/slots.js`
- `src/routes/slots.js`
- `supabase/migrations/20261220_madbet_native_slots.sql`

## Install
1. Back up the Supabase project and apply the SQL migration in a staging project first.
2. Ensure the backend has `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (never expose the service-role key in the browser).
3. Add the import and route mount from `SERVER-MOUNT-PATCH.txt` to the existing `src/server.js`; do not replace existing server code.
4. Restart the API and check `GET /api/v1/slots/rules` with an authenticated session.
5. Test one spin for each game with test funds, confirm the `cash_wallets` balance and `cash_transactions`, and test replaying the same reference.

## API
- `GET /api/v1/slots/rules`
- `POST /api/v1/slots/spin` body: `{ "stake": 400, "game": "777", "reference": "slot-ref-0001" }`
- `GET /api/v1/slots/777/history?limit=30` (also `fruit`, `gems`)

## Safety / status
The SQL is additive and reuses the existing `cash_wallets` and `cash_transactions` tables. It creates a new per-user history table and a service-role-only atomic spin RPC. Do not enable real-money play until the migration, API mount, wallet accounting, idempotency and payout behavior have been validated in staging. This patch does not create a frontend screen or claim live production integration.
