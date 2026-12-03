import bcrypt from 'bcryptjs';
import {
  createUser,
  createEntity,
  filterEntities,
  findUserByEmail,
  getUserRowByEmail,
  updateEntity,
  updateUser,
  listEntities,
  listUsers,
  nowIso,
} from './db.js';
import { computeNextDueDate } from './billing.js';
import { seedDemoData, ensureReviewCustomerDemo } from './seedDemo.js';
import { repairCustomerPortalLogins } from './repairCustomerLogins.js';
import { getStoreStats } from './db.js';
import { defaultSidebarModulesForRole } from './customerRoles.js';
import { ensureAllCustomerDriverNumbers } from './driverAccess.js';
import { ensureAllCustomerNumbers } from './entityNumbers.js';
import { resolveSecretPassword } from './demoCredentials.js';
import { purgeDemoOperationalData } from './purgeDemoOperationalData.js';
import {
  MASTER_OWNER_EMAIL,
  LEGACY_OWNER_EMAILS,
  ownerSidebarModules,
} from './ownerAccess.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __seedDirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = process.env.DATA_PATH || path.join(__seedDirname, 'data');
const purgeMarkerPath = path.join(dataDir, '.demo-cleared-v4');

function migrateCustomerRoles() {
  let migrated = 0;
  for (const u of listUsers()) {
    if (!u.customer_id || u.role !== 'user') continue;
    const row = getUserRowByEmail(u.email);
    const patch = { role: 'customer_owner' };
    if (!row?.sidebar_modules?.length) {
      patch.sidebar_modules = defaultSidebarModulesForRole('customer_owner');
    }
    updateUser(u.id, patch);
    migrated += 1;
  }
  if (migrated) console.log(`[seed] Migrated ${migrated} legacy user role(s) to customer_owner (passwords unchanged)`);
}

const OWNER_EMAIL = MASTER_OWNER_EMAIL;
const LEGACY_OWNER_EMAIL = 'jarrell@fleetcomanagement.org';
const ADMIN_EMAIL = 'admin@fleetco.com';

function migrateOwnerEmail() {
  const ownerRow = getUserRowByEmail(OWNER_EMAIL);
  for (const legacyEmail of LEGACY_OWNER_EMAILS) {
    const legacyRow = getUserRowByEmail(legacyEmail);
    if (!legacyRow) continue;

    if (!ownerRow) {
      updateUser(legacyRow.id, {
        email: OWNER_EMAIL,
        role: 'owner',
        customer_id: null,
        sidebar_modules: ownerSidebarModules(),
      });
      console.log(`[seed] Migrated owner login: ${legacyEmail} → ${OWNER_EMAIL}`);
    } else if (ownerRow.id !== legacyRow.id && !ownerRow.password_hash && legacyRow.password_hash) {
      updateUser(ownerRow.id, {
        password_hash: legacyRow.password_hash,
        role: 'owner',
        customer_id: null,
        sidebar_modules: ownerSidebarModules(),
      });
      console.log('[seed] Copied owner password hash from legacy login');
    }

    const legacyMailbox = filterEntities('DomainEmail', { email: legacyEmail }, null, 1)[0];
    if (legacyMailbox) {
      updateEntity('DomainEmail', legacyMailbox.id, {
        email: OWNER_EMAIL,
        local_part: 'jarell.slack',
        created_by: OWNER_EMAIL,
        portal_role: 'owner',
      });
    }
  }
}

/** Ensure master owner always exists with full access. */
function ensureOwnerLogin() {
  migrateOwnerEmail();

  const bootstrapPassword = resolveSecretPassword('OWNER_BOOTSTRAP_PASSWORD');
  const forceReset = process.env.OWNER_FORCE_PASSWORD_RESET === 'true';
  let ownerRow = getUserRowByEmail(OWNER_EMAIL);
  const legacyRow = getUserRowByEmail(LEGACY_OWNER_EMAIL);

  if (!ownerRow) {
    // Always recreate the master owner — generate a bootstrap password if needed.
    const password = bootstrapPassword || resolveSecretPassword('OWNER_BOOTSTRAP_PASSWORD', { required: true });
    if (!password) {
      console.warn('[seed] Owner account missing and no bootstrap password available');
      return null;
    }
    createUser({
      email: OWNER_EMAIL,
      passwordHash: bcrypt.hashSync(password, 10),
      fullName: 'JaRell D. Slack',
      role: 'owner',
      sidebarModules: ownerSidebarModules(),
    });
    console.log(`[seed] Seeded master owner: ${OWNER_EMAIL}`);
    ownerRow = getUserRowByEmail(OWNER_EMAIL);
  } else {
    const patch = {
      role: 'owner',
      customer_id: null,
      sidebar_modules: ownerSidebarModules(),
      full_name: ownerRow.full_name || 'JaRell D. Slack',
    };
    if (forceReset && bootstrapPassword) {
      patch.password_hash = bcrypt.hashSync(bootstrapPassword, 10);
      console.log('[seed] Owner password reset via OWNER_FORCE_PASSWORD_RESET (one-time)');
    } else if (bootstrapPassword && !ownerRow.password_hash) {
      patch.password_hash = bcrypt.hashSync(bootstrapPassword, 10);
      console.log('[seed] Set initial owner password from OWNER_BOOTSTRAP_PASSWORD');
    } else if (!ownerRow.password_hash) {
      if (legacyRow?.password_hash) {
        patch.password_hash = legacyRow.password_hash;
        console.log('[seed] Restored missing owner password hash from legacy login');
      } else {
        const generated = resolveSecretPassword('OWNER_BOOTSTRAP_PASSWORD');
        if (generated) {
          patch.password_hash = bcrypt.hashSync(generated, 10);
          console.log('[seed] Restored missing owner password from generated bootstrap secret');
        } else {
          console.warn('[seed] Owner has no password hash — set OWNER_BOOTSTRAP_PASSWORD to repair');
        }
      }
    }
    updateUser(ownerRow.id, patch);
  }

  console.log(`[seed] Master owner locked: ${OWNER_EMAIL} (full access)`);
  return findUserByEmail(OWNER_EMAIL);
}

