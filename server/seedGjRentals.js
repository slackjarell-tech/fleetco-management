/**
 * GJ Rentals temporary demo seed — property-flavored org + logins.
 * Reuses FleetCo roles: fleet_manager → PM, tech → maintenance, driver → tenant portal.
 * Passwords from DEMO_DRIVER_PASSWORD / generated sandbox secrets (never hardcoded).
 */
import bcrypt from 'bcryptjs';
import {
  createUser,
  findUserByEmail,
  createEntity,
  listEntities,
  updateUser,
  nowIso,
} from './db.js';
import { computeNextDueDate } from './billing.js';
import { defaultSidebarModulesForRole } from './customerRoles.js';
import { stampCustomerNumber } from './entityNumbers.js';
import { resolveSecretPassword } from './demoCredentials.js';

export const GJ_RENTALS_DEMO = {
  companyName: 'GJ Rentals Demo Portfolio',
  propertyName: 'Oak Street Residences',
  propertyAddress: '4800 Oak Street',
  city: 'Dallas',
  state: 'TX',
  zip: '75204',
  logins: {
    propertyManager: {
      email: 'landlord@gmail.com',
      fullName: 'Alex Rivera',
      role: 'fleet_manager',
      label: 'Property Manager',
    },
    tech: {
      email: 'tech@demo.gjrentials.com',
      fullName: 'Jordan Lee',
      role: 'tech',
      label: 'Maintenance Tech',
    },
    tenant: {
      email: 'tenant@gmail.com',
      fullName: 'Sam Patel',
      role: 'driver',
      label: 'Tenant',
    },
  },
};

/** Prior sandbox emails → current demo emails (idempotent rename). */
const GJ_RENTALS_EMAIL_MIGRATIONS = [
  ['pm@demo.gjrentials.com', 'landlord@gmail.com'],
  ['tenant@demo.gjrentials.com', 'tenant@gmail.com'],
];

function dateOnly(daysOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().split('T')[0];
}

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

function ensureDemoUser(spec, password) {
  const existing = findUserByEmail(spec.email);
  if (existing) {
    const patch = {
      full_name: spec.fullName,
      role: spec.role,
      ...(spec.customerId ? { customer_id: spec.customerId } : {}),
      ...(spec.sidebarModules ? { sidebar_modules: spec.sidebarModules } : {}),
    };
    // Never rotate passwords on every boot — only fill a missing hash, or when explicitly forced.
    const forceReset = process.env.GJ_RENTALS_FORCE_DEMO_PASSWORD_RESET === 'true';
    if (password && (forceReset || !existing.password_hash)) {
      patch.password_hash = bcrypt.hashSync(password, 10);
    }
    updateUser(existing.id, patch);
    return findUserByEmail(spec.email);
  }
  if (!password) {
    console.warn(`[seed] Skipping GJ Rentals user ${spec.email} — no demo password`);
    return null;
  }
  return createUser({
    email: spec.email,
    passwordHash: bcrypt.hashSync(password, 10),
    fullName: spec.fullName,
    role: spec.role,
    customerId: spec.customerId || null,
    sidebarModules: spec.sidebarModules,
  });
}

export function getGjRentalsDemoLogins() {
  return {
    propertyManager: {
      email: GJ_RENTALS_DEMO.logins.propertyManager.email,
      role: GJ_RENTALS_DEMO.logins.propertyManager.label,
      note: 'Password from DEMO_DRIVER_PASSWORD env (or generated sandbox secret)',
      loginPath: '/login',
    },
    tech: {
      email: GJ_RENTALS_DEMO.logins.tech.email,
      role: GJ_RENTALS_DEMO.logins.tech.label,
      note: 'Password from DEMO_DRIVER_PASSWORD env (or generated sandbox secret)',
      loginPath: '/login',
    },
    tenant: {
      email: GJ_RENTALS_DEMO.logins.tenant.email,
      role: GJ_RENTALS_DEMO.logins.tenant.label,
      note: 'Password from DEMO_DRIVER_PASSWORD env (or generated sandbox secret)',
      loginPath: '/driver/login',
    },
  };
}

function migrateGjRentalsDemoEmails() {
  for (const [fromEmail, toEmail] of GJ_RENTALS_EMAIL_MIGRATIONS) {
    const from = findUserByEmail(fromEmail);
    if (!from) continue;
    const to = findUserByEmail(toEmail);
    if (to && to.id !== from.id) {
      // New account already exists — leave the legacy address alone.
      continue;
    }
    updateUser(from.id, { email: toEmail });
  }
}

