/**
 * Tenant-scoped upload ownership so /uploads cannot be cross-read by any login.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { isInternalRole } from './entityScope.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const META_PATH = path.join(__dirname, 'data', 'upload-ownership.json');

let cache = null;

function loadMeta() {
  if (cache) return cache;
  try {
    if (fs.existsSync(META_PATH)) {
      cache = JSON.parse(fs.readFileSync(META_PATH, 'utf8')) || {};
    } else {
      cache = {};
    }
  } catch {
    cache = {};
  }
  return cache;
}

function saveMeta() {
  try {
    const dir = path.dirname(META_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(META_PATH, JSON.stringify(cache || {}, null, 2));
  } catch (err) {
    console.warn('[uploadAccess] failed to persist ownership:', err.message);
  }
}

export function normalizeUploadRel(fileUrlOrRel) {
  const raw = String(fileUrlOrRel || '').trim();
  return raw.replace(/^\/?uploads\/?/, '').replace(/^\/+/, '');
}

/**
 * Record who uploaded a file (called from upload endpoints).
 */
export function recordUploadOwnership(fileUrlOrRel, user) {
  const rel = normalizeUploadRel(fileUrlOrRel);
  if (!rel || !user) return;
  const meta = loadMeta();
  meta[rel] = {
    user_id: user.id || null,
    customer_id: user.customer_id || null,
    role: user.role || null,
    created_at: new Date().toISOString(),
  };
  cache = meta;
  saveMeta();
}

/**
 * Authorize reading an upload object.
 * - Internal staff: yes
 * - Object-scoped JWT (purpose=upload_read + matching path): yes
 * - Owner of the upload or same customer_id: yes
 * - Unknown/legacy objects: internal only (deny portal tenants)
 */
export function canReadUpload({ user, rel, tokenPayload }) {
  const key = normalizeUploadRel(rel);
  if (!key || key.includes('..')) return false;

  if (tokenPayload?.purpose === 'upload_read') {
    const allowed = normalizeUploadRel(tokenPayload.path || tokenPayload.rel || '');
    if (allowed && (allowed === key || key.startsWith(`${allowed}/`))) {
      return true;
    }
    return false;
  }

  if (!user) return false;
  if (isInternalRole(user.role) || user.role === 'owner') return true;

  const meta = loadMeta()[key];
  if (!meta) {
    // Live session folders: /live-chunks/<sessionId>/… — session APIs enforce access;
    // deny blind browsing of other tenants' chunks via /uploads.
    if (key.startsWith('live-chunks/') || key.startsWith('live-recordings/')) {
      return false;
    }
    return false;
  }

  if (meta.user_id && meta.user_id === user.id) return true;
  if (user.customer_id && meta.customer_id && meta.customer_id === user.customer_id) return true;
  return false;
}
