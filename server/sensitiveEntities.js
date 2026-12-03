/**
 * HR / payroll / banking records must not be exposed or mutated through the
 * generic entity CRUD API except for authorized roles, and never with raw
 * ciphertext fields writable by arbitrary callers.
 */
import { canManageHrPayroll } from './employeeTaxProfiles.js';
import {
  canManageCustomerFunding,
  canManagePayeeBank,
} from './payrollBanking.js';
import { GLOBAL_ENTITY_TYPES, isInternalRole } from './entityScope.js';

/** Types that must never return/store raw bank ciphertext via generic routes. */
export const BANK_ENTITY_TYPES = new Set([
  'PayeeBankAccount',
  'CustomerFundingAccount',
]);

/** Types restricted to HR / payroll admins on the generic entity API. */
export const HR_ENTITY_TYPES = new Set([
  'EmployeeTaxProfile',
  'PayrollRecord',
  'PayrollRun',
  'PayrollDisbursement',
  'PayrollDisbursementBatch',
  'ScreeningRecord',
  ...BANK_ENTITY_TYPES,
]);

/** Account-provisioning internals — never exposed via AI tools or generic reads for drivers. */
export const INTERNAL_ACCOUNT_ENTITY_TYPES = new Set([
  'PendingAccount',
  'DomainEmail',
]);

const CIPHER_KEYS = [
  'routing_ciphertext',
  'account_ciphertext',
  'routing_number',
  'account_number',
  'account_number_full',
];

export function stripSensitiveFields(type, item) {
  if (!item || typeof item !== 'object') return item;
  if (!HR_ENTITY_TYPES.has(type) && !BANK_ENTITY_TYPES.has(type)) return item;
  const copy = { ...item };
  for (const key of CIPHER_KEYS) {
    if (key in copy) delete copy[key];
  }
  return copy;
}

export function stripSensitiveList(type, items) {
  if (!Array.isArray(items)) return items;
  return items.map((item) => stripSensitiveFields(type, item));
}

/**
 * @returns {{ ok: true } | { ok: false, status: number, error: string }}
 */
export function assertGenericEntityRead(type, user) {
  if (!user) return { ok: false, status: 401, error: 'Unauthorized' };
  if (INTERNAL_ACCOUNT_ENTITY_TYPES.has(type)) {
    if (!isInternalRole(user.role)) {
      return { ok: false, status: 403, error: 'Internal staff access required' };
    }
    return { ok: true };
  }
  if (!HR_ENTITY_TYPES.has(type)) return { ok: true };
  if (!canManageHrPayroll(user)) {
    return { ok: false, status: 403, error: 'HR or payroll admin access required' };
  }
  return { ok: true };
}

/**
 * Writes to bank entities must go through dedicated banking routes that encrypt
 * and authorize correctly. Generic PATCH/POST is blocked.
 */
export function assertGenericEntityWrite(type, user, existing = null, body = {}) {
  if (!user) return { ok: false, status: 401, error: 'Unauthorized' };
  if (INTERNAL_ACCOUNT_ENTITY_TYPES.has(type)) {
    if (!['owner', 'executive'].includes(user.role)) {
      return { ok: false, status: 403, error: 'Owner or executive access required' };
    }
    return { ok: true };
  }
  // Shared catalog is readable by tenants but only staff may mutate it.
  if (GLOBAL_ENTITY_TYPES.has(type) && !isInternalRole(user.role) && user.role !== 'owner') {
    return {
      ok: false,
      status: 403,
      error: 'Only FleetCo staff can modify shared catalog records',
    };
  }
  if (!HR_ENTITY_TYPES.has(type)) return { ok: true };

  if (BANK_ENTITY_TYPES.has(type)) {
    return {
      ok: false,
      status: 403,
      error: 'Use the dedicated payroll banking API to manage bank accounts',
    };
  }

  if (type === 'EmployeeTaxProfile') {
    return {
      ok: false,
      status: 403,
      error: 'Use the dedicated tax profile API to manage employee tax records',
    };
  }

  if (!canManageHrPayroll(user)) {
    return { ok: false, status: 403, error: 'HR or payroll admin access required' };
  }

  // Extra guard: never accept ciphertext-looking fields on payroll records either.
  if (body && typeof body === 'object') {
    for (const key of CIPHER_KEYS) {
      if (Object.prototype.hasOwnProperty.call(body, key)) {
        return { ok: false, status: 403, error: 'Sensitive bank fields are not allowed on this route' };
      }
    }
  }

  if (existing && !isInternalRole(user.role) && user.customer_id) {
    if (existing.customer_id && existing.customer_id !== user.customer_id) {
      return { ok: false, status: 403, error: 'Forbidden' };
    }
  }

  // Silence unused import warnings for helpers kept for future fine-grained checks.
  void canManageCustomerFunding;
  void canManagePayeeBank;

  return { ok: true };
}
