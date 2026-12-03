import bcrypt from 'bcryptjs';
import {
  createUser,
  findUserByEmail,
  getUserRowByEmail,
  updateUser,
  createEntity,
  updateEntity,
  filterEntities,
  listEntities,
  nowIso,
} from './db.js';
import { computeNextDueDate } from './billing.js';
import { defaultSidebarModulesForRole } from './customerRoles.js';
import { stampCustomerNumber } from './entityNumbers.js';
import { resolveSecretPassword } from './demoCredentials.js';

/** Customer portal review account — full sidebar demo fleet for JaRell */
export const REVIEW_CUSTOMER_PORTAL = {
  email: 'slackjarell@gmail.com',
  fullName: 'JaRell Slack',
  get password() {
    return resolveSecretPassword('REVIEW_DEMO_PASSWORD');
  },
  companyName: 'Slack Demo Transport LLC',
};

/**
 * bcrypt hash for the protected personal demo portal password.
 * Used only when recreating/resetting slackjarell@gmail.com if REVIEW_DEMO_PASSWORD
 * is not set on the host. Prefer setting REVIEW_DEMO_PASSWORD on Render.
 * Plaintext is never stored in source.
 */
const PROTECTED_REVIEW_PASSWORD_HASH =
  '$2b$10$WLsq9NVfvIINKDqMRYD7Be65HILYLCpP313/Ca6bjxNn0gjrq4LH2';

function resolveReviewPortalPasswordHash({ forceReset = false, portalUser = null } = {}) {
  const fromEnv = REVIEW_CUSTOMER_PORTAL.password;
  if (fromEnv) return bcrypt.hashSync(fromEnv, 10);
  if (forceReset || !portalUser) return PROTECTED_REVIEW_PASSWORD_HASH;
  return null;
}

/** Shared demo password for all tester driver accounts (env / generated — never a fixed literal). */
export function getDemoDriverPassword() {
  return resolveSecretPassword('DEMO_DRIVER_PASSWORD');
}

/** Five demo drivers for mobile app / field testing — safe to share publicly */
export const DEMO_DRIVERS = [
  { email: 'driver1@fleetco.com', fullName: 'Demo Driver 1', employeeNumber: 'DRV-90001' },
  { email: 'driver2@fleetco.com', fullName: 'Demo Driver 2', employeeNumber: 'DRV-90002' },
  { email: 'driver3@fleetco.com', fullName: 'Demo Driver 3', employeeNumber: 'DRV-90003' },
  { email: 'driver4@fleetco.com', fullName: 'Demo Driver 4', employeeNumber: 'DRV-90004' },
  { email: 'driver5@fleetco.com', fullName: 'Demo Driver 5', employeeNumber: 'DRV-90005' },
];

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

function dateOnly(daysOffset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().split('T')[0];
}

function ensureUser(email, { fullName, role, password }) {
  if (findUserByEmail(email)) return findUserByEmail(email);
  const resolved = password || getDemoDriverPassword();
  if (!resolved) throw new Error(`Missing password to seed user ${email}`);
  const hash = bcrypt.hashSync(resolved, 10);
  return createUser({ email, passwordHash: hash, fullName, role });
}

/** Create or refresh demo driver accounts (idempotent — safe on production). */
export function ensureDemoDrivers(customerId = null) {
  const demoCustomer =
    customerId ||
    listEntities('Customer').find((c) => c.company_name === 'Lone Star Freight LLC')?.id ||
    listEntities('Customer')[0]?.id ||
    null;

  const driverPassword = getDemoDriverPassword();
  if (!driverPassword) {
    console.warn('[seed] Skipping demo drivers — set DEMO_DRIVER_PASSWORD');
    return { customerId: demoCustomer, drivers: [] };
  }
  const hash = bcrypt.hashSync(driverPassword, 10);
  const sidebarModules = defaultSidebarModulesForRole('driver');
  const ensured = [];

  for (const spec of DEMO_DRIVERS) {
    const existing = getUserRowByEmail(spec.email);
    if (!existing) {
      createUser({
        email: spec.email,
        passwordHash: hash,
        fullName: spec.fullName,
        role: 'driver',
        customerId: demoCustomer,
        employeeNumber: spec.employeeNumber,
        sidebarModules,
      });
    } else {
      const patch = {
        full_name: spec.fullName,
        role: 'driver',
        employee_number: spec.employeeNumber,
        password_hash: hash,
        sidebar_modules: sidebarModules,
        status: 'active',
      };
      if (demoCustomer && !existing.customer_id) patch.customer_id = demoCustomer;
      updateUser(existing.id, patch);
    }
    ensured.push(findUserByEmail(spec.email));
  }

  return { customerId: demoCustomer, drivers: ensured };
}

/** Personal driver for JaRell's phone testing */
export const PERSONAL_DRIVER = {
  email: 'jarrell.driver@fleetco.com',
  fullName: 'JaRell Slack',
  employeeNumber: 'DRV-36001',
  phone: '3609521249',
  get password() {
    return resolveSecretPassword('PERSONAL_DRIVER_PASSWORD');
  },
};

export function ensurePersonalDriver(customerId = null) {
  const demoCustomer =
    customerId ||
    listEntities('Customer').find((c) => c.company_name === 'Lone Star Freight LLC')?.id ||
    listEntities('Customer')[0]?.id ||
    null;

  const spec = PERSONAL_DRIVER;
  if (!spec.password) {
    console.warn('[seed] Skipping personal driver — set PERSONAL_DRIVER_PASSWORD');
    return null;
  }
  const hash = bcrypt.hashSync(spec.password, 10);
  const sidebarModules = defaultSidebarModulesForRole('driver');
  const existing = getUserRowByEmail(spec.email);

  if (!existing) {
    createUser({
      email: spec.email,
      passwordHash: hash,
      fullName: spec.fullName,
      role: 'driver',
      customerId: demoCustomer,
      employeeNumber: spec.employeeNumber,
      sidebarModules,
      phone: spec.phone,
    });
  } else {
    updateUser(existing.id, {
      full_name: spec.fullName,
      role: 'driver',
      employee_number: spec.employeeNumber,
      password_hash: hash,
      sidebar_modules: sidebarModules,
      phone: spec.phone,
      status: 'active',
      ...(demoCustomer && !existing.customer_id ? { customer_id: demoCustomer } : {}),
    });
  }

  return {
    customerId: demoCustomer,
    driver: findUserByEmail(spec.email),
    email: spec.email,
    password: spec.password,
    loginUrl: 'https://fleetcomanagement.org/driver/login',
  };
}

export function getDemoDriverLogins() {
  return DEMO_DRIVERS.map((d, i) => ({
    number: i + 1,
    name: d.fullName,
    email: d.email,
    password: undefined, // set via DEMO_DRIVER_PASSWORD env
    driverNumber: d.employeeNumber,
    loginUrl: 'https://fleetcomanagement.org/driver/login',
  }));
}

