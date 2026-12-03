/**
 * Fleet cost, profit, and logistics metrics from FleetCo cost framework.
 * Pure helpers — no UI. Used by Fleet P&L, TCO, Reports, and dashboards.
 */

export const DEFAULT_LABOR_BURDEN = 1.18; // ~18% payroll tax / WC / benefits
export const DEFAULT_MAINT_RESERVE_CPM = 0.17; // industry mid: PM + tires + overhaul
export const HEALTHY_BENCHMARKS = {
  operatingRatio: { min: 0.85, max: 0.93 },
  deadheadRatio: { otr: 0.1, regional: 0.15 },
  fuelPctOfRevenue: { min: 0.2, max: 0.28 },
  maintenanceCpm: { min: 0.15, max: 0.25 },
  fleetUtilization: 0.85,
};

function n(v) {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
}

/** Linehaul + fuel surcharge + accessorials (detention, lumper, TONU, etc.). */
export function loadGrossRevenue(load) {
  return (
    n(load?.rate)
    + n(load?.fuel_surcharge ?? load?.fsc)
    + n(load?.accessorial_total)
    + n(load?.detention_pay)
    + n(load?.lumper_pay)
  );
}

/** Loaded miles for a load (explicit loaded_miles, else miles). */
export function loadLoadedMiles(load) {
  if (load?.loaded_miles != null && load.loaded_miles !== '') return Math.max(0, n(load.loaded_miles));
  return Math.max(0, n(load?.miles));
}

/** Empty / deadhead miles for a load. */
export function loadDeadheadMiles(load) {
  return Math.max(0, n(load?.deadhead_miles ?? load?.empty_miles));
}

export function loadTotalMiles(load) {
  return loadLoadedMiles(load) + loadDeadheadMiles(load);
}

export function sumLoadMiles(loads = []) {
  return loads.reduce(
    (acc, l) => {
      acc.loaded += loadLoadedMiles(l);
      acc.deadhead += loadDeadheadMiles(l);
      acc.total += loadTotalMiles(l);
      acc.revenue += loadGrossRevenue(l);
      return acc;
    },
    { loaded: 0, deadhead: 0, total: 0, revenue: 0 },
  );
}

export function fuelEntryCost(f) {
  const explicit = n(f?.total_cost ?? f?.cost);
  if (explicit > 0) return explicit;
  const gallons = n(f?.gallons);
  const ppg = n(f?.price_per_gallon);
  if (gallons > 0 && ppg > 0) return gallons * ppg;
  return 0;
}

export function fuelTotals(fuelLogs = []) {
  return fuelLogs.reduce(
    (acc, f) => {
      const gallons = n(f.gallons);
      const cost = fuelEntryCost(f);
      acc.gallons += gallons;
      acc.cost += cost;
      if (n(f.price_per_gallon) > 0 && gallons > 0) {
        acc.weightedPrice += n(f.price_per_gallon) * gallons;
        acc.priceGallons += gallons;
      }
      return acc;
    },
    { gallons: 0, cost: 0, weightedPrice: 0, priceGallons: 0 },
  );
}

export function actualMpg(totalMiles, totalGallons) {
  if (!totalGallons || totalGallons <= 0) return null;
  return totalMiles / totalGallons;
}

export function fuelCostPerMile(dieselPricePerGallon, mpg) {
  if (!mpg || mpg <= 0) return null;
  return n(dieselPricePerGallon) / mpg;
}

export function tripFuelCost(totalMiles, mpg, dieselPricePerGallon) {
  if (!mpg || mpg <= 0) return null;
  return (n(totalMiles) / mpg) * n(dieselPricePerGallon);
}

export function netFuelCost(totalFuelSpend, fuelSurchargeCollected) {
  return n(totalFuelSpend) - n(fuelSurchargeCollected);
}

/** FSC rate per mile from DOE diesel vs peg price at standard MPG (default 6.0). */
export function fuelSurchargeRatePerMile(currentDiesel, basePeg, standardMpg = 6) {
  if (!standardMpg) return null;
  return (n(currentDiesel) - n(basePeg)) / standardMpg;
}

