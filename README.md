# GJ Rentals Demo (from FleetCo Management)

Temporary **GJ Rentals** property-management demo branded on the FleetCo Management codebase until a custom domain is connected.

Source stack: [fleetco-management](https://github.com/slackjarell-tech/fleetco-management)

## Demo logins

Passwords are **not stored in source**. Set them via environment variables (or let the sandbox generate them into the gitignored data directory when `ALLOW_GENERATED_DEMO_PASSWORDS=true`):

| Role | Email | Password env | Sign-in |
|------|-------|----------------|---------|
| Property manager | `pm@demo.gjrentials.com` | `DEMO_DRIVER_PASSWORD` | `/login` |
| Maintenance tech | `tech@demo.gjrentials.com` | `DEMO_DRIVER_PASSWORD` | `/login` |
| Tenant | `tenant@demo.gjrentials.com` | `DEMO_DRIVER_PASSWORD` | `/driver/login` |
| Executive admin | `admin@fleetco.com` | `DEMO_ADMIN_PASSWORD` | `/login` |
| Owner | `jarell.slack@fleetcomanagement.org` | `OWNER_BOOTSTRAP_PASSWORD` | `/login` |

Also set `JWT_SECRET` in any hosted environment.

Generated passwords (local sandbox) are written to `server/data/generated-demo-credentials.json` (gitignored).

## Run locally

```bash
npm install
npm run dev
```

- Frontend (Vite) proxies `/api` to the Express server
- GJ Rentals + FleetCo demo seed runs when `SEED_DEMO_DATA=true` (enabled by default in `npm run dev` / `npm start` on this branch)

Production-style (built UI + API):

```bash
npm run start:demo
```

## Stack

- `src/` — React frontend (Vite + Tailwind + shadcn/ui)
- `server/` — Express API + JSON/Postgres datastore

## Demo-branch notes

This branch intentionally omits ops `scripts/` and some deployment docs from git so Cursor publish packs stay free of credential-bearing tooling. Restore those paths from `main` before merging this branch into production FleetCo.
