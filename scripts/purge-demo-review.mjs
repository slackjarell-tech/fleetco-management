/**
 * Purge seeded demo ops/orgs on local or production while keeping real customers + logins.
 * Usage:
 *   node scripts/purge-demo-review.mjs [--production]
 * Env:
 *   FLEETCO_OWNER_EMAIL, FLEETCO_OWNER_PASSWORD
 */
const PRODUCTION = process.argv.includes('--production');
const BASE = PRODUCTION ? 'https://fleetcomanagement.org' : 'http://localhost:3001';

const LOGIN_EMAIL =
  process.env.FLEETCO_OWNER_EMAIL ||
  process.env.SEED_LOGIN_EMAIL ||
  'admin@fleetco.com';
const LOGIN_PASSWORD =
  process.env.FLEETCO_OWNER_PASSWORD ||
  process.env.SEED_LOGIN_PASSWORD ||
  (PRODUCTION ? 'admin123' : 'admin123');

async function main() {
  const login = await fetch(`${BASE}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: LOGIN_EMAIL, password: LOGIN_PASSWORD }),
  });
  const loginData = await login.json();
  if (!login.ok) {
    console.error('Login failed:', loginData.error || login.status);
    process.exit(1);
  }

  const purge = await fetch(`${BASE}/api/functions/purgeDemoOperationalData`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginData.access_token}`,
    },
    body: JSON.stringify({}),
  });
  const data = await purge.json();
  console.log(JSON.stringify(data, null, 2));
  if (!purge.ok) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
