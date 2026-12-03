import { randomBytes } from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let cached;

function dataDir() {
  return process.env.DATA_PATH || path.join(__dirname, 'data');
}

function secretFilePath() {
  return path.join(dataDir(), 'jwt-secret.txt');
}

/**
 * Resolve JWT signing secret from JWT_SECRET, or a generated file under DATA_PATH.
 * Never embeds a fixed secret string in source.
 */
export function getJwtSecret() {
  const fromEnv = process.env.JWT_SECRET?.trim();
  if (fromEnv) return fromEnv;

  if (cached) return cached;

  try {
    const file = secretFilePath();
    if (fs.existsSync(file)) {
      const existing = fs.readFileSync(file, 'utf8').trim();
      if (existing.length >= 32) {
        cached = existing;
        return cached;
      }
    }
    if (!fs.existsSync(dataDir())) fs.mkdirSync(dataDir(), { recursive: true });
    cached = randomBytes(32).toString('hex');
    fs.writeFileSync(file, cached, { encoding: 'utf8', mode: 0o600 });
    console.warn('[security] JWT_SECRET unset — generated a local secret under DATA_PATH');
    return cached;
  } catch (err) {
    cached = randomBytes(32).toString('hex');
    console.warn('[security] JWT_SECRET unset — using ephemeral secret:', err.message);
    return cached;
  }
}