export function burdenedLabor(grossPay, burdenMultiplier = DEFAULT_LABOR_BURDEN) {
  return n(grossPay) * n(burdenMultiplier || DEFAULT_LABOR_BURDEN);
}

export function laborCostPerMile(totalBurdenedLabor, totalMiles) {
  if (!totalMiles || totalMiles <= 0) return null;
  return n(totalBurdenedLabor) / totalMiles;
}

export function costPerMile(totalCost, totalMiles) {
  if (!totalMiles || totalMiles <= 0) return null;
  return n(totalCost) / totalMiles;
}

export function deadheadPercentage(deadheadMiles, totalMiles) {
  if (!totalMiles || totalMiles <= 0) return null;
  return (n(deadheadMiles) / totalMiles) * 100;
}

export function breakEvenLoadedRatePerMile(trueCpm, deadheadPctAsDecimal) {
  const denom = 1 - n(deadheadPctAsDecimal);
  if (denom <= 0 || trueCpm == null) return null;
  return trueCpm / denom;
}

export function targetLoadedRatePerMile(breakEvenRate, targetProfitMarginAsDecimal) {
  const denom = 1 - n(targetProfitMarginAsDecimal);
  if (denom <= 0 || breakEvenRate == null) return null;
  return breakEvenRate / denom;
}

export function netProfit(grossRevenue, totalCost) {
  return n(grossRevenue) - n(totalCost);
}

export function profitMarginPct(profit, grossRevenue) {
  if (!grossRevenue || grossRevenue <= 0) return null;
  return (n(profit) / grossRevenue) * 100;
}

export function operatingRatio(totalCost, grossRevenue) {
  if (!grossRevenue || grossRevenue <= 0) return null;
  return n(totalCost) / grossRevenue;
}

export function fuelPctOfRevenue(netFuel, grossRevenue) {
  if (!grossRevenue || grossRevenue <= 0) return null;
  return n(netFuel) / grossRevenue;
}

export function maintenanceCpm(maintAndTireCost, totalMiles) {
  return costPerMile(maintAndTireCost, totalMiles);
}

export function fleetUtilization(activeLoadDays, availableTruckDays) {
  if (!availableTruckDays || availableTruckDays <= 0) return null;
  return n(activeLoadDays) / availableTruckDays;
}

export function revenuePerTruckPerWeek(weeklyGrossRevenue, activeTrucks) {
  if (!activeTrucks || activeTrucks <= 0) return null;
  return n(weeklyGrossRevenue) / activeTrucks;
}

export function monthlyDepreciation(purchasePrice, salvageValue, usefulLifeMonths) {
  const life = n(usefulLifeMonths);
  if (life <= 0) return null;
  return (n(purchasePrice) - n(salvageValue)) / life;
}

export function maintenanceReserve(totalMiles, reserveCpm = DEFAULT_MAINT_RESERVE_CPM) {
  return n(totalMiles) * n(reserveCpm);
}

export function factoringExpense(invoiceFaceValue, factoringRate) {
  return n(invoiceFaceValue) * n(factoringRate);
}

export function brokerageGrossMargin(customerRate, carrierBuyRate) {
  const customer = n(customerRate);
  const buy = n(carrierBuyRate);
  const dollars = customer - buy;
  return {
    dollars,
    pct: customer > 0 ? (dollars / customer) * 100 : null,
  };
}

/**
 * Build unit-level P&L row from operational entities (PDF monthly framework).
 */