export function seedStressBulk() {
  const customers = listEntities('Customer');
  const vehicles = listEntities('Vehicle').filter((v) => v.unit_type === 'truck' || !v.unit_type);
  const trailers = listEntities('Vehicle').filter((v) => v.unit_type === 'trailer');
  const allUnits = [...vehicles, ...trailers];
  const driver = findUserByEmail('driver1@fleetco.com');
  const customer = customers[0];
  if (!customer || allUnits.length === 0) {
    console.warn('[seed] stress bulk skipped — need customer + vehicles');
    return { added: 0 };
  }

  const ts = nowIso();
  let added = 0;
  const truck = vehicles[0] || allUnits[0];

  for (const v of allUnits.slice(0, 12)) {
    if (!v.purchase_price) {
      updateEntity('Vehicle', v.id, {
        purchase_price: v.unit_type === 'trailer' ? 45000 + Math.floor(Math.random() * 20000) : 85000 + Math.floor(Math.random() * 60000),
        purchase_date: dateOnly(-365 * (2 + Math.floor(Math.random() * 5))),
        odometer: v.odometer || 80000 + Math.floor(Math.random() * 200000),
      });
    }
  }

  const loadStatuses = ['available', 'assigned', 'in_transit', 'delivered', 'cancelled'];
  for (let i = 0; i < 45; i += 1) {
    const unit = allUnits[i % allUnits.length];
    const status = loadStatuses[i % loadStatuses.length];
    createEntity('Load', {
      load_number: `STRESS-L${1000 + i}`,
      origin_city: 'Dallas',
      origin_state: 'TX',
      destination_city: ['Houston', 'Atlanta', 'Chicago', 'Phoenix'][i % 4],
      destination_state: ['TX', 'GA', 'IL', 'AZ'][i % 4],
      rate: 1200 + (i % 20) * 150,
      miles: 400 + (i % 15) * 80,
      status,
      pickup_date: dateOnly(-14 + (i % 28)),
      assigned_vehicle_id: status !== 'available' ? unit.id : null,
      customer_id: customer.id,
      commodity: 'General freight',
    });
    added += 1;
  }

  const woStatuses = ['open', 'in_progress', 'awaiting_parts', 'completed', 'awaiting_estimate'];
  for (let i = 0; i < 28; i += 1) {
    const unit = allUnits[i % allUnits.length];
    createEntity('WorkOrder', {
      wo_number: `STRESS-WO-${2000 + i}`,
      title: `Stress test repair #${i + 1}`,
      repair_type: ['Brakes', 'Engine', 'Tires', 'Electrical', 'PM'][i % 5],
      status: woStatuses[i % woStatuses.length],
      priority: ['low', 'medium', 'high', 'critical'][i % 4],
      vehicle_id: unit.id,
      customer_id: customer.id,
      opened_date: dateOnly(-30 + (i % 25)),
      labor_hours: 1 + (i % 8),
      labor_rate: 75 + (i % 3) * 10,
      labor_cost: (1 + (i % 8)) * (75 + (i % 3) * 10),
      parts_total: (i % 7) * 120,
      total_cost: (1 + (i % 8)) * (75 + (i % 3) * 10) + (i % 7) * 120,
      service_tasks: [{ description: 'Inspect and repair', status: 'pending' }],
    });
    added += 1;
  }

  for (let i = 0; i < 60; i += 1) {
    const unit = vehicles[i % Math.max(vehicles.length, 1)] || truck;
    createEntity('FuelLog', {
      vehicle_id: unit.id,
      gallons: 80 + (i % 40),
      price_per_gallon: 3.45 + (i % 10) * 0.05,
      total_cost: Math.round((80 + (i % 40)) * (3.45 + (i % 10) * 0.05) * 100) / 100,
      date: dateOnly(-60 + i),
      odometer_reading: (unit.odometer || 100000) + i * 320,
      station_name: `Pilot #${100 + (i % 12)}`,
      fuel_type: 'diesel',
      driver_name: driver?.full_name || 'Demo Driver',
    });
    added += 1;
  }

  for (let i = 0; i < 15; i += 1) {
    createEntity('MaintenanceSchedule', {
      vehicle_id: allUnits[i % allUnits.length].id,
      service_type: ['Oil Change', 'DOT Annual', 'Brake Service', 'Tire Rotation'][i % 4],
      due_date: dateOnly(i % 3 === 0 ? -2 : 10 + i * 3),
      due_mileage: (allUnits[i % allUnits.length].odometer || 100000) + 5000 + i * 1000,
      status: i % 3 === 0 ? 'overdue' : 'scheduled',
      recurring: true,
      interval_miles: 25000,
    });
    added += 1;
  }

  for (let i = 0; i < 20; i += 1) {
    createEntity('PartInventory', {
      part_number: `PN-STRESS-${3000 + i}`,
      description: `Demo part ${i + 1}`,
      category: ['Filters', 'Brakes', 'Electrical', 'Fluids'][i % 4],
      quantity_on_hand: 2 + (i % 15),
      min_stock_level: 3,
      unit_cost: 12 + i * 4.5,
      supplier_name: 'FleetCo Demo Supply',
    });
    added += 1;
  }

  for (let i = 0; i < 8; i += 1) {
    createEntity('Inspection', {
      vehicle_id: allUnits[i % allUnits.length].id,
      inspection_type: i % 2 === 0 ? 'Pre-Trip' : 'Annual',
      inspection_date: dateOnly(-i * 3),
      inspector_name: driver?.full_name || 'Inspector',
      status: i % 4 === 0 ? 'failed' : 'passed',
      defects_found: i % 4 === 0,
      odometer: 120000 + i * 500,
    });
    added += 1;
  }

  if (entityCount('Yard') === 0) {
    const yard = createEntity('Yard', {
      name: 'Stress Test Terminal',
      customer_id: customer.id,
      address: '100 Demo Yard Rd',
      city: 'Dallas',
      state: 'TX',
      width_ft: 300,
      length_ft: 200,
      cell_size_ft: 25,
      elements: [
        { id: 'dock-a', type: 'dock', label: 'Dock A', col: 0, row: 0, cols: 2, rows: 1, color: '#3b82f6' },
        { id: 'spot-1', type: 'parking', label: 'Spot 1', col: 3, row: 0, cols: 2, rows: 2, color: '#22c55e' },
      ],
    });
    createEntity('YardPlacement', {
      yard_id: yard.id,
      element_id: 'spot-1',
      vehicle_id: truck.id,
      customer_id: customer.id,
      status: 'occupied',
      checked_in_at: ts,
    });
    added += 2;
  }

  if (entityCount('VehicleAccessory') === 0 && truck) {
    createEntity('VehicleAccessory', {
      vehicle_id: truck.id,
      accessory_type: 'dashcam',
      label: 'Demo road camera',
      serial_number: 'DC-STRESS-001',
      install_date: dateOnly(-90),
      customer_id: customer.id,
    });
    added += 1;
  }

  if (driver) {
    for (let i = 0; i < 12; i += 1) {
      createEntity('DriverLocation', {
        user_id: driver.id,
        user_name: driver.full_name,
        vehicle_id: truck.id,
        lat: 32.77 + (i * 0.01),
        lng: -96.79 - (i * 0.008),
        speed: 55 + (i % 20),
        heading: (i * 30) % 360,
        timestamp: daysAgo(i % 5),
        source: 'driver_app',
      });
      added += 1;
    }
  }

  console.log('[seed] Stress bulk added', added, 'records at', ts);
  return { added };
}

export function getReviewCustomerLogins() {
  return {
    customerPortal: {
      email: REVIEW_CUSTOMER_PORTAL.email,
      loginUrl: 'https://fleetcomanagement.org/login',
      role: 'customer_owner',
      company: REVIEW_CUSTOMER_PORTAL.companyName,
      note: 'Password from REVIEW_DEMO_PASSWORD env (or generated sandbox secret)',
    },
    fleetcoOwner: {
      email: 'jarell.slack@fleetcomanagement.org',
      loginUrl: 'https://fleetcomanagement.org/login',
      note: 'Password from OWNER_BOOTSTRAP_PASSWORD env (or generated sandbox secret)',
    },
    fleetcoExecutive: {
      email: 'admin@fleetco.com',
      loginUrl: 'https://fleetcomanagement.org/login',
      role: 'executive',
      note: 'Password from DEMO_ADMIN_PASSWORD env (or generated sandbox secret)',
    },
  };
}

function seedInvoicesIfMissing(minTotal = 6) {
  if (entityCount('Invoice') >= minTotal) return 0;
  const customers = listEntities('Customer');
  let added = 0;
  const statuses = ['paid', 'sent', 'overdue', 'draft', 'sent', 'paid'];
  for (let i = entityCount('Invoice'); i < minTotal; i += 1) {
    const customer = customers[i % customers.length];
    if (!customer) break;
    createEntity('Invoice', {
      invoice_number: `INV-DEMO-${2026}${String(100 + i).padStart(3, '0')}`,
      customer_id: customer.id,
      amount: 1800 + i * 650,
      total: 1800 + i * 650,
      status: statuses[i % statuses.length],
      due_date: dateOnly(i % 2 === 0 ? 14 : -7),
      issue_date: dateOnly(-30 + i * 2),
      description: `Fleet management & platform services — ${customer.company_name}`,
    });
    added += 1;
  }
  return added;
}