/** Idempotent property-oriented demo org + units (vehicles) + maintenance WOs. */
export function ensureGjRentalsDemo() {
  migrateGjRentalsDemoEmails();
  const password = resolveSecretPassword('DEMO_DRIVER_PASSWORD');
  const ts = nowIso();
  const monthlyDue = computeNextDueDate(ts, 'monthly');

  let customer = listEntities('Customer').find(
    (c) => c.company_name === GJ_RENTALS_DEMO.companyName,
  );

  if (!customer) {
    customer = createEntity(
      'Customer',
      stampCustomerNumber({
        company_name: GJ_RENTALS_DEMO.companyName,
        contact_name: 'GJ Rentals Demo',
        email: 'hello@demo.gjrentials.com',
        phone: '(214) 555-0190',
        address: GJ_RENTALS_DEMO.propertyAddress,
        city: GJ_RENTALS_DEMO.city,
        state: GJ_RENTALS_DEMO.state,
        zip: GJ_RENTALS_DEMO.zip,
        fleet_size: 4,
        status: 'active',
        subscription_plan: 'Per Unit',
        subscription_term: 'monthly',
        subscription_amount: 140,
        payment_collected_at: ts,
        last_payment_at: ts,
        next_payment_due_at: monthlyDue,
        subscription_status: 'active',
        payment_status: 'current',
        system_paused: false,
        notes:
          'Temporary GJ Rentals PMS demo portfolio — vehicles represent rental units at Oak Street Residences.',
      }),
    );
  }

  const pm = ensureDemoUser(
    { ...GJ_RENTALS_DEMO.logins.propertyManager, customerId: null },
    password,
  );
  const tech = ensureDemoUser(
    { ...GJ_RENTALS_DEMO.logins.tech, customerId: customer.id },
    password,
  );
  const tenant = ensureDemoUser(
    {
      ...GJ_RENTALS_DEMO.logins.tenant,
      customerId: customer.id,
      sidebarModules: defaultSidebarModulesForRole('driver'),
    },
    password,
  );
  // Master login for both staff + tenant portals (same email/password).
  ensureDemoUser(
    {
      email: 'slackjarell@gmail.com',
      fullName: 'JaRell Slack',
      role: 'fleet_manager',
      customerId: null,
      label: 'Master',
    },
    password,
  );

  if (pm && !customer.assigned_manager_id) {
    // Soft link — manager id stored on customer when possible via recreate pattern
  }

  const existingUnits = listEntities('Vehicle').filter((v) => v.customer_id === customer.id);
  let units = existingUnits;
  if (existingUnits.length < 3) {
    const unitSpecs = [
      {
        unit_number: 'UNIT-101',
        unit_type: 'truck',
        make: 'Oak Street',
        model: '1BR / 1BA',
        year: 2018,
        vin: 'GJRUNIT101DEMO0001',
        license_plate: 'APT-101',
        status: 'active',
        odometer: 0,
        customer_id: customer.id,
        notes: 'Unit 101 — occupied · tenant Sam Patel · rent $1,450/mo',
      },
      {
        unit_number: 'UNIT-202',
        unit_type: 'truck',
        make: 'Oak Street',
        model: '2BR / 1BA',
        year: 2019,
        vin: 'GJRUNIT202DEMO0002',
        license_plate: 'APT-202',
        status: 'active',
        odometer: 0,
        customer_id: customer.id,
        notes: 'Unit 202 — occupied · rent $1,850/mo',
      },
      {
        unit_number: 'UNIT-305',
        unit_type: 'truck',
        make: 'Oak Street',
        model: 'Studio',
        year: 2020,
        vin: 'GJRUNIT305DEMO0003',
        license_plate: 'APT-305',
        status: 'active',
        odometer: 0,
        customer_id: customer.id,
        notes: 'Unit 305 — vacant · listed $1,150/mo',
      },
      {
        unit_number: 'UNIT-410',
        unit_type: 'truck',
        make: 'Oak Street',
        model: '2BR / 2BA',
        year: 2021,
        vin: 'GJRUNIT410DEMO0004',
        license_plate: 'APT-410',
        status: 'in_shop',
        odometer: 0,
        customer_id: customer.id,
        notes: 'Unit 410 — maintenance hold · HVAC work order open',
      },
    ];
    units = unitSpecs.map((u) => createEntity('Vehicle', u));
  }

  const hasGjWo = listEntities('WorkOrder').some((w) => String(w.wo_number || '').startsWith('WO-GJR'));
  if (!hasGjWo && units.length) {
    const unit101 = units.find((u) => u.unit_number === 'UNIT-101') || units[0];
    const unit410 = units.find((u) => u.unit_number === 'UNIT-410') || units[units.length - 1];
    createEntity('WorkOrder', {
      wo_number: 'WO-GJR-1001',
      title: 'Kitchen faucet leak — Unit 101',
      repair_type: 'Plumbing',
      status: 'open',
      priority: 'high',
      vehicle_id: unit101.id,
      customer_id: customer.id,
      complaint: 'Tenant reported drip under sink; cabinets damp.',
      labor_hours: 1.5,
      labor_rate: 85,
      labor_cost: 127.5,
      parts_total: 45,
      total_cost: 172.5,
      opened_date: dateOnly(-1),
      due_date: dateOnly(2),
      assigned_tech_id: tech?.id,
      notes: 'GJ Rentals demo maintenance ticket',
    });
    createEntity('WorkOrder', {
      wo_number: 'WO-GJR-1002',
      title: 'HVAC not cooling — Unit 410',
      repair_type: 'HVAC',
      status: 'in_progress',
      priority: 'critical',
      vehicle_id: unit410.id,
      customer_id: customer.id,
      complaint: 'No cool air; unit offline for turnover.',
      labor_hours: 3,
      labor_rate: 95,
      labor_cost: 285,
      parts_total: 220,
      total_cost: 505,
      opened_date: dateOnly(-3),
      assigned_tech_id: tech?.id,
      notes: 'GJ Rentals demo maintenance ticket',
    });
  }

  const hasMsg = listEntities('Message').some((m) => /GJ Rentals/i.test(m.subject || ''));
  if (!hasMsg) {
    createEntity('Message', {
      subject: 'Welcome to GJ Rentals portal',
      body: 'Demo accounts are ready. Property managers can open Work Orders; tenants use the field app login; techs manage maintenance tickets.',
      from_user: 'GJ Rentals Demo',
      to_role: 'all',
      read: false,
      created_date: daysAgo(0),
    });
  }

  console.log('[seed] GJ Rentals demo ready:', {
    company: customer.company_name,
    units: units.length,
    logins: Object.values(GJ_RENTALS_DEMO.logins).map((l) => l.email),
  });

  return {
    customerId: customer.id,
    units: units.length,
    logins: getGjRentalsDemoLogins(),
  };
}