function ensureAdminLogin() {
  const admin = findUserByEmail(ADMIN_EMAIL);
  if (admin) return admin;

  const password = resolveSecretPassword('DEMO_ADMIN_PASSWORD');
  if (!password) {
    console.warn('[seed] Skipping admin seed — set DEMO_ADMIN_PASSWORD');
    return null;
  }

  createUser({
    email: ADMIN_EMAIL,
    passwordHash: bcrypt.hashSync(password, 10),
    fullName: 'Fleet Admin',
    role: 'executive',
  });
  console.log(`[seed] Seeded admin user: ${ADMIN_EMAIL}`);
  return findUserByEmail(ADMIN_EMAIL);
}

export function seedDatabase() {
  migrateCustomerRoles();
  const driverNums = ensureAllCustomerDriverNumbers();
  if (driverNums) {
    console.log(`[seed] Assigned driver numbers to ${driverNums} driver-capable user(s)`);
  }
  const customerNums = ensureAllCustomerNumbers();
  if (customerNums) {
    console.log(`[seed] Assigned customer numbers to ${customerNums} customer(s)`);
  }
  const ownerUser = ensureOwnerLogin();
  const ownerMailbox = filterEntities('DomainEmail', { email: OWNER_EMAIL }, null, 1)[0];
  if (!ownerMailbox && ownerUser) {
    createEntity('DomainEmail', {
      email: OWNER_EMAIL,
      local_part: 'jarell.slack',
      display_name: 'JaRell D. Slack',
      mailbox_type: 'employee',
      status: 'active',
      linked_user_id: ownerUser.id,
      portal_role: 'owner',
      has_portal_access: true,
      created_by: OWNER_EMAIL,
      notes: 'Owner account',
      provisioned_at: nowIso(),
    });
  }

  ensureAdminLogin();

  // Demo fleet/ops data only when explicitly enabled
  const allowDemoSeed = process.env.SEED_DEMO_DATA === 'true';
  if (allowDemoSeed) {
    const result = seedDemoData();
    if (result?.created) console.log('Demo fleet data ready for client presentations');
  } else {
    console.log('[seed] SEED_DEMO_DATA disabled — no demo customers/fleet seed');
  }

  // Purge seeded demo orgs + ops records every boot when enabled (idempotent).
  // Preserves real Customer rows and owner/staff/customer portal logins.
  // Never removes the protected personal review account (slackjarell@gmail.com).
  if (process.env.PURGE_DEMO_OPERATIONAL_DATA === 'true') {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    const result = purgeDemoOperationalData();
    fs.writeFileSync(
      purgeMarkerPath,
      JSON.stringify({ at: new Date().toISOString(), ...result }, null, 2),
      'utf8',
    );
    console.log('[seed] Demo purge complete (customers/logins preserved)');
  }

  // Always ensure JaRell's protected customer-portal demo login exists (and is restored
  // after a bad purge). Password from REVIEW_DEMO_PASSWORD, or built-in protected hash.
  try {
    ensureReviewCustomerDemo({
      flood: false,
      forcePasswordReset: process.env.REVIEW_DEMO_FORCE_PASSWORD_RESET === 'true',
    });
  } catch (err) {
    console.warn('[seed] Protected review portal ensure failed:', err?.message || err);
  }

  // Backfill manager assignment on demo customers (fixes blank Customers tab for fleet managers)
  const manager = findUserByEmail('manager@fleetco.com');
  if (manager) {
    for (const customer of listEntities('Customer')) {
      const patch = {};
      if (!customer.assigned_manager_id) patch.assigned_manager_id = manager.id;
      if (!customer.next_payment_due_at) {
        const base = customer.last_payment_at || customer.payment_collected_at || nowIso();
        patch.last_payment_at = customer.last_payment_at || base;
        patch.next_payment_due_at = computeNextDueDate(base, customer.subscription_term || 'monthly');
        patch.payment_status = customer.payment_status || 'current';
        patch.system_paused = customer.system_paused || false;
      }
      if (Object.keys(patch).length) {
        updateEntity('Customer', customer.id, patch);
      }
    }
  }

  const repair = repairCustomerPortalLogins();
  if (repair.repaired) {
    console.log(`[seed] Restored ${repair.repaired} customer portal login(s) from saved credentials`);
  }
  if (repair.relinked) {
    console.log(`[seed] Re-linked ${repair.relinked} customer portal account(s)`);
  }

  const stats = getStoreStats();
  console.log(
    `[datastore] ${stats.path} — ${stats.userCount} users, ${stats.customerCount} customers` +
      (stats.backupExists ? ' (backup ok)' : ''),
  );
}
