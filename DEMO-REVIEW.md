# GJ Rentals Demo Sandbox

Local / Cursor-hosted **GJ Rentals** demo on the FleetCo Management stack, with property-flavored seed data.

## Demo logins

Passwords come from environment variables (or generated sandbox secrets under `server/data/`, which is gitignored):

| Role | Email | Env var | Path |
|------|-------|---------|------|
| Property manager | `pm@demo.gjrentials.com` | `DEMO_DRIVER_PASSWORD` | `/login` |
| Maintenance tech | `tech@demo.gjrentials.com` | `DEMO_DRIVER_PASSWORD` | `/login` |
| Tenant | `tenant@demo.gjrentials.com` | `DEMO_DRIVER_PASSWORD` | `/driver/login` |
| Executive admin | `admin@fleetco.com` | `DEMO_ADMIN_PASSWORD` | `/login` |
| Owner | `jarell.slack@fleetcomanagement.org` | `OWNER_BOOTSTRAP_PASSWORD` | `/login` |

Set `JWT_SECRET` for hosted deployments.

## Run locally

```bash
npm install
npm run dev
```

## Production-style demo (`npm start` / `npm run start:demo`)

```bash
npm run start:demo
```

`npm start` on this branch sets `SEED_DEMO_DATA=true`, `PRODUCT_BRAND=gj-rentals`, and `ALLOW_GENERATED_DEMO_PASSWORDS=true` so the sandbox can boot without embedding passwords in source.
