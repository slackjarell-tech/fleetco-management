# FleetCo Demo Review Sandbox

Local / Cursor-hosted demo of the FleetCo portal with seeded sample fleet data.

## Demo logins

Passwords come from environment variables (or generated sandbox secrets under `server/data/`, which is gitignored):

| Role | Email | Env var |
|------|-------|---------|
| Executive admin | `admin@fleetco.com` | `DEMO_ADMIN_PASSWORD` |
| Fleet manager | `manager@fleetco.com` | `DEMO_DRIVER_PASSWORD` |
| Customer portal | `slackjarell@gmail.com` | `REVIEW_DEMO_PASSWORD` |
| Drivers | `driver1@fleetco.com` … `driver5@fleetco.com` | `DEMO_DRIVER_PASSWORD` |
| Owner | `jarell.slack@fleetcomanagement.org` | `OWNER_BOOTSTRAP_PASSWORD` |

Set `JWT_SECRET` for hosted deployments.

## Run locally

```bash
npm install
npm run dev
```

## Production-style demo (`npm start`)

```bash
npm run build
npm start
```

`npm start` sets `SEED_DEMO_DATA=true` and `ALLOW_GENERATED_DEMO_PASSWORDS=true` so the sandbox can boot without embedding passwords in source. Render production keeps `SEED_DEMO_DATA=false` via `render.yaml` and starts with `node server/index.js` directly.
