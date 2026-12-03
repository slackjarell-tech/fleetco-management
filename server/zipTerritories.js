/**
 * Build company map territories from US ZIP codes.
 * Customers and FleetCo staff name the territory; ZIPs define the area.
 */
import {
  createEntity,
  updateEntity,
  getEntity,
  listEntities,
  nowIso,
} from './db.js';
import { isInternalRole } from './entityScope.js';
import { isCustomerPortalUserRecord } from './customerRoles.js';

const USER_AGENT = 'FleetCoDriver/1.0 (fleetcomanagement.org; zip-territories)';
const MIN_INTERVAL_MS = 1100;
let lastRequestAt = 0;

async function throttle() {
  const elapsed = Date.now() - lastRequestAt;
  if (elapsed < MIN_INTERVAL_MS) {
    await new Promise((r) => setTimeout(r, MIN_INTERVAL_MS - elapsed));
  }
  lastRequestAt = Date.now();
}

/** Normalize free-text ZIP input into unique 5-digit US ZIP codes. */
export function parseZipCodes(input) {
  const raw = Array.isArray(input)
    ? input.join(' ')
    : String(input || '');
  const matches = raw.match(/\b\d{5}\b/g) || [];
  const seen = new Set();
  const zips = [];
  for (const z of matches) {
    if (seen.has(z)) continue;
    seen.add(z);
    zips.push(z);
  }
  return zips;
}

async function lookupZip(zip) {
  await throttle();
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.searchParams.set('postalcode', zip);
  url.searchParams.set('country', 'United States');
  url.searchParams.set('format', 'json');
  url.searchParams.set('limit', '1');
  url.searchParams.set('addressdetails', '1');
  url.searchParams.set('polygon_geojson', '1');

  const res = await fetch(url.toString(), {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const hit = data?.[0];
  if (!hit) return null;

  const lat = parseFloat(hit.lat);
  const lng = parseFloat(hit.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  let polygon = null;
  const geo = hit.geojson;
  if (geo?.type === 'Polygon' && Array.isArray(geo.coordinates?.[0])) {
    // GeoJSON is [lng, lat] — convert to [lat, lng] for Leaflet
    polygon = geo.coordinates[0].map(([lon, la]) => [la, lon]);
  } else if (geo?.type === 'MultiPolygon' && Array.isArray(geo.coordinates?.[0]?.[0])) {
    polygon = geo.coordinates[0][0].map(([lon, la]) => [la, lon]);
  } else if (Array.isArray(hit.boundingbox) && hit.boundingbox.length === 4) {
    const [south, north, west, east] = hit.boundingbox.map(Number);
    if ([south, north, west, east].every(Number.isFinite)) {
      polygon = [
        [south, west],
        [south, east],
        [north, east],
        [north, west],
        [south, west],
      ];
    }
  }

  if (!polygon) {
    // ~3 mile box around centroid as a fallback outline
    const d = 0.045;
    polygon = [
      [lat - d, lng - d],
      [lat - d, lng + d],
      [lat + d, lng + d],
      [lat + d, lng - d],
      [lat - d, lng - d],
    ];
  }

  return {
    zip,
    lat,
    lng,
    display_name: hit.display_name || `ZIP ${zip}`,
    polygon,
  };
}

/** Monotone-chain convex hull for [lat, lng] points. */
function convexHull(points) {
  const pts = [...points]
    .filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]))
    .sort((a, b) => (a[1] === b[1] ? a[0] - b[0] : a[1] - b[1]));
  if (pts.length <= 2) return pts;

  const cross = (o, a, b) => (a[1] - o[1]) * (b[0] - o[0]) - (a[0] - o[0]) * (b[1] - o[1]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i -= 1) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  const hull = lower.concat(upper);
  if (hull.length && (hull[0][0] !== hull[hull.length - 1][0] || hull[0][1] !== hull[hull.length - 1][1])) {
    hull.push(hull[0]);
  }
  return hull;
}

