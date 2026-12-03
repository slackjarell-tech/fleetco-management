import { randomBytes } from 'crypto';

/** Cryptographically strong temporary password (never use Math.random). */
export function generateSecureTempPassword(bytes = 18) {
  return randomBytes(bytes).toString('base64url');
}