/** Dedicated demo org + portal login for slackjarell@gmail.com with data in every category. */
export function ensureReviewCustomerDemo(options = {}) {
  const flood = options?.flood === true;
  const manager = findUserByEmail('manager@fleetco.com') || findUserByEmail('admin@fleetco.com');
  const ts = nowIso();
  const monthlyDue = computeNextDueDate(ts, 'monthly');
  const portalEmail = REVIEW_CUSTOMER_PORTAL.email.trim().toLowerCase();

  let customer = listEntities('Customer').find(
    (c) => c.email?.toLowerCase() === portalEmail || c.company_name === REVIEW_CUSTOMER_PORTAL.companyName,
  );

  if (!customer) {
    customer = createEntity(
      'Customer',
      stampCustomerNumber({
        company_name: REVIEW_CUSTOMER_PORTAL.companyName,
        contact_name: REVIEW_CUSTOMER_PORTAL.fullName,
        email: portalEmail,
        phone: '(360) 952-1249',
        address: '1200 Demo Fleet Blvd',
        city: 'Dallas',
        state: 'TX',
        zip: '75201',
        mc_number: 'MC-REVIEW01',
        dot_number: '9999001',
        fleet_size: 12,
        status: 'active',
        assigned_manager_id: manager?.id,
        subscription_plan: 'Per Unit',
        subscription_term: 'monthly',
        subscription_amount: 420,
        payment_collected_at: ts,
        last_payment_at: ts,
        next_payment_due_at: monthlyDue,
        subscription_status: 'active',
        payment_status: 'current',
        system_paused: false,
        driver_dual_camera_enabled: true,
        driver_safety_ai_enabled: true,
        notes: 'Full demo fleet for customer-portal review (slackjarell@gmail.com)',
      }),
    );
  }

  const reviewUnits = listEntities('Vehicle').filter((v) => v.customer_id === customer.id);
  const truckSpecs = [
    { unit_number: 'SDT-101', make: 'Freightliner', model: 'Cascadia', year: 2023 },
    { unit_number: 'SDT-102', make: 'Kenworth', model: 'T680', year: 2022 },
    { unit_number: 'SDT-103', make: 'Volvo', model: 'VNL 760', year: 2021 },
    { unit_number: 'SDT-104', make: 'Peterbilt', model: '579', year: 2020 },
    { unit_number: 'SDT-105', make: 'International', model: 'LT', year: 2019 },
    { unit_number: 'SDT-106', make: 'Mack', model: 'Anthem', year: 2022 },
  ];
  const trailerSpecs = [
    { unit_number: 'SDT-TR01', trailer_type: 'Dry Van' },
    { unit_number: 'SDT-TR02', trailer_type: 'Reefer' },
    { unit_number: 'SDT-TR03', trailer_type: 'Flatbed' },
  ];

  const vehicles = [...reviewUnits];
  for (const spec of truckSpecs) {
    if (vehicles.filter((v) => v.unit_type !== 'trailer').length >= truckSpecs.length) break;
    if (reviewUnits.some((v) => v.unit_number === spec.unit_number)) continue;
    vehicles.push(
      createEntity('Vehicle', {
        ...spec,
        unit_type: 'truck',
        status: 'active',
        odometer: 95000 + Math.floor(Math.random() * 120000),
        purchase_price: 88000 + Math.floor(Math.random() * 40000),
        purchase_date: dateOnly(-800),
        customer_id: customer.id,
        vin: `REVIEW${spec.unit_number.replace(/\W/g, '')}${Date.now().toString().slice(-6)}`,
      }),
    );
  }
  for (const spec of trailerSpecs) {
    if (vehicles.filter((v) => v.unit_type === 'trailer').length >= trailerSpecs.length) break;
    if (reviewUnits.some((v) => v.unit_number === spec.unit_number)) continue;
    vehicles.push(
      createEntity('Vehicle', {
        ...spec,
        unit_type: 'trailer',
        make: 'Great Dane',
        model: 'Champion',
        year: 2021,
        trailer_length: 53,
        status: 'active',
        customer_id: customer.id,
      }),
    );
  }

  const trucks = vehicles.filter((v) => v.unit_type !== 'trailer');
  const truck = trucks[0];
  const trailer = vehicles.find((v) => v.unit_type === 'trailer');

  const sidebarModules = defaultSidebarModulesForRole('customer_owner');
  let portalUser = getUserRowByEmail(portalEmail);
  const forcePasswordReset =
    options?.forcePasswordReset === true
    || process.env.REVIEW_DEMO_FORCE_PASSWORD_RESET === 'true'
    || !portalUser;
  const hash = resolveReviewPortalPasswordHash({ forceReset: forcePasswordReset, portalUser });
  if (!hash && !portalUser) {
    console.warn('[seed] Skipping review portal login — set REVIEW_DEMO_PASSWORD');
  }
  if (hash) {
    if (!portalUser) {
      portalUser = createUser({
        email: portalEmail,
        passwordHash: hash,
        fullName: REVIEW_CUSTOMER_PORTAL.fullName,
        role: 'customer_owner',
        customerId: customer.id,
        sidebarModules,
        phone: '(360) 952-1249',
      });
      console.log(`[seed] Restored protected review portal login ${portalEmail}`);
    } else {
      const patch = {
        full_name: REVIEW_CUSTOMER_PORTAL.fullName,
        role: 'customer_owner',
        customer_id: customer.id,
        sidebar_modules: sidebarModules,
        status: 'active',
      };
      if (forcePasswordReset) {
        patch.password_hash = hash;
        console.log(`[seed] Reset password for protected review portal ${portalEmail}`);
      }
      updateUser(portalUser.id, patch);
      portalUser = getUserRowByEmail(portalEmail);
    }
  } else if (portalUser) {
    updateUser(portalUser.id, {
      full_name: REVIEW_CUSTOMER_PORTAL.fullName,
      role: 'customer_owner',
      customer_id: customer.id,
      sidebar_modules: sidebarModules,
      status: 'active',
    });
  }

  if (portalUser) {
    updateEntity('Customer', customer.id, {
      user_id: portalUser.id,
      has_portal_login: true,
      portal_login_email: portalEmail,
      contact_name: REVIEW_CUSTOMER_PORTAL.fullName,
    });
  }

  const reviewDriverEmail = 'slackdemo.driver@fleetco.com';
  const reviewDriverPassword = getDemoDriverPassword();
  if (!reviewDriverPassword) {
    console.warn('[seed] Skipping review driver — set DEMO_DRIVER_PASSWORD');
  }
  const driverHash = reviewDriverPassword ? bcrypt.hashSync(reviewDriverPassword, 10) : null;
  let reviewDriver = getUserRowByEmail(reviewDriverEmail);
  if (driverHash) {
    if (!reviewDriver) {
      reviewDriver = createUser({
        email: reviewDriverEmail,
        passwordHash: driverHash,
        fullName: 'Slack Demo Driver',
        role: 'driver',
        customerId: customer.id,
        employeeNumber: 'DRV-88001',
        sidebarModules: defaultSidebarModulesForRole('driver'),
      });
    } else {
      updateUser(reviewDriver.id, {
        customer_id: customer.id,
        role: 'driver',
        password_hash: driverHash,
        status: 'active',
      });
    }
  }

  let added = 0;
  const loadCount = listEntities('Load').filter((l) => l.customer_id === customer.id).length;
  const targetLoads = flood ? 35 : 12;
  for (let i = loadCount; i < targetLoads; i += 1) {
    const unit = trucks[i % Math.max(trucks.length, 1)];
    createEntity('Load', {
      load_number: `SDT-L${5000 + i}`,
      origin_city: 'Dallas',
      origin_state: 'TX',
      destination_city: ['Houston', 'Atlanta', 'Chicago', 'Denver'][i % 4],
      destination_state: ['TX', 'GA', 'IL', 'CO'][i % 4],
      rate: 1400 + (i % 12) * 175,
      miles: 350 + (i % 10) * 90,
      status: ['available', 'assigned', 'in_transit', 'delivered'][i % 4],
      pickup_date: dateOnly(-10 + (i % 20)),
      customer_id: customer.id,
      assigned_vehicle_id: unit?.id,
      commodity: 'General freight',
    });
    added += 1;
  }

  const woCount = listEntities('WorkOrder').filter((w) => w.customer_id === customer.id).length;
  const targetWo = flood ? 25 : 10;
  for (let i = woCount; i < targetWo; i += 1) {
    const unit = vehicles[i % vehicles.length];
    createEntity('WorkOrder', {
      wo_number: `SDT-WO-${6000 + i}`,
      title: `Review demo repair ${i + 1}`,
      repair_type: ['Brakes', 'Engine', 'Tires', 'PM', 'Electrical'][i % 5],
      status: ['open', 'in_progress', 'completed', 'awaiting_parts'][i % 4],
      priority: ['medium', 'high', 'low', 'critical'][i % 4],
      vehicle_id: unit.id,
      customer_id: customer.id,
      opened_date: dateOnly(-20 + i),
      labor_hours: 2 + (i % 5),
      labor_rate: 85,
      total_cost: 200 + i * 85,
    });
    added += 1;
  }

  const invCount = listEntities('Invoice').filter((inv) => inv.customer_id === customer.id).length;
  for (let i = invCount; i < 8; i += 1) {
    createEntity('Invoice', {
      invoice_number: `SDT-INV-${7000 + i}`,
      customer_id: customer.id,
      amount: 2200 + i * 400,
      total: 2200 + i * 400,
      status: ['paid', 'sent', 'overdue', 'draft'][i % 4],
      due_date: dateOnly(i % 2 === 0 ? 10 : -3),
      issue_date: dateOnly(-45 + i * 5),
      description: `Slack Demo Transport — billing period ${i + 1}`,
    });
    added += 1;
  }

  if (truck) {
    const fuelForCustomer = listEntities('FuelLog').filter((f) => {
      const v = vehicles.find((u) => u.id === f.vehicle_id);
      return v?.customer_id === customer.id;
    }).length;
    for (let i = fuelForCustomer; i < (flood ? 40 : 15); i += 1) {
      const unit = trucks[i % trucks.length];
      createEntity('FuelLog', {
        vehicle_id: unit.id,
        gallons: 75 + (i % 35),
        price_per_gallon: 3.55 + (i % 8) * 0.04,
        total_cost: Math.round((75 + (i % 35)) * 3.65 * 100) / 100,
        date: dateOnly(-45 + i),
        odometer_reading: (unit.odometer || 100000) + i * 280,
        station_name: `Pilot Review #${i % 9}`,
        fuel_type: 'diesel',
        driver_name: reviewDriver.full_name || 'Slack Demo Driver',
      });
      added += 1;
    }
  }

  if (entityCount('Yard') === 0 || !listEntities('Yard').some((y) => y.customer_id === customer.id)) {
    const yard = createEntity('Yard', {
      name: 'Slack Demo Terminal',
      customer_id: customer.id,
      address: '1200 Demo Fleet Blvd',
      city: 'Dallas',
      state: 'TX',
      width_ft: 350,
      length_ft: 250,
      cell_size_ft: 25,
      elements: [
        { id: 'sd-dock', type: 'dock', label: 'Dock 1', col: 0, row: 0, cols: 2, rows: 1, color: '#3b82f6' },
        { id: 'sd-park', type: 'parking', label: 'Spot A1', col: 3, row: 0, cols: 2, rows: 2, color: '#22c55e' },
      ],
    });
    if (trailer) {
      createEntity('YardPlacement', {
        yard_id: yard.id,
        element_id: 'sd-park',
        vehicle_id: trailer.id,
        customer_id: customer.id,
        status: 'occupied',
        checked_in_at: ts,
      });
    }
    added += 2;
  }

  if (truck && !listEntities('VehicleAccessory').some((a) => a.customer_id === customer.id)) {
    createEntity('VehicleAccessory', {
      vehicle_id: truck.id,
      accessory_type: 'dashcam',
      brand: 'FleetCo',
      label: 'Dual-camera demo unit',
      serial_number: 'SDT-DC-001',
      install_date: dateOnly(-120),
      customer_id: customer.id,
    });
    added += 1;
  }

  if (reviewDriver && truck) {
    for (let i = 0; i < (flood ? 8 : 4); i += 1) {
      createEntity('DriverLocation', {
        user_id: reviewDriver.id,
        user_name: reviewDriver.full_name,
        vehicle_id: truck.id,
        lat: 32.78 + i * 0.012,
        lng: -96.8 - i * 0.01,
        speed: 50 + (i % 25),
        heading: (i * 45) % 360,
        timestamp: daysAgo(i % 3),
        source: 'driver_app',
      });
      added += 1;
    }
  }

  console.log('[seed] Review customer demo ready:', portalEmail, 'customer', customer.id, 'added', added);
  return {
    customerId: customer.id,
    company: customer.company_name,
    portalEmail,
    portalPassword: REVIEW_CUSTOMER_PORTAL.password,
    added,
    logins: getReviewCustomerLogins(),
  };
}

