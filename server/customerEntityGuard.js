/**
 * Field-level authorization for Customer entity writes via generic CRUD.
 * Portal users may edit profile/ops prefs only — never billing/paywall controls.
 */
import { isInternalRole } from './entityScope.js';
import { canProvisionCustomers } from './roles.js';

/** Billing / subscription / portal-control fields — FleetCo staff only. */
export const CUSTOMER_INTERNAL_ONLY_FIELDS = new Set([
  'system_paused',
  'next_payment_due_at',
  'last_payment_at',
  'payment_collected_at',
  'payment_status',
  'subscription_status',
  'subscription_plan',
  'subscription_term',
  'subscription_amount',
  'stripe_customer_id',
  'stripe_subscription_id',
  'stripe_checkout_session_id',
  'billing_exempt',
  'unit_limit',
  'max_units',
  'fleet_size', // drives licensedUnitLimit — staff / Stripe only
  'extra_licensed_units',
  'has_portal_login',
  'portal_login_email',
  'user_id',
  'assigned_manager_id',
  'customer_number',
  'status', // active/inactive/prospect — staff controlled
  'trial_ends_at',
  'paused_at',
  'paused_reason',
]);

/** Safe profile fields customer portal users may edit on their own org. */
export const CUSTOMER_PORTAL_SAFE_FIELDS = new Set([
  'company_name',
  'contact_name',
  'email',
  'phone',
  'address',
  'city',
  'state',
  'zip',
  'dot_number',
  'mc_number',
  'notes',
  'notification_prefs',
  'driver_dual_camera_enabled',
  'auto_dashcam_on_driving',
  'driver_safety_ai_enabled',
  'max_stops_per_route',
  'require_pod_signature',
  'allow_virtual_pod',
  'website',
]);

/**
 * Strip / reject forbidden Customer fields based on actor role.
 * @returns {{ ok: true, data: object } | { ok: false, status: number, error: string }}
 */
export function sanitizeCustomerWrite(actor, body, { isCreate = false } = {}) {
  if (!body || typeof body !== 'object') {
    return { ok: false, status: 400, error: 'Invalid body' };
  }

  const internal = isInternalRole(actor?.role) || actor?.role === 'owner';

  if (isCreate && !canProvisionCustomers(actor?.role) && actor?.role !== 'owner') {
    return {
      ok: false,
      status: 403,
      error: 'Only FleetCo staff can create customer organizations',
    };
  }

  if (internal) {
    // Staff may write freely except never accept raw password-like fields
    const data = { ...body };
    delete data.password;
    delete data.password_hash;
    delete data.tempPassword;
    return { ok: true, data };
  }

  // Portal users: allowlist only
  const data = {};
  const rejected = [];
  for (const [key, value] of Object.entries(body)) {
    if (CUSTOMER_INTERNAL_ONLY_FIELDS.has(key)) {
      rejected.push(key);
      continue;
    }
    if (!CUSTOMER_PORTAL_SAFE_FIELDS.has(key)) {
      rejected.push(key);
      continue;
    }
    data[key] = value;
  }

  if (rejected.length) {
    return {
      ok: false,
      status: 403,
      error: `Not allowed to change: ${rejected.slice(0, 8).join(', ')}`,
    };
  }

  // Never let portal users re-point the org to another tenant id in the body
  delete data.id;
  delete data.customer_id;

  return { ok: true, data };
}