export async function resolveZipTerritoryShape(zipCodes) {
  const zips = parseZipCodes(zipCodes);
  if (!zips.length) {
    throw new Error('Enter at least one valid 5-digit ZIP code.');
  }
  if (zips.length > 40) {
    throw new Error('Please keep a territory to 40 ZIP codes or fewer.');
  }

  const zipPoints = [];
  const allRingPoints = [];
  const missing = [];

  for (const zip of zips) {
    try {
      const hit = await lookupZip(zip);
      if (!hit) {
        missing.push(zip);
        continue;
      }
      zipPoints.push({
        zip: hit.zip,
        lat: hit.lat,
        lng: hit.lng,
        display_name: hit.display_name,
      });
      for (const pt of hit.polygon || []) allRingPoints.push(pt);
    } catch {
      missing.push(zip);
    }
  }

  if (!zipPoints.length) {
    throw new Error(
      missing.length
        ? `Could not map ZIP(s): ${missing.join(', ')}`
        : 'Could not resolve any ZIP codes on the map.',
    );
  }

  let polygon;
  if (zipPoints.length === 1 && allRingPoints.length >= 3) {
    polygon = allRingPoints;
  } else {
    polygon = convexHull(allRingPoints.length >= 3 ? allRingPoints : zipPoints.map((p) => [p.lat, p.lng]));
  }

  if (!polygon || polygon.length < 3) {
    const p = zipPoints[0];
    const d = 0.045;
    polygon = [
      [p.lat - d, p.lng - d],
      [p.lat - d, p.lng + d],
      [p.lat + d, p.lng + d],
      [p.lat + d, p.lng - d],
      [p.lat - d, p.lng - d],
    ];
  }

  return {
    zip_codes: zipPoints.map((p) => p.zip),
    zip_points: zipPoints,
    polygon,
    missing_zips: missing,
  };
}

function assertCanManageTerritory(user, customerId) {
  if (!user) throw new Error('Sign in required');
  if (isInternalRole(user.role)) {
    if (!customerId) throw new Error('Select a company for this territory.');
    return customerId;
  }
  if (isCustomerPortalUserRecord(user)) {
    if (!user.customer_id) throw new Error('Your account is not linked to a company.');
    if (customerId && customerId !== user.customer_id) {
      throw new Error('You can only create territories for your own company.');
    }
    return user.customer_id;
  }
  throw new Error('Not allowed to manage territories.');
}

const COLORS = ['#f59e0b', '#3b82f6', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'];

export async function createZipTerritory(body, user) {
  const name = String(body?.name || '').trim();
  if (!name) throw new Error('Give this territory a name.');

  const customerId = assertCanManageTerritory(user, body?.customer_id || user?.customer_id);
  const shape = await resolveZipTerritoryShape(body?.zip_codes || body?.zips || body?.zip_text);

  const existing = listEntities('CustomerGeoZone').filter((z) => z.customer_id === customerId);
  const color = body?.color || COLORS[existing.length % COLORS.length];

  const created = createEntity('CustomerGeoZone', {
    name,
    customer_id: customerId,
    zip_codes: shape.zip_codes,
    zip_points: shape.zip_points,
    polygon: shape.polygon,
    source: 'zip_codes',
    color,
    status: 'active',
    created_by: user.email,
    updated_at: nowIso(),
  });

  return {
    ok: true,
    zone: created,
    missing_zips: shape.missing_zips,
    message: shape.missing_zips.length
      ? `Territory saved. Could not map: ${shape.missing_zips.join(', ')}`
      : `Territory “${name}” created from ${shape.zip_codes.length} ZIP code(s).`,
  };
}

export async function updateZipTerritory(body, user) {
  const id = body?.id;
  if (!id) throw new Error('Territory id required');
  const existing = getEntity('CustomerGeoZone', id);
  if (!existing) throw new Error('Territory not found');

  const customerId = assertCanManageTerritory(user, existing.customer_id);
  if (existing.customer_id !== customerId && !isInternalRole(user.role)) {
    throw new Error('Not allowed to edit this territory.');
  }

  const patch = { updated_at: nowIso() };
  if (body?.name != null) {
    const name = String(body.name).trim();
    if (!name) throw new Error('Territory name cannot be empty.');
    patch.name = name;
  }

  if (body?.zip_codes != null || body?.zips != null || body?.zip_text != null) {
    const shape = await resolveZipTerritoryShape(body.zip_codes || body.zips || body.zip_text);
    patch.zip_codes = shape.zip_codes;
    patch.zip_points = shape.zip_points;
    patch.polygon = shape.polygon;
    patch.source = 'zip_codes';
    patch.missing_zips = shape.missing_zips;
  }

  const updated = updateEntity('CustomerGeoZone', id, patch);
  return {
    ok: true,
    zone: updated,
    missing_zips: patch.missing_zips || [],
    message: 'Territory updated.',
  };
}