export function seedDemoData(options = {}) {
  const fillGaps = options?.fillGaps === true;
  const ensureDrivers = options?.ensureDrivers === true;
  const stress = options?.stress === true;
  const flood = options?.flood === true;
  const hasCustomers = filterEntities('Customer').length > 0;

  if (flood) {
    if (!hasCustomers) seedCoreDemoData();
    ensureDemoDrivers();
    seedGapDemoEntities();
    seedStressBulk();
    seedStressBulk();
    seedInvoicesIfMissing(12);
    const review = ensureReviewCustomerDemo({ flood: true });
    return {
      created: true,
      flood: true,
      review,
      summary: getDemoSeedSummary(),
      logins: getReviewCustomerLogins(),
    };
  }

  if (stress) {
    if (!hasCustomers) seedCoreDemoData();
    ensureDemoDrivers();
    seedGapDemoEntities();
    const bulk = seedStressBulk();
    if (options?.reviewCustomer !== false) {
      ensureReviewCustomerDemo({ flood: false });
    }
    seedInvoicesIfMissing(6);
    return { created: true, stress: true, ...bulk, summary: getDemoSeedSummary(), logins: getReviewCustomerLogins() };
  }

  if (ensureDrivers) {
    const result = ensureDemoDrivers(options?.customerId);
    if (options?.ensurePersonalDriver) ensurePersonalDriver(result.customerId);
    if (fillGaps && hasCustomers) seedGapDemoEntities();
    return { created: true, drivers: result.drivers.length, customerId: result.customerId, personalDriver: options?.ensurePersonalDriver || false };
  }

  if (!hasCustomers) {
    seedCoreDemoData();
    seedGapDemoEntities();
    return { created: true };
  }

  if (fillGaps) {
    ensureDemoDrivers();
    if (options?.ensurePersonalDriver) ensurePersonalDriver();
    seedGapDemoEntities();
    return { created: true, personalDriver: options?.ensurePersonalDriver || false };
  }

  return { created: false };
}

