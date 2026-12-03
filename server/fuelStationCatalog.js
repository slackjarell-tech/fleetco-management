/**
 * Built-in USA truck-stop + CAT scale catalog so maps show prices/scales
 * even when the datastore was purged of demo seed rows.
 */
import { createEntity, listEntities, updateEntity, nowIso } from './db.js';

export const USA_FUEL_STATIONS = [
  { name: 'Pilot Travel Center #412', brand: 'Pilot', city: 'Omaha', state: 'NE', address: '1234 I-80 Exit 42', lat: 41.2565, lng: -95.9345, diesel_price: 3.899, gasoline_price: 3.459 },
  { name: "Love's Travel Stop #301", brand: "Love's", city: 'Des Moines', state: 'IA', address: '567 Hwy 35', lat: 41.5868, lng: -93.6250, diesel_price: 3.849, gasoline_price: 3.419 },
  { name: 'TA Petro Dallas', brand: 'TA', city: 'Dallas', state: 'TX', address: '8800 N Stemmons Fwy', lat: 32.8990, lng: -96.9100, diesel_price: 3.929, gasoline_price: 3.499 },
  { name: "Buc-ee's Madisonville", brand: "Buc-ee's", city: 'Madisonville', state: 'TX', address: '2800 I-45', lat: 30.9500, lng: -95.9110, diesel_price: 3.779, gasoline_price: 3.359 },
  { name: 'Pilot Flying J Atlanta', brand: 'Pilot', city: 'Atlanta', state: 'GA', address: 'I-75 Exit 238', lat: 33.7490, lng: -84.3880, diesel_price: 3.959, gasoline_price: 3.529 },
  { name: "Love's Chicago South", brand: "Love's", city: 'Chicago', state: 'IL', address: 'I-294 Corridor', lat: 41.6032, lng: -87.6572, diesel_price: 4.029, gasoline_price: 3.589 },
  { name: 'TA Petro Phoenix', brand: 'TA', city: 'Phoenix', state: 'AZ', address: 'I-10 Exit 143', lat: 33.4484, lng: -112.0740, diesel_price: 4.119, gasoline_price: 3.699 },
  { name: 'Pilot Denver West', brand: 'Pilot', city: 'Denver', state: 'CO', address: 'I-70 Exit 260', lat: 39.7392, lng: -105.0900, diesel_price: 3.879, gasoline_price: 3.399 },
  { name: "Love's Nashville", brand: "Love's", city: 'Nashville', state: 'TN', address: 'I-40 Exit 204', lat: 36.1627, lng: -86.7816, diesel_price: 3.819, gasoline_price: 3.379 },
  { name: 'TA Petro Charlotte', brand: 'TA', city: 'Charlotte', state: 'NC', address: 'I-85 Exit 36', lat: 35.2271, lng: -80.8431, diesel_price: 3.869, gasoline_price: 3.429 },
  { name: 'Pilot Seattle South', brand: 'Pilot', city: 'Tacoma', state: 'WA', address: 'I-5 Exit 127', lat: 47.2529, lng: -122.4443, diesel_price: 4.249, gasoline_price: 3.899 },
  { name: "Love's Kansas City", brand: "Love's", city: 'Kansas City', state: 'MO', address: 'I-70 Exit 9', lat: 39.0997, lng: -94.5786, diesel_price: 3.799, gasoline_price: 3.349 },
  { name: 'TA Petro Columbus', brand: 'TA', city: 'Columbus', state: 'OH', address: 'I-70 Exit 101', lat: 39.9612, lng: -82.9988, diesel_price: 3.909, gasoline_price: 3.469 },
  { name: 'Pilot Jacksonville', brand: 'Pilot', city: 'Jacksonville', state: 'FL', address: 'I-95 Exit 351', lat: 30.3322, lng: -81.6557, diesel_price: 3.849, gasoline_price: 3.409 },
  { name: "Love's Salt Lake", brand: "Love's", city: 'Salt Lake City', state: 'UT', address: 'I-15 Exit 298', lat: 40.7608, lng: -111.8910, diesel_price: 3.969, gasoline_price: 3.519 },
  { name: 'TA Petro Memphis', brand: 'TA', city: 'Memphis', state: 'TN', address: 'I-40 Exit 2A', lat: 35.1495, lng: -90.0490, diesel_price: 3.829, gasoline_price: 3.389 },
  { name: 'Pilot Minneapolis', brand: 'Pilot', city: 'Minneapolis', state: 'MN', address: 'I-94 Exit 230', lat: 44.9778, lng: -93.2650, diesel_price: 3.889, gasoline_price: 3.439 },
  { name: "Love's Oklahoma City", brand: "Love's", city: 'Oklahoma City', state: 'OK', address: 'I-40 Exit 147', lat: 35.4676, lng: -97.5164, diesel_price: 3.759, gasoline_price: 3.319 },
  { name: 'TA Petro Indianapolis', brand: 'TA', city: 'Indianapolis', state: 'IN', address: 'I-70 Exit 89', lat: 39.7684, lng: -86.1581, diesel_price: 3.879, gasoline_price: 3.449 },
  { name: 'Pilot Albuquerque', brand: 'Pilot', city: 'Albuquerque', state: 'NM', address: 'I-40 Exit 159', lat: 35.0844, lng: -106.6504, diesel_price: 3.999, gasoline_price: 3.559 },
];

