# FleetCo Demo Review Sandbox

Local / Cursor-hosted demo of the FleetCo portal with seeded sample fleet data.

## Demo logins

| Role | Email | Password |
|------|-------|----------|
| Executive admin | `admin@fleetco.com` | `admin123` |
| Fleet manager | `manager@fleetco.com` | `demo123` |
| Customer portal | `slackjarell@gmail.com` | `DemoReview2026!` |
| Drivers | `driver1@fleetco.com` … `driver5@fleetco.com` | `demo123` |

## Run locally

```bash
npm install
npm run dev
```

- Frontend: Vite (proxies `/api` to the Express server)
- API seeds demo customers, vehicles, loads, and work orders automatically in non-production

## Production-style demo (`npm start`)

Builds are optional for API-only; for full UI:

```bash
npm run build
npm start
```

`npm start` sets `SEED_DEMO_DATA=true` so the sandbox always has presentation data. Render production keeps `SEED_DEMO_DATA=false` via `render.yaml` and starts with `node server/index.js` directly.
