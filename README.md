# FleetCo Demo Review Sandbox

Runnable **FleetCo Management** portal with seeded sample data for side-by-side review.

Live production site: [fleetcomanagement.org](https://fleetcomanagement.org)

## Demo logins

Passwords are **not stored in source**. Set them via environment variables (or let the sandbox generate them into the gitignored data directory when `ALLOW_GENERATED_DEMO_PASSWORDS=true`):

| Role | Email | Password env |
|------|-------|----------------|
| Executive admin | `admin@fleetco.com` | `DEMO_ADMIN_PASSWORD` |
| Fleet manager | `manager@fleetco.com` | `DEMO_DRIVER_PASSWORD` (shared demo staff seed) |
| Customer portal | `slackjarell@gmail.com` | `REVIEW_DEMO_PASSWORD` |
| Drivers | `driver1@fleetco.com` … `driver5@fleetco.com` | `DEMO_DRIVER_PASSWORD` |
| Owner | `jarell.slack@fleetcomanagement.org` | `OWNER_BOOTSTRAP_PASSWORD` |

Also set `JWT_SECRET` in any hosted environment.

## Run locally

```bash
npm install
npm run dev
```

- Frontend (Vite) proxies `/api` to the Express server
- Demo customers, vehicles, loads, and work orders seed automatically in development

Production-style (built UI + API):

```bash
npm run build
npm start
```

`npm start` enables demo seeding for this sandbox. Render production keeps demo seeding off via `render.yaml`.

## Stack

- `src/` — React frontend (Vite + Tailwind + shadcn/ui)
- `server/` — Express API + JSON/Postgres datastore
