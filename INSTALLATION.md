# MadBet — Dingana 12 / Fizarana 2

## Tanjon'ity patch ity

Mampiditra ao amin'ny Express server ny route modules efa misy ao amin'ny repository. Patch ihany izy ity: **tsy manolo manontolo `src/server.js`** ary tsy mikitika Auth, Supabase client, migrations, wallet schema, na frontend.

## Zava-dehibe alohan'ny hampiharana

1. Ataovy backup ny `src/server.js`.
2. Hamarino fa eo amin'ny branch `main` ny repository ary tsy misy fanovana tsy voatahiry.
3. Ampiharo amin'ny `src/server.js` ihany ny fiovana asehon'ny `src/server.js.additions.txt`.
4. Aza soloina amin'ny `src/routes/wheel.js` ny Lucky Wheel. Ity patch ity dia mampiasa `src/routes/lucky-wheel.js` satria mifanaraka amin'ny migration `madbet_lucky_wheel_spin`. Aza mount-na miaraka izy roa satria samy miantso RPC mitovy nefa mampiasa validators samihafa.
5. Aza alefa any amin'ny production ny filokana tena vola raha tsy voamarina fa efa napetraka soa aman-tsara ny migrations mifanaraka amin'ny route tsirairay, ary vita ny fitsapana amin'ny staging.

## Routes ampidirina

- `GET /api/v1/native/catalog`
- `GET /api/v1/native/games/:gameId`
- `GET /api/v1/native/health`
- `GET /api/v1/native/me` (authentication)
- `/api/v1/roulette/*`
- `/api/v1/blackjack/*`
- `/api/v1/baccarat/*`
- `/api/v1/instant/*` (Plinko sy Dice)
- `/api/v1/slots/*` (777, Fruit, Gems)
- `/api/v1/lucky-wheel/*`

Ny game routes dia mampiasa `requireAuth` ao anatin'ny route module. Ny `native` catalogue dia public read-only afa-tsy `/me`.

## Fitsapana aorian'ny fanovana

Ao amin'ny repository:

```bash
npm install
node --check src/server.js
node --check src/routes/roulette.js
node --check src/routes/blackjack.js
node --check src/routes/baccarat.js
node --check src/routes/instant.js
node --check src/routes/slots.js
node --check src/routes/lucky-wheel.js
npm start
```

Avy eo zahao ny health sy catalogue. Ny endpoint `/api/v1/native/health` dia mampiseho `wageringEnabled: false` amin'ny catalogue amin'izao fotoana izao ho an'ny ankamaroan'ny lalao. Tsy manova an'io status io ity patch ity.

## Fetra voamarina

- Ny registry amin'izao fotoana izao dia manisy implementation ho an'ny Roulette sy Blackjack ihany; ny lalao hafa dia mbola `planned` ao amin'ny registry na dia efa misy route files aza.
- Ny Live Roulette sy Live Baccarat dia tsy tena live-dealer; mila video/dealer infrastructure tena izy.
- Tsy voamarina amin'ny Supabase staging/production ny migrations na ny RPCs. Aza manao filokana tena vola mandra-pahavitan'izany.
