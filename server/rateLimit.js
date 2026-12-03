/**
 * Tiny in-memory rate limiter for auth-sensitive routes.
 * Not distributed — enough to block OTP brute-force on a single instance.
 */

const buckets = new Map();

function key(parts) {
  return parts.filter(Boolean).join('|');
}

function prune(now) {
  if (buckets.size < 5000) return;
  for (const [k, entry] of buckets) {
    if (entry.resetAt <= now) buckets.delete(k);
  }
}

/**
 * @returns {{ ok: true } | { ok: false, retryAfterSec: number }}
 */
export function consumeRateLimit(name, id, { limit = 5, windowMs = 15 * 60 * 1000 } = {}) {
  const now = Date.now();
  prune(now);
  const k = key([name, id]);
  let entry = buckets.get(k);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    buckets.set(k, entry);
  }
  entry.count += 1;
  if (entry.count > limit) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }
  return { ok: true };
}

export function resetRateLimit(name, id) {
  buckets.delete(key([name, id]));
}
