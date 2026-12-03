/**
 * Remove demo fleet/ops/marketing junk while preserving:
 * - Real Customer records
 * - Customer portal logins
 * - Owner / admin / staff logins
 * - DomainEmail for @fleetcomanagement.org
 */
import {
  listUsers,
  deleteEntity,
  deleteUser,
  getStoreStats,
  listEntities,
} from './db.js';
import { getMemoryStore, scheduleSave } from './storePersist.js';

const MASTER_OWNER_EMAIL = 'jarell.slack@fleetcomanagement.org';
const LEGACY_OWNER_EMAILS = new Set([
  'jarrell@fleetcomanagement.org',
  'jarell@fleetcomanagement.org',
]);

function isMasterOwnerEmail(email) {
  const n = String(email || '').trim().toLowerCase();
  return n === MASTER_OWNER_EMAIL || LEGACY_OWNER_EMAILS.has(n);
}

/** Entity types that are operational / seeded demo noise. */
const PURGE_ENTITY_TYPES = new Set([
  'Vehicle',
  'VehicleDocument',
  'VehicleAccessory',
  'VehicleVinEvent',
  'Load',
  'LoadMessage',
  'LoadMarketplaceEvent',
  'WorkOrder',
  'DeliveryRoute',
  'DeliveryStop',
  'Yard',
  'YardPlacement',
  'FuelLog',
  'FuelCard',
  'FuelStation',
  'MaintenanceSchedule',
  'Inspection',
  'Incident',
  'IFTATrip',
  'PayrollRecord',
  'PayrollRun',
  'Invoice',
  'PurchaseOrder',
  'JournalEntry',
  'DriverLocation',
  'TrailerAssignment',
  'DashcamSession',
  'DashcamFrame',
  'DrivingSafetyEvent',
  'LiveStreamSession',
  'LiveStreamRecording',
  'ScreeningRecord',
  'Message',
  'JobPosting',
  'JobApplication',
  'HOSLog',
  'DiagnosticCode',
  'BarcodeScan',
  'Subscription',
  'PaymentReminder',
  'UsageFeedback',
  'PartInventory',
  'Vendor',
  'ServiceTemplate',
  'MarketingSocialPost',
  'MarketingScheduledCall',
  'MarketingActivityLog',
  'MarketingReportRun',
  'MarketingConversation',
  'MarketingAutopilotRun',
  'MarketingOutbox',
  'MarketingDailyDigest',
  'TimeClockEntry',
  'Inquiry',
  'PaymentReminder',
]);

const KEEP_ENTITY_TYPES = new Set([
  'Customer',
  'PendingAccount',
  'DomainEmail',
]);

/** Seeded presentation orgs — not real customers. */
const DEMO_CUSTOMER_NAMES = new Set([
  'Lone Star Freight LLC',
  'Midwest Haulers Inc',
  'Gulf Coast Logistics',
  'Peak Transport Co',
  'Slack Demo Transport LLC',
]);

const DEMO_CUSTOMER_EMAILS = new Set([
  'jwhitfield@lonestarfreight.com',
  'abrooks@midwesthaulers.com',
  'cmendez@gulfcoastlog.com',
  'dwalsh@peaktransport.com',
  'slackjarell@gmail.com',
]);

const DEMO_USER_EMAILS = new Set([
  'driver1@fleetco.com',
  'driver2@fleetco.com',
  'driver3@fleetco.com',
  'driver4@fleetco.com',
  'driver5@fleetco.com',
  'driver@fleetco.com',
  'personal.driver@fleetco.com',
  'review@fleetco.com',
  'slackdemo.driver@fleetco.com',
  'slackjarell@gmail.com',
]);

function isDemoCustomerRecord(data = {}) {
  const name = String(data.company_name || '').trim();
  const email = String(data.email || data.portal_login_email || '').trim().toLowerCase();
  if (DEMO_CUSTOMER_NAMES.has(name)) return true;
  if (email && DEMO_CUSTOMER_EMAILS.has(email)) return true;
  if (name.toLowerCase() === 'test' && email === 'slackjarell@gmail.com') return true;
  return false;
}

function isDemoOnlyUser(user, demoCustomerIds = new Set()) {
  const email = String(user?.email || '').trim().toLowerCase();
  if (!email) return false;
  if (isMasterOwnerEmail(email) || email === 'admin@fleetco.com') return false;
  if (user?.role === 'owner') return false;
  if (['executive', 'fleet_manager', 'fleet_coordinator'].includes(user.role) && !user.customer_id) {
    return false;
  }
  if (DEMO_USER_EMAILS.has(email)) return true;
  if (/^demo\b/i.test(String(user.full_name || ''))) return true;
  if (String(user.id || '').startsWith('sim_')) return true;
  if (user.customer_id && demoCustomerIds.has(user.customer_id)) return true;
  return false;
}

function keepEntityRow(row, demoCustomerIds = new Set()) {
  if (KEEP_ENTITY_TYPES.has(row.entity_type)) {
    if (row.entity_type === 'DomainEmail') {
      const email = String(row.data?.email || '').toLowerCase();
      return (
        isMasterOwnerEmail(email)
        || email === MASTER_OWNER_EMAIL
        || email.endsWith('@fleetcomanagement.org')
      );
    }
    if (row.entity_type === 'Customer') {
      return !isDemoCustomerRecord(row.data || {});
    }
    return true;
  }
  if (PURGE_ENTITY_TYPES.has(row.entity_type)) return false;
  if (row.data?.customer_id && demoCustomerIds.has(row.data.customer_id)) return false;
  if (row.data?.customer_id) return true;
  return false;
}

/**
 * Strip demo ops + seeded demo orgs. Real customers + staff/owner logins stay.
 */
export function purgeDemoOperationalData() {
  const before = getStoreStats();
  let removedEntities = 0;
  let removedUsers = 0;

  const store = getMemoryStore();
  const entities = Array.isArray(store?.entities) ? [...store.entities] : [];
  const demoCustomerIds = new Set(
    entities
      .filter((row) => row.entity_type === 'Customer' && isDemoCustomerRecord(row.data || {}))
      .map((row) => row.id),
  );

  // Also catch customers loaded via listEntities when row shape differs
  for (const customer of listEntities('Customer')) {
    if (isDemoCustomerRecord(customer)) demoCustomerIds.add(customer.id);
  }

  for (const row of entities) {
    if (keepEntityRow(row, demoCustomerIds)) continue;
    deleteEntity(row.entity_type, row.id);
    removedEntities += 1;
  }

  const next = getMemoryStore();
  if (next?.entities) {
    next.entities = next.entities.filter((row) => keepEntityRow(row, demoCustomerIds));
    scheduleSave(next, { allowShrink: true });
  }

  for (const user of listUsers()) {
    if (!isDemoOnlyUser(user, demoCustomerIds)) continue;
    deleteUser(user.id, { force: true });
    removedUsers += 1;
  }

  const after = getStoreStats();
  console.log(
    `[purge] Removed demo ops (${removedEntities} entities, ${removedUsers} demo users, ` +
      `${demoCustomerIds.size} demo customer org(s)). ` +
      `Kept ${after.customerCount} customer(s) and ${listUsers().length} login(s) ` +
      `(was ${before.customerCount} customers / ${before.userCount} users).`,
  );

  return {
    removedEntities,
    removedUsers,
    removedDemoCustomers: demoCustomerIds.size,
    keptCustomers: after.customerCount,
    keptUsers: listUsers().length,
  };
}