export function buildUnitCostRow({
  vehicle,
  loads = [],
  fuelLogs = [],
  workOrders = [],
  payrollRecords = [],
  laborBurden = DEFAULT_LABOR_BURDEN,
  includeMaintReserve = false,
  maintReserveCpm = DEFAULT_MAINT_RESERVE_CPM,
}) {
  const delivered = loads.filter((l) => l.status === 'delivered');
  const miles = sumLoadMiles(delivered);
  const fuel = fuelTotals(fuelLogs);
  const repairCost = workOrders
    .filter((w) => w.status === 'completed')
    .reduce((s, w) => s + n(w.total_cost), 0);
  // Prefer payroll tied to this unit; else payroll for drivers who ran delivered loads on it.
  const driverIds = new Set(
    delivered.map((l) => l.assigned_driver_id).filter(Boolean),
  );
  const scopedPayroll = payrollRecords.filter((p) => {
    if (p.vehicle_id) return p.vehicle_id === vehicle?.id;
    if (p.driver_id) return driverIds.has(p.driver_id);
    return false;
  });
  const grossLabor = scopedPayroll.reduce(
    (s, p) => s + n(p.gross_pay ?? p.net_pay),
    0,
  );
  const labor = burdenedLabor(grossLabor, laborBurden);
  const fscCollected = delivered.reduce(
    (s, l) => s + n(l.fuel_surcharge ?? l.fsc),
    0,
  );
  const variableOther = repairCost + (includeMaintReserve ? maintenanceReserve(miles.total, maintReserveCpm) : 0);
  const variableCosts = fuel.cost + variableOther;
  // Fixed costs: optional vehicle-level fields when present
  const fixedCosts =
    n(vehicle?.monthly_payment)
    + n(vehicle?.monthly_insurance)
    + n(vehicle?.monthly_permits)
    + n(vehicle?.monthly_parking)
    + n(vehicle?.monthly_software);
  const totalCost = fixedCosts + variableCosts + labor;
  const revenue = miles.revenue;
  const profit = netProfit(revenue, totalCost);
  const mpg = actualMilesMpg(miles.total, fuel.gallons, fuelLogs);
  const avgDiesel = fuel.priceGallons > 0 ? fuel.weightedPrice / fuel.priceGallons : null;
  const trueCpm = costPerMile(totalCost, miles.total);
  const deadheadPct = deadheadPercentage(miles.deadhead, miles.total);
  const deadheadDecimal = deadheadPct != null ? deadheadPct / 100 : 0;

  return {
    vehicle,
    revenue,
    linehaul: delivered.reduce((s, l) => s + n(l.rate), 0),
    fuelSurcharge: fscCollected,
    accessorials: delivered.reduce(
      (s, l) => s + n(l.accessorial_total) + n(l.detention_pay) + n(l.lumper_pay),
      0,
    ),
    fixedCosts,
    fuelCost: fuel.cost,
    netFuelCost: netFuelCost(fuel.cost, fscCollected),
    repairCost,
    laborCost: labor,
    variableCosts,
    totalCost,
    profit,
    marginPct: profitMarginPct(profit, revenue),
    operatingRatio: operatingRatio(totalCost, revenue),
    milesLoaded: miles.loaded,
    milesDeadhead: miles.deadhead,
    milesTotal: miles.total,
    deadheadPct,
    rpmAllMiles: miles.total > 0 ? revenue / miles.total : null,
    rpmLoaded: miles.loaded > 0 ? revenue / miles.loaded : null,
    cpm: trueCpm,
    fuelCpm: costPerMile(fuel.cost, miles.total),
    repairCpm: costPerMile(repairCost, miles.total),
    laborCpm: laborCostPerMile(labor, miles.total),
    breakEvenLoadedRpm: breakEvenLoadedRatePerMile(trueCpm, deadheadDecimal),
    mpg,
    avgDieselPrice: avgDiesel,
    fuelPctOfRevenue: fuelPctOfRevenue(netFuelCost(fuel.cost, fscCollected), revenue),
    loadCount: delivered.length,
    gallons: fuel.gallons,
  };
}

function actualMilesMpg(totalMiles, gallons, fuelLogs) {
  if (gallons > 0 && totalMiles > 0) return actualMpg(totalMiles, gallons);
  // Fallback: odometer deltas on fuel logs
  const withOdo = [...fuelLogs]
    .filter((f) => f.odometer_reading != null && f.odometer_reading !== '')
    .sort((a, b) => new Date(a.date || 0) - new Date(b.date || 0));
  if (withOdo.length < 2 || gallons <= 0) return null;
  const miles = n(withOdo[withOdo.length - 1].odometer_reading) - n(withOdo[0].odometer_reading);
  if (miles <= 0) return null;
  return actualMpg(miles, gallons);
}

/**
 * Fleet-wide master KPI dashboard (PDF §7).
 */
