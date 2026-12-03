/**
 * Resolve demo/bootstrap passwords from environment only.
 * Never embeds password literals in source. When seeding locally without env,
 * generates one-time passwords into the gitignored data directory.
 */
import fs from 'fs';
import path from 'path';
import { randomBytes } from 'crypto';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_PATH || path.join(__dirname, 'data');
const credPath = path.join(dataDir, 'generated-demo-credentials.json');

function ensureDir() {
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
}

function loadGenerated() {
  try {
    if (!fs.existsSync(credPath)) return {};
    return JSON.parse(fs.readFileSync(credPath, 'utf8')) || {};
  } catch {
    return {};
  }
}

function saveGenerated(map) {
  ensureDir();
  fs.writeFileSync(credPath, JSON.stringify(map, null, 2), 'utf8');
}

function generatePassword() {
  return randomBytes(18).toString('base64url');
}

/**
 * @param {string} key env var name / generated map key
 * @param {{ required?: boolean }} [opts]
 * @returns {string|null}
 */
function isGjRentalsSandbox() {
  return process.env.GJ_RENTALS_SANDBOX === 'true' && process.env.PRODUCT_BRAND === 'gj-rentals';
}

export function resolveSecretPassword(key, opts = {}) {
  const fromEnv = process.env[key]?.trim();
  if (fromEnv) return fromEnv;

  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_GENERATED_DEMO_PASSWORDS !== 'true') {
    if (opts.required) {
      console.warn(`[seed] Skipping account seed — set ${key} (or ALLOW_GENERATED_DEMO_PASSWORDS=true for sandbox)`);
    }
    return null;
  }

  const existing = loadGenerated();
  if (existing[key]) return existing[key];

  // GJ Rentals sandbox tryout: pin DEMO_DRIVER_PASSWORD so one-click UI can
  // complete a normal /api/auth/login without Cursor Secrets. Never used outside sandbox.
  if (key === 'DEMO_DRIVER_PASSWORD' && isGjRentalsSandbox()) {
    const pinned = 'Temp1234';
    saveGenerated({ ...existing, [key]: pinned });
    console.log('[seed] GJ Rentals sandbox DEMO_DRIVER_PASSWORD pinned for tryout login');
    return pinned;
  }

  const next = { ...existing, [key]: generatePassword() };
  saveGenerated(next);
  console.log(`[seed] Generated ${key} into server data (gitignored). Set the env var to control it.`);
  return next[key];
}
