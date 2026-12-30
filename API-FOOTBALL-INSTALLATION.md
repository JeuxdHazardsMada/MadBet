# MadBet — API-Football

## Architecture
- Frontend: `window.MadBet_API_URL` in `index.html` points to the Express backend.
- Backend: `src/server.js` mounts `src/routes/sport.js` under `/api/sport`.
- Secret: configure `API_FOOTBALL_KEY` in the **backend host environment** (Render service), not in the browser, GitHub source, or frontend Cloudflare Worker.

## Backend environment
Add `API_FOOTBALL_KEY` to the environment variables of the Render service that runs `node src/server.js`. The key previously added to Cloudflare Workers Secrets is not automatically available to this separate Render/Express backend. Keep it private.

## Read-only test URLs
After GitHub deploys and Render finishes the deployment:
- `https://madbet-1.onrender.com/api/health`
- `https://madbet-1.onrender.com/api/sport/status`
- `https://madbet-1.onrender.com/api/sport/fixtures?date=2026-12-30&timezone=Indian%2FAntananarivo`
- `https://madbet-1.onrender.com/api/sport/live`

The status endpoint returns a sanitized subscription/quota summary and never returns the key or account identity. Fixtures and live endpoints are read-only. Responses are cached briefly and `/api/sport` is rate-limited. Do not use these endpoints to accept stakes, debit wallets, or settle bets: API-Football is a sports-data API, not a sportsbook wallet/settlement provider.

## Expected results
- `/api/sport/status`: JSON with `ok: true` and `provider: "API-Football"` when the key is accepted.
- `ok: false`: inspect the JSON `error`; do not paste the API key into chat or GitHub issues.
- `404`: deployment did not include this backend patch or the URL points to another service.
- `503` with missing-key message: add `API_FOOTBALL_KEY` to the Render backend environment and redeploy/restart the service.

## Deployment
Commit the changed files to the GitHub branch connected to Render. Confirm the Render service is configured to deploy that branch and uses `npm start`. Add the secret in Render Dashboard → your Web Service → Environment, then trigger a deploy/restart. Cloudflare frontend deployment is separate; no API key is needed in Cloudflare for this server-side integration.