function seedCoreDemoData() {
  console.log('Seeding demo fleet data for client presentations...');

  const manager = ensureUser('manager@fleetco.com', {
    fullName: 'Sarah Chen',
    role: 'fleet_manager',
  });
  ensureUser('dispatch@fleetco.com', {
    fullName: 'Marcus Webb',
    role: 'fleet_coordinator',
  });
  const ts = nowIso();
  const monthlyDue = computeNextDueDate(ts, 'monthly');
  const overdueDue = new Date();
  overdueDue.setDate(overdueDue.getDate() - 5);

  const customers = [
    createEntity('Customer', {
      company_name: 'Lone Star Freight LLC',
      contact_name: 'James Whitfield',
      email: 'jwhitfield@lonestarfreight.com',
      phone: '(214) 555-0142',
      address: '4200 Industrial Blvd',
      city: 'Dallas',
      state: 'TX',
      zip: '75247',
      mc_number: 'MC-884521',
      dot_number: '3847291',
      fleet_size: 18,
      status: 'active',
      assigned_manager_id: manager.id,
      subscription_plan: 'Per Unit',
      subscription_term: 'monthly',
      subscription_amount: 630,
      payment_collected_at: ts,
      last_payment_at: ts,
      next_payment_due_at: monthlyDue,
      subscription_status: 'active',
      payment_status: 'current',
      system_paused: false,
      notes: 'Owner-operator group — 12 trucks, 6 trailers. Priority fuel program.',
    }),
    createEntity('Customer', {
      company_name: 'Midwest Haulers Inc',
      contact_name: 'Angela Brooks',
      email: 'abrooks@midwesthaulers.com',
      phone: '(515) 555-0198',
      address: '890 Truckway Rd',
      city: 'Des Moines',
      state: 'IA',
      zip: '50309',
      mc_number: 'MC-772104',
      dot_number: '2918473',
      fleet_size: 42,
      status: 'active',
      assigned_manager_id: manager.id,
      subscription_plan: 'Per Unit',
      subscription_term: 'monthly',
      subscription_amount: 1470,
      payment_collected_at: ts,
      last_payment_at: ts,
      next_payment_due_at: monthlyDue,
      subscription_status: 'active',
      payment_status: 'current',
      system_paused: false,
      notes: 'Regional dry van — strong maintenance contract candidate.',
    }),
    createEntity('Customer', {
      company_name: 'Gulf Coast Logistics',
      contact_name: 'Carlos Mendez',
      email: 'cmendez@gulfcoastlog.com',
      phone: '(713) 555-0167',
      address: '1200 Port Terminal Dr',
      city: 'Houston',
      state: 'TX',
      zip: '77029',
      mc_number: 'MC-901334',
      dot_number: '4102837',
      fleet_size: 27,
      status: 'active',
      assigned_manager_id: manager.id,
      subscription_plan: 'Per Unit',
      subscription_term: 'monthly',
      subscription_amount: 945,
      payment_collected_at: ts,
      last_payment_at: ts,
      next_payment_due_at: monthlyDue,
      subscription_status: 'active',
      payment_status: 'current',
      system_paused: false,
    }),
    createEntity('Customer', {
      company_name: 'Peak Transport Co',
      contact_name: 'Diana Walsh',
      email: 'dwalsh@peaktransport.com',
      phone: '(303) 555-0133',
      address: '5500 E 56th Ave',
      city: 'Denver',
      state: 'CO',
      zip: '80216',
      mc_number: 'MC-658902',
      dot_number: '3374102',
      fleet_size: 9,
      status: 'prospect',
      assigned_manager_id: manager.id,
      subscription_plan: 'Per Unit',
      subscription_term: 'monthly',
      subscription_amount: 315,
      payment_collected_at: ts,
      last_payment_at: ts,
      next_payment_due_at: overdueDue.toISOString(),
      subscription_status: 'active',
      payment_status: 'overdue',
      system_paused: false,
      notes: 'Demo scheduled — interested in compliance + fuel modules. Payment overdue for pause demo.',
    }),
  ];

  const c1 = customers[0].id;
  const c2 = customers[1].id;

  ensureDemoDrivers(c1);

  const vehicles = [
    { unit_number: 'T-101', unit_type: 'truck', make: 'Freightliner', model: 'Cascadia', year: 2022, vin: '1FUJGHDV8NLBT1234', license_plate: 'TX-FLT101', status: 'active', odometer: 125400, customer_id: c1 },
    { unit_number: 'T-102', unit_type: 'truck', make: 'Kenworth', model: 'T680', year: 2021, vin: '1XKYDP9X8MJ123456', license_plate: 'TX-FLT102', status: 'active', odometer: 198750, customer_id: c1 },
    { unit_number: 'T-103', unit_type: 'truck', make: 'Volvo', model: 'VNL 760', year: 2023, vin: '4V4NC9EH5PN123789', license_plate: 'TX-FLT103', status: 'in_shop', odometer: 87200, customer_id: c1 },
    { unit_number: 'T-201', unit_type: 'truck', make: 'Peterbilt', model: '579', year: 2020, vin: '1XPWD40X1LD123456', license_plate: 'IA-MWH201', status: 'active', odometer: 312000, customer_id: c2 },
    { unit_number: 'T-202', unit_type: 'truck', make: 'Freightliner', model: 'Cascadia', year: 2022, vin: '3AKJHHDR5NS123456', license_plate: 'IA-MWH202', status: 'active', odometer: 156300, customer_id: c2 },
    { unit_number: 'T-203', unit_type: 'truck', make: 'International', model: 'LT', year: 2019, vin: '3HSDZAPR4KN123456', license_plate: 'IA-MWH203', status: 'active', odometer: 421500, customer_id: c2 },
    { unit_number: 'T-301', unit_type: 'truck', make: 'Mack', model: 'Anthem', year: 2021, vin: '1M1AX07Y9MM123456', license_plate: 'TX-GCL301', status: 'active', odometer: 245800, customer_id: customers[2].id },
    { unit_number: 'T-401', unit_type: 'truck', make: 'Freightliner', model: 'Cascadia', year: 2024, vin: '3AKJHHDR8RS123456', license_plate: 'CO-PT401', status: 'active', odometer: 28400, customer_id: customers[3].id },
    { unit_number: 'TR-101', unit_type: 'trailer', make: 'Great Dane', model: 'Champion SE', year: 2021, trailer_type: 'Dry Van', trailer_length: 53, status: 'active', customer_id: c1 },
    { unit_number: 'TR-102', unit_type: 'trailer', make: 'Utility', model: '4000D-X', year: 2020, trailer_type: 'Reefer', trailer_length: 53, status: 'active', customer_id: c2 },
    { unit_number: 'TR-103', unit_type: 'trailer', make: 'Wabash', model: 'DuraPlate', year: 2022, trailer_type: 'Dry Van', trailer_length: 53, status: 'active', customer_id: c2 },
    { unit_number: 'TR-201', unit_type: 'trailer', make: 'Hyundai', model: 'Composite', year: 2023, trailer_type: 'Dry Van', trailer_length: 53, status: 'active', customer_id: customers[2].id },
  ];

  const vehicleRecords = vehicles.map((v) => createEntity('Vehicle', v));

  createEntity('FuelStation', { name: 'Pilot Travel Center #412', brand: 'Pilot', address: '1234 I-80 Exit 42', city: 'Omaha', state: 'NE', diesel_price: 3.899, gasoline_price: 3.459, station_type: 'fuel', status: 'active' });
  createEntity('FuelStation', { name: "Love's Travel Stop #301", brand: "Love's", address: '567 Hwy 35', city: 'Des Moines', state: 'IA', diesel_price: 3.849, gasoline_price: 3.419, station_type: 'fuel', status: 'active' });
  createEntity('FuelStation', { name: 'TA Petro Dallas', brand: 'TA', address: '8800 N Stemmons Fwy', city: 'Dallas', state: 'TX', diesel_price: 3.929, gasoline_price: 3.499, station_type: 'fuel', status: 'active' });
  createEntity('FuelStation', { name: 'Buc-ee\'s #47', brand: 'Buc-ee\'s', address: '2800 I-45', city: 'Madisonville', state: 'TX', diesel_price: 3.779, gasoline_price: 3.359, station_type: 'fuel', status: 'active' });
  createEntity('FuelStation', { name: 'Electrify America — Dallas', brand: 'Electrify America', address: '1200 Commerce St', city: 'Dallas', state: 'TX', station_type: 'ev_charging', ev_level: 'DC Fast', connector_types: ['CCS', 'CHAdeMO'], status: 'active', lat: 32.7767, lng: -96.7970 });
  createEntity('FuelStation', { name: 'Tesla Supercharger — Omaha', brand: 'Tesla', address: '200 S 14th St', city: 'Omaha', state: 'NE', station_type: 'ev_charging', ev_level: 'DC Fast', connector_types: ['Tesla'], status: 'active', lat: 41.2565, lng: -95.9345 });
  createEntity('FuelStation', { name: 'ChargePoint — Des Moines', brand: 'ChargePoint', address: '400 Locust St', city: 'Des Moines', state: 'IA', station_type: 'ev_charging', ev_level: 'Level 2', connector_types: ['J1772'], status: 'active', lat: 41.5868, lng: -93.6250 });

  const workOrders = [
    { wo_number: 'WO-240891', title: 'Brake inspection — steer axle', repair_type: 'Brakes', status: 'open', priority: 'high', vehicle_id: vehicleRecords[2].id, complaint: 'Driver reported soft pedal on descent', labor_hours: 2.5, labor_rate: 85, labor_cost: 212.5, parts_total: 340, total_cost: 552.5, opened_date: dateOnly(-2), due_date: dateOnly(3) },
    { wo_number: 'WO-240877', title: 'PM Service — 125K interval', repair_type: 'Preventive Maintenance', status: 'in_progress', priority: 'medium', vehicle_id: vehicleRecords[0].id, labor_hours: 4, labor_rate: 75, labor_cost: 300, parts_total: 185, total_cost: 485, opened_date: dateOnly(-5) },
    { wo_number: 'WO-240865', title: 'DEF system fault — P20EE', repair_type: 'Engine', status: 'parts_ordered', priority: 'critical', vehicle_id: vehicleRecords[3].id, diagnosis: 'DEF quality sensor failure', labor_hours: 3, labor_rate: 95, labor_cost: 285, parts_total: 620, total_cost: 905, opened_date: dateOnly(-8) },
    { wo_number: 'WO-240850', title: 'Trailer tire replacement (4)', repair_type: 'Tires', status: 'completed', priority: 'medium', vehicle_id: vehicleRecords[9].id, labor_hours: 1.5, labor_rate: 75, labor_cost: 112.5, parts_total: 980, total_cost: 1092.5, opened_date: dateOnly(-14), due_date: dateOnly(-10) },
    { wo_number: 'WO-240842', title: 'A/C not cooling', repair_type: 'HVAC', status: 'open', priority: 'low', vehicle_id: vehicleRecords[4].id, complaint: 'No cold air above 85°F ambient', labor_hours: 2, labor_rate: 75, labor_cost: 150, parts_total: 0, total_cost: 150, opened_date: dateOnly(-1) },
    { wo_number: 'WO-240831', title: 'DOT annual inspection', repair_type: 'Preventive Maintenance', status: 'completed', priority: 'high', vehicle_id: vehicleRecords[1].id, labor_hours: 1, labor_rate: 75, labor_cost: 75, parts_total: 45, total_cost: 120, opened_date: dateOnly(-21) },
    { wo_number: 'WO-240820', title: 'Transmission slip — 5th gear', repair_type: 'Transmission', status: 'awaiting_parts', priority: 'critical', vehicle_id: vehicleRecords[5].id, labor_hours: 8, labor_rate: 110, labor_cost: 880, parts_total: 4200, total_cost: 5080, opened_date: dateOnly(-12) },
    { wo_number: 'WO-240815', title: 'Reefer unit service', repair_type: 'HVAC', status: 'in_progress', priority: 'medium', vehicle_id: vehicleRecords[9].id, labor_hours: 3, labor_rate: 85, labor_cost: 255, parts_total: 120, total_cost: 375, opened_date: dateOnly(-4) },
  ];
  workOrders.forEach((wo) => createEntity('WorkOrder', wo));

  const loads = [
    { load_number: 'LD-88421', origin_city: 'Dallas', origin_state: 'TX', destination_city: 'Atlanta', destination_state: 'GA', status: 'in_transit', rate: 2850, miles: 780, commodity: 'General Freight', pickup_date: dateOnly(-1), delivery_date: dateOnly(1), customer_id: c1 },
    { load_number: 'LD-88422', origin_city: 'Des Moines', origin_state: 'IA', destination_city: 'Chicago', destination_state: 'IL', status: 'delivered', rate: 1200, miles: 320, commodity: 'Food Grade', pickup_date: dateOnly(-4), delivery_date: dateOnly(-3), customer_id: c2 },
    { load_number: 'LD-88423', origin_city: 'Houston', origin_state: 'TX', destination_city: 'Phoenix', destination_state: 'AZ', status: 'booked', rate: 3400, miles: 1175, commodity: 'Building Materials', pickup_date: dateOnly(1), delivery_date: dateOnly(3), customer_id: customers[2].id },
    { load_number: 'LD-88424', origin_city: 'Denver', origin_state: 'CO', destination_city: 'Salt Lake City', destination_state: 'UT', status: 'in_transit', rate: 1650, miles: 520, commodity: 'Retail', pickup_date: dateOnly(-2), delivery_date: dateOnly(0), customer_id: customers[3].id },
    { load_number: 'LD-88425', origin_city: 'Dallas', origin_state: 'TX', destination_city: 'Memphis', destination_state: 'TN', status: 'delivered', rate: 2100, miles: 450, commodity: 'Automotive Parts', pickup_date: dateOnly(-7), delivery_date: dateOnly(-5), customer_id: c1 },
  ];
  loads.forEach((l) => createEntity('Load', l));

  createEntity('Vendor', { name: 'Rush Truck Centers — Dallas', type: 'dealer', phone: '(214) 555-8800', email: 'service@rushtruckdallas.com', city: 'Dallas', state: 'TX', status: 'active', services: 'Full service, warranty, parts' });
  createEntity('Vendor', { name: 'FleetPride — Des Moines', type: 'parts', phone: '(515) 555-7700', email: 'orders@fleetpride-dm.com', city: 'Des Moines', state: 'IA', status: 'active' });
  createEntity('Vendor', { name: 'Commercial Tire Pros', type: 'tires', phone: '(713) 555-6600', city: 'Houston', state: 'TX', status: 'active' });

  [
    { part_number: 'BP-4410', description: 'Brake pad set — steer axle', category: 'Brakes', quantity_on_hand: 12, unit_cost: 89.5, location: 'A-12', reorder_point: 4, compatible_makes: 'Freightliner, Kenworth, Volvo' },
    { part_number: 'OF-3350', description: 'Oil filter — Cummins ISX', category: 'Filters', quantity_on_hand: 24, unit_cost: 18.75, location: 'B-03', reorder_point: 8, compatible_makes: 'Freightliner, Kenworth, Peterbilt', compatible_engines: 'Cummins ISX' },
    { part_number: 'DF-2201', description: 'DEF fluid — 2.5 gal', category: 'Fluids', quantity_on_hand: 36, unit_cost: 12.99, location: 'C-01', reorder_point: 12 },
    { part_number: 'BL-8800', description: 'Serpentine belt', category: 'Engine', quantity_on_hand: 8, unit_cost: 42.0, location: 'B-08', reorder_point: 3, compatible_makes: 'Freightliner, International' },
    { part_number: 'CR-HYD-220', description: 'Crane hydraulic hose kit', category: 'Other', quantity_on_hand: 4, unit_cost: 125, location: 'D-02', reorder_point: 2, accessory_types: 'crane', compatible_brands: 'Auto Crane' },
    { part_number: 'WL-TIP-14', description: 'Welder contact tips (10pk)', category: 'Other', quantity_on_hand: 15, unit_cost: 28.5, location: 'D-04', reorder_point: 5, accessory_types: 'welder', compatible_brands: 'Miller, Lincoln' },
  ].forEach((p) => createEntity('PartInventory', p));

  [
    { vehicle_id: vehicleRecords[0].id, gallons: 142, cost: 553.58, station_name: 'TA Petro Dallas', fuel_type: 'diesel', odometer: 125100, date: dateOnly(-3) },
    { vehicle_id: vehicleRecords[3].id, gallons: 165, cost: 635.25, station_name: "Love's #301", fuel_type: 'diesel', odometer: 311800, date: dateOnly(-2) },
    { vehicle_id: vehicleRecords[6].id, gallons: 128, cost: 486.72, station_name: "Buc-ee's #47", fuel_type: 'diesel', odometer: 245500, date: dateOnly(-1) },
  ].forEach((f) => createEntity('FuelLog', f));

  [
    { invoice_number: 'INV-2026-0142', customer_id: c1, amount: 4850, status: 'paid', due_date: dateOnly(-15), description: 'March fleet management — Lone Star' },
    { invoice_number: 'INV-2026-0143', customer_id: c2, amount: 9200, status: 'sent', due_date: dateOnly(14), description: 'Q1 maintenance program — Midwest Haulers' },
    { invoice_number: 'INV-2026-0144', customer_id: customers[2].id, amount: 3100, status: 'overdue', due_date: dateOnly(-5), description: 'Fuel audit & compliance review' },
    { invoice_number: 'INV-2026-0145', customer_id: customers[3].id, amount: 1500, status: 'draft', due_date: dateOnly(30), description: 'Onboarding — Peak Transport demo period' },
  ].forEach((inv) => createEntity('Invoice', inv));

  [
    { name: 'Robert Kim', email: 'rkim@lonestarfreight.com', message: 'Interested in your fuel optimization program for our 18-unit fleet.', status: 'new', source: 'website' },
    { name: 'Patricia Nguyen', email: 'pnguyen@midwesthaulers.com', message: 'Can you provide a demo of the compliance tracker?', status: 'contacted', source: 'referral' },
    { name: 'Tom Bradley', email: 'tbradley@gmail.com', message: 'Owner-operator with 3 trucks — looking for affordable fleet software.', status: 'new', source: 'website' },
  ].forEach((inq) => createEntity('Inquiry', inq));

  createEntity('MaintenanceSchedule', { vehicle_id: vehicleRecords[0].id, service_type: 'PM-A', interval_miles: 25000, last_service_miles: 100000, next_due_miles: 125000, status: 'due_soon' });
  createEntity('MaintenanceSchedule', { vehicle_id: vehicleRecords[5].id, service_type: 'DOT Annual', interval_months: 12, last_service_date: dateOnly(-400), next_due_date: dateOnly(30), status: 'scheduled' });

  createEntity('VehicleAccessory', {
    accessory_type: 'crane',
    brand: 'Auto Crane',
    model: '5005H',
    serial_number: 'AC-5005-88421',
    install_date: dateOnly(-400),
    warranty_expiry: dateOnly(330),
    vehicle_id: vehicleRecords[0].id,
    customer_id: c1,
    notes: 'Knuckleboom — annual hydraulic inspection required',
  });
  createEntity('VehicleAccessory', {
    accessory_type: 'welder',
    brand: 'Miller',
    model: 'Trailblazer 325',
    serial_number: 'ML-TB325-77201',
    install_date: dateOnly(-180),
    warranty_expiry: dateOnly(545),
    vehicle_id: vehicleRecords[1].id,
    customer_id: c1,
  });

  createEntity('HOSLog', { driver_name: 'Mike Rodriguez', status: 'driving', hours_remaining: 6.5, cycle_remaining: 42, date: dateOnly(0) });
  createEntity('HOSLog', { driver_name: 'Lisa Thompson', status: 'on_duty_not_driving', hours_remaining: 8, cycle_remaining: 38, date: dateOnly(0) });

  createEntity('Message', { subject: 'Welcome to FleetCo Portal', body: 'Your demo account is ready. Explore the dashboard, work orders, and Site Commander AI.', from_user: 'FleetCo Admin', to_role: 'all', read: false, created_date: daysAgo(0) });

  createEntity('Incident', { title: 'Minor fender bender — parking lot', severity: 'low', status: 'closed', vehicle_id: vehicleRecords[1].id, date: dateOnly(-30), description: 'Backing incident at customer dock. No injuries.' });

  const demoYard = createEntity('Yard', {
    name: 'Lone Star Terminal',
    customer_id: c1,
    address: '8800 N Stemmons Fwy',
    city: 'Dallas',
    state: 'TX',
    width_ft: 400,
    length_ft: 300,
    cell_size_ft: 25,
    elements: [
      { id: 'bld-main', type: 'building', label: 'Main Office', col: 10, row: 0, cols: 4, rows: 3, color: '#78716c' },
      { id: 'dock-1', type: 'dock', label: 'Dock 1', col: 0, row: 0, cols: 2, rows: 1, color: '#3b82f6' },
      { id: 'dock-2', type: 'dock', label: 'Dock 2', col: 3, row: 0, cols: 2, rows: 1, color: '#3b82f6' },
      { id: 'gate-in', type: 'gate_in', label: 'Gate In', col: 15, row: 0, cols: 1, rows: 1, color: '#14b8a6' },
      { id: 'park-1', type: 'parking_trailer', label: 'Trailer A1', col: 0, row: 2, cols: 2, rows: 3, color: '#16a34a' },
      { id: 'park-2', type: 'parking', label: 'Spot A2', col: 3, row: 2, cols: 2, rows: 2, color: '#22c55e' },
      { id: 'storage-1', type: 'storage', label: 'Storage Lane 1', col: 0, row: 10, cols: 8, rows: 1, color: '#6366f1' },
    ],
  });
  createEntity('YardPlacement', {
    yard_id: demoYard.id,
    element_id: 'park-1',
    vehicle_id: vehicleRecords[9].id,
    customer_id: c1,
    status: 'occupied',
    checked_in_at: ts,
  });

  console.log('Demo core data seeded:', {
    customers: customers.length,
    vehicles: vehicleRecords.length,
    workOrders: workOrders.length,
    loads: loads.length,
    demoLogins: 'manager@fleetco.com + drivers (passwords from DEMO_DRIVER_PASSWORD / generated secrets)',
  });
}