export function buildFleetCostKpis(unitRows = [], { activeTrucks, availableTruckDays, activeLoadDays } = {}) {
  const revenue = unitRows.reduce((s, r) => s + n(r.revenue), 0);
  const totalCost = unitRows.reduce((s, r) => s + n(r.totalCost), 0);
  const fuelCost = unitRows.reduce((s, r) => s + n(r.fuelCost), 0);
  const netFuel = unitRows.reduce((s, r) => s + n(r.netFuelCost), 0);
  const repair = unitRows.reduce((s, r) => s + n(r.repairCost), 0);
  const labor = unitRows.reduce((s, r) => s + n(r.laborCost), 0);
  const milesTotal = unitRows.reduce((s, r) => s + n(r.milesTotal), 0);
  const milesDeadhead = unitRows.reduce((s, r) => s + n(r.milesDeadhead), 0);
  const milesLoaded = unitRows.reduce((s, r) => s + n(r.milesLoaded), 0);
  const profit = netProfit(revenue, totalCost);
  const trueCpm = costPerMile(totalCost, milesTotal);
  const deadheadPct = deadheadPercentage(milesDeadhead, milesTotal);
  const or = operatingRatio(totalCost, revenue);

  return {
    grossRevenue: revenue,
    totalCost,
    fixedCosts: unitRows.reduce((s, r) => s + n(r.fixedCosts), 0),
    variableCosts: unitRows.reduce((s, r) => s + n(r.variableCosts), 0),
    laborCost: labor,
    fuelCost,
    netFuelCost: netFuel,
    repairCost: repair,
    netProfit: profit,
    profitMarginPct: profitMarginPct(profit, revenue),
    operatingRatio: or,
    operatingRatioPct: or != null ? or * 100 : null,
    deadheadRatioPct: deadheadPct,
    fuelPctOfRevenue: fuelPctOfRevenue(netFuel, revenue),
    fuelPctOfRevenuePct: (() => {
      const p = fuelPctOfRevenue(netFuel, revenue);
      return p != null ? p * 100 : null;
    })(),
    maintenanceCpm: maintenanceCpm(repair, milesTotal),
    trueCostPerMile: trueCpm,
    breakEvenLoadedRpm: breakEvenLoadedRatePerMile(
      trueCpm,
      deadheadPct != null ? deadheadPct / 100 : 0,
    ),
    milesTotal,
    milesLoaded,
    milesDeadhead,
    fleetUtilization: fleetUtilization(activeLoadDays, availableTruckDays),
    revenuePerTruckPerWeek: revenuePerTruckPerWeek(revenue / 4.345, activeTrucks || unitRows.length),
    unitCount: unitRows.length,
    benchmarks: HEALTHY_BENCHMARKS,
  };
}

/**
 * Aggregate customer-scoped cost metrics for portal + staff views.
 */
export function buildCustomerCostSnapshot({
  customerId,
  vehicles = [],
  loads = [],
  fuelLogs = [],
  workOrders = [],
  payrollRecords = [],
}) {
  const vIds = new Set(
    vehicles
      .filter((v) => v.customer_id === customerId || v.assigned_customer_id === customerId)
      .map((v) => v.id),
  );
  const scopedVehicles = vehicles.filter((v) => vIds.has(v.id));
  const scopedLoads = loads.filter(
    (l) => l.customer_id === customerId || vIds.has(l.assigned_vehicle_id),
  );
  const scopedFuel = fuelLogs.filter((f) => vIds.has(f.vehicle_id));
  const scopedWo = workOrders.filter((w) => vIds.has(w.vehicle_id));
  const scopedPayroll = payrollRecords.filter(
    (p) => p.customer_id === customerId || !p.customer_id,
  );

  const rows = scopedVehicles.map((vehicle) =>
    buildUnitCostRow({
      vehicle,
      loads: scopedLoads.filter((l) => l.assigned_vehicle_id === vehicle.id),
      fuelLogs: scopedFuel.filter((f) => f.vehicle_id === vehicle.id),
      workOrders: scopedWo.filter((w) => w.vehicle_id === vehicle.id),
      // buildUnitCostRow allocates by vehicle_id or drivers who ran delivered loads
      payrollRecords: scopedPayroll,
    }),
  );

  return {
    customerId,
    units: rows,
    kpis: buildFleetCostKpis(rows, { activeTrucks: rows.length }),
  };
}
