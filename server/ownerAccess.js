/**
 * Master owner lock — JaRell Slack always retains full system access.
 */
export const MASTER_OWNER_EMAIL = 'jarell.slack@fleetcomanagement.org';
export const LEGACY_OWNER_EMAILS = new Set([
  'jarrell@fleetcomanagement.org',
  'jarell@fleetcomanagement.org',
]);

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function isMasterOwnerEmail(email) {
  const n = normalizeEmail(email);
  return n === MASTER_OWNER_EMAIL || LEGACY_OWNER_EMAILS.has(n);
}

export function isMasterOwnerUser(user) {
  if (!user) return false;
  return isMasterOwnerEmail(user.email) || user.role === 'owner';
}

/** Sidebar: null = unrestricted (owner sees every nav group). */
export function ownerSidebarModules() {
  return null;
}

export function assertNotDemotingMasterOwner(target, patch = {}) {
  if (!target || !isMasterOwnerEmail(target.email)) return;
  if (Object.prototype.hasOwnProperty.call(patch, 'role') && patch.role !== 'owner') {
    const err = new Error('The master owner account cannot be demoted');
    err.status = 403;
    throw err;
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'email')) {
    const next = normalizeEmail(patch.email);
    if (next && next !== MASTER_OWNER_EMAIL) {
      const err = new Error('The master owner email cannot be changed');
      err.status = 403;
      throw err;
    }
  }
  if (Object.prototype.hasOwnProperty.call(patch, 'customer_id') && patch.customer_id) {
    const err = new Error('The master owner cannot be assigned to a customer organization');
    err.status = 403;
    throw err;
  }
}

export function assertNotDeletingMasterOwner(target) {
  if (!target) return;
  if (isMasterOwnerEmail(target.email) || target.role === 'owner') {
    const err = new Error('The master owner account cannot be deleted');
    err.status = 403;
    throw err;
  }
}