function entityCount(type) {
  return filterEntities(type).length;
}

/** Populate any entity types that are still empty — for full system testing. */
function seedGapDemoEntities() {
  const customers = listEntities('Customer');
  const vehicles = listEntities('Vehicle');
  const truck = vehicles.find((v) => v.unit_type === 'truck') || vehicles[0];
  const customer = customers[0];
  const driver = findUserByEmail('driver1@fleetco.com');
  const manager = findUserByEmail('manager@fleetco.com');
  const ts = nowIso();

  if (!truck || !customer) {
    console.warn('[seed] Skipping gap entities — need at least one customer and vehicle');
    return;
  }

  console.log('[seed] Filling demo data gaps for system test...');

  if (entityCount('Inspection') === 0) {
    createEntity('Inspection', {
      vehicle_id: truck.id,
      inspection_type: 'Pre-Trip',
      inspection_date: dateOnly(0),
      inspector_name: driver?.full_name || 'Mike Rodriguez',
      driver_id: driver?.id,
      odometer: truck.odometer || 125000,
      status: 'passed',
      defects_found: false,
      defects_corrected: true,
      vehicle_condition_satisfactory: true,
      driver_signature_confirmed: true,
      items_checked: [
        { item: 'Brakes', result: 'ok' },
        { item: 'Tires', result: 'ok' },
        { item: 'Lights', result: 'ok' },
      ],
    });
  }

  if (entityCount('DiagnosticCode') === 0) {
    createEntity('DiagnosticCode', {
      vehicle_id: truck.id,
      code: 'P20EE',
      description: 'DEF quality sensor — intermittent fault',
      severity: 'warning',
      status: 'monitoring',
      scan_date: dateOnly(-1),
      system: 'Engine / Emissions',
    });
    createEntity('DiagnosticCode', {
      vehicle_id: truck.id,
      code: 'C0031',
      description: 'Left front wheel speed sensor',
      severity: 'critical',
      status: 'active',
      scan_date: dateOnly(0),
      system: 'ABS',
    });
  }

  if (entityCount('DeliveryRoute') === 0) {
    const route = createEntity('DeliveryRoute', {
      route_name: 'Dallas Metro — Demo Route A',
      route_date: dateOnly(0),
      status: 'in_progress',
      driver_id: driver?.id,
      vehicle_id: truck.id,
      customer_id: customer.id,
      total_stops: 3,
      completed_stops: 1,
    });
    if (entityCount('DeliveryStop') === 0) {
      [
        { sequence: 1, recipient_name: 'ABC Warehouse', address: '1200 Commerce St', city: 'Dallas', state: 'TX', zip: '75201', status: 'delivered', phone: '(214) 555-0101', lat: 32.7767, lng: -96.7970 },
        { sequence: 2, recipient_name: 'Metro Parts Co', address: '4500 Industrial Blvd', city: 'Irving', state: 'TX', zip: '75061', status: 'pending', phone: '(972) 555-0102', lat: 32.8140, lng: -96.9489 },
        { sequence: 3, recipient_name: 'Southside Distribution', address: '800 E Jefferson Blvd', city: 'Dallas', state: 'TX', zip: '75203', status: 'pending', phone: '(214) 555-0103', lat: 32.7420, lng: -96.7960 },
      ].forEach((stop) => createEntity('DeliveryStop', { ...stop, route_id: route.id }));
    }
  }

  if (entityCount('ServiceTemplate') === 0) {
    createEntity('ServiceTemplate', {
      name: 'PM-A — 25K Mile Service',
      repair_type: 'Preventive Maintenance',
      estimated_labor_hours: 3.5,
      notes: 'Standard oil change, filters, inspection points',
      tasks: [
        { sequence: 1, description: 'Drain oil and replace filter', estimated_minutes: 45 },
        { sequence: 2, description: 'Inspect belts and hoses', estimated_minutes: 30 },
        { sequence: 3, description: 'Grease fittings', estimated_minutes: 60 },
      ],
    });
  }

  if (entityCount('ScreeningRecord') === 0 && driver) {
    createEntity('ScreeningRecord', {
      driver_id: driver.id,
      driver_name: driver.full_name,
      screening_type: 'DOT Drug Test',
      status: 'passed',
      test_date: dateOnly(-90),
      expiry_date: dateOnly(275),
      provider: 'Quest Diagnostics',
    });
  }

  if (entityCount('PayrollRecord') === 0 && driver) {
    createEntity('PayrollRecord', {
      driver_id: driver.id,
      driver_name: driver.full_name,
      pay_period_start: dateOnly(-14),
      pay_period_end: dateOnly(-1),
      gross_pay: 2850,
      deductions: 420,
      net_pay: 2430,
      status: 'paid',
      miles: 3200,
      loads_completed: 8,
    });
  }

  if (entityCount('TimeClockEntry') === 0 && driver) {
    createEntity('TimeClockEntry', {
      user_id: driver.id,
      employee_name: driver.full_name,
      clock_in: daysAgo(0).replace(/T.*/, 'T06:30:00.000Z'),
      clock_out: null,
      status: 'clocked_in',
      notes: 'Pre-trip inspection complete',
    });
  }

  if (entityCount('VehicleDocument') === 0) {
    createEntity('VehicleDocument', {
      vehicle_id: truck.id,
      document_type: 'Registration',
      title: 'TX Registration — 2026',
      expiry_date: dateOnly(180),
      status: 'current',
      file_url: '/uploads/demo-registration.pdf',
    });
    createEntity('VehicleDocument', {
      vehicle_id: truck.id,
      document_type: 'Insurance',
      title: 'Liability Certificate',
      expiry_date: dateOnly(90),
      status: 'current',
      file_url: '/uploads/demo-insurance.pdf',
    });
  }

  if (entityCount('DriverLocation') === 0 && driver) {
    createEntity('DriverLocation', {
      driver_id: driver.id,
      driver_name: driver.full_name,
      vehicle_id: truck.id,
      lat: 32.7767,
      lng: -96.797,
      speed_mph: 62,
      heading: 180,
      timestamp: ts,
      status: 'driving',
    });
  }

  if (entityCount('BarcodeScan') === 0 && driver) {
    createEntity('BarcodeScan', {
      driver_id: driver.id,
      barcode: 'PKG-DEMO-88421',
      scan_type: 'delivery_confirm',
      location: 'Dallas, TX',
      lat: 32.78,
      lng: -96.8,
      timestamp: ts,
      notes: 'Demo delivery scan',
    });
  }

  if (entityCount('Subscription') === 0 && customer) {
    createEntity('Subscription', {
      customer_id: customer.id,
      plan_name: customer.subscription_plan || 'Growth',
      billing_term: 'monthly',
      amount: customer.subscription_amount || 599,
      status: 'active',
      started_at: daysAgo(60),
      next_billing_at: customer.next_payment_due_at || ts,
    });
  }

  if (entityCount('PaymentReminder') === 0 && customer) {
    createEntity('PaymentReminder', {
      customer_id: customer.id,
      customer_name: customer.company_name,
      amount_due: customer.subscription_amount || 599,
      due_date: dateOnly(7),
      status: 'scheduled',
      channel: 'email',
    });
  }

  if (entityCount('UsageFeedback') === 0) {
    createEntity('UsageFeedback', {
      user_email: manager?.email || 'manager@fleetco.com',
      page: '/portal/workorders',
      rating: 5,
      comment: 'Work order flow is smooth — demo feedback entry',
      category: 'feature',
      status: 'new',
    });
  }

  if (entityCount('DomainEmail') === 0) {
    createEntity('DomainEmail', {
      email: 'dispatch@fleetcomanagement.org',
      local_part: 'dispatch',
      display_name: 'FleetCo Dispatch',
      mailbox_type: 'employee',
      status: 'active',
      portal_role: 'fleet_coordinator',
      has_portal_access: true,
      created_by: 'jarell.slack@fleetcomanagement.org',
      provisioned_at: ts,
    });
  }

  if (entityCount('DashcamSession') === 0 && driver) {
    const session = createEntity('DashcamSession', {
      driver_id: driver.id,
      vehicle_id: truck.id,
      mode: 'view_ahead',
      status: 'completed',
      started_at: daysAgo(1),
      ended_at: daysAgo(1),
      frame_count: 2,
      mount_notes: 'Below rearview mirror',
    });
    if (entityCount('DashcamFrame') === 0) {
      createEntity('DashcamFrame', {
        session_id: session.id,
        captured_at: daysAgo(1),
        image_url: '/uploads/demo-dashcam-frame.jpg',
        notes: 'Demo frame — highway view',
      });
    }
  }

  console.log('[seed] Gap fill complete');
}

export function getDemoSeedSummary() {
  const entityTypes = [
    'Customer', 'Vehicle', 'WorkOrder', 'Load', 'Invoice', 'Inspection',
    'DiagnosticCode', 'DeliveryRoute', 'DeliveryStop', 'FuelLog', 'FuelStation',
    'HOSLog', 'Incident', 'Inquiry', 'MaintenanceSchedule', 'Message',
    'PartInventory', 'PayrollRecord', 'ScreeningRecord', 'ServiceTemplate',
    'Subscription', 'UsageFeedback', 'VehicleDocument', 'VehicleAccessory', 'Vendor', 'TimeClockEntry',
    'DriverLocation', 'BarcodeScan', 'DomainEmail', 'PaymentReminder',
    'DashcamSession', 'DashcamFrame', 'Yard', 'YardPlacement',
  ];
  const counts = Object.fromEntries(entityTypes.map((t) => [t, entityCount(t)]));
  return {
    ...counts,
    customers: counts.Customer,
    vehicles: counts.Vehicle,
    workOrders: counts.WorkOrder,
    loads: counts.Load,
    invoices: counts.Invoice,
    seeded: counts.Customer > 0,
  };
}