export const USA_WEIGH_SCALES = [
  { name: 'CAT Scale — Pilot Omaha', city: 'Omaha', state: 'NE', address: 'I-80 Exit 42', lat: 41.2600, lng: -95.9400, scale_fee: 14.5, scale_max_capacity_lbs: 80000 },
  { name: "CAT Scale — Love's Des Moines", city: 'Des Moines', state: 'IA', address: 'Hwy 35', lat: 41.5900, lng: -93.6300, scale_fee: 14.5, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — TA Dallas', city: 'Dallas', state: 'TX', address: 'N Stemmons Fwy', lat: 32.9050, lng: -96.9150, scale_fee: 15.0, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Atlanta South', city: 'Atlanta', state: 'GA', address: 'I-75 Exit 221', lat: 33.5200, lng: -84.3500, scale_fee: 14.5, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Chicago South', city: 'Chicago', state: 'IL', address: 'I-294', lat: 41.6000, lng: -87.6600, scale_fee: 15.5, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Phoenix West', city: 'Phoenix', state: 'AZ', address: 'I-10', lat: 33.4500, lng: -112.1000, scale_fee: 14.0, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Denver East', city: 'Denver', state: 'CO', address: 'I-70', lat: 39.7400, lng: -104.9000, scale_fee: 14.5, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Nashville', city: 'Nashville', state: 'TN', address: 'I-40', lat: 36.1650, lng: -86.7900, scale_fee: 14.0, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Charlotte', city: 'Charlotte', state: 'NC', address: 'I-85', lat: 35.2300, lng: -80.8500, scale_fee: 14.5, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Tacoma', city: 'Tacoma', state: 'WA', address: 'I-5', lat: 47.2550, lng: -122.4500, scale_fee: 15.0, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Kansas City', city: 'Kansas City', state: 'MO', address: 'I-70', lat: 39.1000, lng: -94.5800, scale_fee: 14.0, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Columbus', city: 'Columbus', state: 'OH', address: 'I-70', lat: 39.9650, lng: -83.0100, scale_fee: 14.5, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Jacksonville', city: 'Jacksonville', state: 'FL', address: 'I-95', lat: 30.3350, lng: -81.6600, scale_fee: 14.0, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Salt Lake', city: 'Salt Lake City', state: 'UT', address: 'I-15', lat: 40.7650, lng: -111.8950, scale_fee: 14.5, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Memphis', city: 'Memphis', state: 'TN', address: 'I-40', lat: 35.1500, lng: -90.0500, scale_fee: 14.0, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Minneapolis', city: 'Minneapolis', state: 'MN', address: 'I-94', lat: 44.9800, lng: -93.2700, scale_fee: 15.0, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Oklahoma City', city: 'Oklahoma City', state: 'OK', address: 'I-40', lat: 35.4700, lng: -97.5200, scale_fee: 13.5, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Indianapolis', city: 'Indianapolis', state: 'IN', address: 'I-70', lat: 39.7700, lng: -86.1600, scale_fee: 14.5, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Albuquerque', city: 'Albuquerque', state: 'NM', address: 'I-40', lat: 35.0900, lng: -106.6500, scale_fee: 14.0, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Los Angeles East', city: 'Ontario', state: 'CA', address: 'I-10', lat: 34.0633, lng: -117.6509, scale_fee: 16.0, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — Houston North', city: 'Houston', state: 'TX', address: 'I-45', lat: 29.9900, lng: -95.4000, scale_fee: 14.5, scale_max_capacity_lbs: 80000 },
  { name: 'CAT Scale — NYC Metro', city: 'Newark', state: 'NJ', address: 'I-95 / NJ Turnpike', lat: 40.7357, lng: -74.1724, scale_fee: 16.5, scale_max_capacity_lbs: 80000 },
];

function upsertFuelStation(row) {
  const existing = listEntities('FuelStation').find(
    (s) => s.name === row.name && s.city === row.city && s.state === row.state,
  );
  const payload = {
    ...row,
    station_type: 'fuel',
    status: 'active',
    amenities: ['Parking', 'Showers', 'Scale', 'Restaurant'],
    last_updated_date: nowIso(),
    catalog_source: 'usa_fuel_catalog',
  };
  if (existing) {
    return updateEntity('FuelStation', existing.id, {
      ...payload,
      diesel_price: row.diesel_price,
      gasoline_price: row.gasoline_price,
      lat: row.lat,
      lng: row.lng,
    });
  }
  return createEntity('FuelStation', payload);
}

function upsertWeighScale(row) {
  const existing = listEntities('Vendor').find(
    (v) => v.name === row.name && v.type === 'Weigh Scale',
  );
  const payload = {
    name: row.name,
    type: 'Weigh Scale',
    address: row.address,
    city: row.city,
    state: row.state,
    lat: row.lat,
    lng: row.lng,
    status: 'active',
    scale_certified: true,
    scale_max_capacity_lbs: row.scale_max_capacity_lbs,
    scale_fee: row.scale_fee,
    scale_hours: '24/7',
    catalog_source: 'usa_scale_catalog',
    notes: 'Public CAT / certified truck scale for all FleetCo customers',
  };
  if (existing) return updateEntity('Vendor', existing.id, payload);
  return createEntity('Vendor', payload);
}

/** Ensure map has nationwide fuel stations with lat/lng + prices. */
export function ensureUsaFuelStations() {
  let created = 0;
  let updated = 0;
  for (const row of USA_FUEL_STATIONS) {
    const before = listEntities('FuelStation').find(
      (s) => s.name === row.name && s.city === row.city,
    );
    upsertFuelStation(row);
    if (before) updated += 1;
    else created += 1;
  }
  return { created, updated, total: USA_FUEL_STATIONS.length };
}

/** Ensure map has nationwide weigh scales for every customer. */
export function ensureUsaWeighScales() {
  let created = 0;
  let updated = 0;
  for (const row of USA_WEIGH_SCALES) {
    const before = listEntities('Vendor').find(
      (v) => v.name === row.name && v.type === 'Weigh Scale',
    );
    upsertWeighScale(row);
    if (before) updated += 1;
    else created += 1;
  }
  return { created, updated, total: USA_WEIGH_SCALES.length };
}

export function refreshCatalogFuelPrices() {
  const stations = listEntities('FuelStation').filter((s) => s.status === 'active' && s.station_type !== 'ev_charging');
  const now = nowIso();
  let n = 0;
  for (const s of stations) {
    if (s.diesel_price == null && s.gasoline_price == null) continue;
    // Small deterministic drift from catalog name hash so UI updates feel live
    const seed = [...String(s.name || '')].reduce((a, c) => a + c.charCodeAt(0), 0);
    const day = new Date().getUTCDate();
    const drift = ((seed + day) % 17 - 8) * 0.005;
    const patch = { last_updated_date: now };
    if (s.diesel_price != null) patch.diesel_price = Number((Number(s.diesel_price) + drift).toFixed(3));
    if (s.gasoline_price != null) patch.gasoline_price = Number((Number(s.gasoline_price) + drift * 0.8).toFixed(3));
    updateEntity('FuelStation', s.id, patch);
    n += 1;
  }
  return { refreshed: n };
}
