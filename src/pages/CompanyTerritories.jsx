import React, { useEffect, useMemo, useState } from 'react';
import { api } from '@/api/apiClient';
import { MapContainer, TileLayer, Polygon, CircleMarker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MapPin, Plus, Trash2, Save, X, Pencil } from 'lucide-react';
import { isInternalRole, isCustomerPortalUser } from '@/lib/roles';
import L from 'leaflet';

function FitTerritory({ zones }) {
  const map = useMap();
  useEffect(() => {
    const pts = [];
    for (const z of zones || []) {
      for (const p of z.polygon || []) {
        const lat = Array.isArray(p) ? p[0] : p.lat;
        const lng = Array.isArray(p) ? p[1] : p.lng;
        if (Number.isFinite(lat) && Number.isFinite(lng)) pts.push([lat, lng]);
      }
      for (const zp of z.zip_points || []) {
        if (Number.isFinite(zp.lat) && Number.isFinite(zp.lng)) pts.push([zp.lat, zp.lng]);
      }
    }
    if (pts.length >= 2) {
      map.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 11 });
    } else if (pts.length === 1) {
      map.setView(pts[0], 10);
    }
  }, [map, zones]);
  return null;
}

export default function CompanyTerritories() {
  const [user, setUser] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [draftName, setDraftName] = useState('');
  const [draftZips, setDraftZips] = useState('');
  const [draftCustomerId, setDraftCustomerId] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [hoverId, setHoverId] = useState(null);

  const load = async () => {
    const u = await api.auth.me();
    setUser(u);
    const [zs, cs] = await Promise.all([
      api.entities.CustomerGeoZone.list('-created_date', 500),
      api.entities.Customer.list(),
    ]);
    setZones(zs || []);
    setCustomers(cs || []);
    if (u?.customer_id) setDraftCustomerId(u.customer_id);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const internal = isInternalRole(user?.role);
  const portal = isCustomerPortalUser(user);

  const visibleZones = useMemo(() => {
    if (portal && user?.customer_id) {
      return zones.filter((z) => z.customer_id === user.customer_id);
    }
    return zones;
  }, [zones, portal, user]);

  const customerLabel = (id) => customers.find((c) => c.id === id)?.company_name || 'Company';

  const resetDraft = () => {
    setCreating(false);
    setEditingId(null);
    setDraftName('');
    setDraftZips('');
    setError('');
    setNotice('');
    if (portal && user?.customer_id) setDraftCustomerId(user.customer_id);
  };

  const startCreate = () => {
    setCreating(true);
    setEditingId(null);
    setDraftName('');
    setDraftZips('');
    setError('');
    setNotice('');
    if (portal && user?.customer_id) setDraftCustomerId(user.customer_id);
  };

  const startEdit = (zone) => {
    setCreating(true);
    setEditingId(zone.id);
    setDraftName(zone.name || '');
    setDraftZips((zone.zip_codes || []).join(', '));
    setDraftCustomerId(zone.customer_id || user?.customer_id || '');
    setError('');
    setNotice('');
  };

  const saveTerritory = async () => {
    setError('');
    setNotice('');
    if (!draftName.trim()) {
      setError('Give this territory a name.');
      return;
    }
    if (!draftZips.trim()) {
      setError('Enter at least one ZIP code.');
      return;
    }
    if (internal && !editingId && !draftCustomerId) {
      setError('Select a company for this territory.');
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        const result = await api.functions.invoke('updateZipTerritory', {
          id: editingId,
          name: draftName.trim(),
          zip_text: draftZips,
        });
        const updated = result.zone;
        setZones((prev) => prev.map((z) => (z.id === updated.id ? updated : z)));
        setNotice(result.message || 'Territory updated.');
        if (result.missing_zips?.length) {
          setNotice(`Updated. Could not map: ${result.missing_zips.join(', ')}`);
        }
      } else {
        const result = await api.functions.invoke('createZipTerritory', {
          name: draftName.trim(),
          zip_text: draftZips,
          customer_id: draftCustomerId || user?.customer_id,
        });
        setZones((prev) => [result.zone, ...prev]);
        setNotice(result.message || 'Territory created.');
      }
      setCreating(false);
      setEditingId(null);
      setDraftName('');
      setDraftZips('');
    } catch (err) {
      setError(err?.data?.error || err?.message || 'Could not save territory.');
    } finally {
      setSaving(false);
    }
  };

  const deleteZone = async (id) => {
    if (!confirm('Delete this territory?')) return;
    await api.entities.CustomerGeoZone.delete(id);
    setZones((prev) => prev.filter((z) => z.id !== id));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2">
            <MapPin className="w-6 h-6 text-amber-500" /> Company Map Territories
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            {portal
              ? 'Create territories for your company by entering ZIP codes and giving each area a name.'
              : 'Customers and FleetCo can create territories by ZIP code — name them whatever you need for dispatch coverage.'}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {!creating ? (
            <Button onClick={startCreate} className="bg-amber-500 hover:bg-amber-400 text-slate-900 font-bold">
              <Plus className="w-4 h-4 mr-1" /> Add territory by ZIP
            </Button>
          ) : (
            <Button variant="outline" onClick={resetDraft}>
              <X className="w-4 h-4 mr-1" /> Cancel
            </Button>
          )}
        </div>
      </div>

      {creating && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-3">
          <div className="text-sm font-black text-amber-950">
            {editingId ? 'Edit territory' : 'New ZIP territory'}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] font-bold uppercase tracking-wider text-amber-900/70">Territory name</label>
              <Input
                placeholder="e.g. North Dallas, Weekend Zone A"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="bg-white"
              />
            </div>
            {internal && !editingId && (
              <div className="space-y-1">
                <label className="text-[11px] font-bold uppercase tracking-wider text-amber-900/70">Company</label>
                <select
                  value={draftCustomerId}
                  onChange={(e) => setDraftCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  <option value="">Select company…</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.company_name}</option>
                  ))}
                </select>
              </div>
            )}
            <div className={`space-y-1 ${internal && !editingId ? '' : 'lg:col-span-2'}`}>
              <label className="text-[11px] font-bold uppercase tracking-wider text-amber-900/70">ZIP codes</label>
              <Input
                placeholder="75201, 75202, 75001"
                value={draftZips}
                onChange={(e) => setDraftZips(e.target.value)}
                className="bg-white"
              />
              <p className="text-[11px] text-amber-900/70">
                Enter one or more 5-digit ZIPs (comma or space separated). We’ll map them into this territory.
              </p>
            </div>
          </div>
          {error && <div className="text-sm text-rose-700 font-semibold">{error}</div>}
          <Button
            onClick={saveTerritory}
            disabled={saving}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
          >
            <Save className="w-4 h-4 mr-1" /> {saving ? 'Saving…' : editingId ? 'Save changes' : 'Create territory'}
          </Button>
        </div>
      )}

      {notice && !creating && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 font-semibold">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl overflow-hidden border border-slate-200" style={{ minHeight: 480 }}>
          <MapContainer center={[39.8283, -98.5795]} zoom={4} style={{ height: '100%', minHeight: 480, width: '100%' }}>
            <TileLayer
              attribution='&copy; OpenStreetMap'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <FitTerritory zones={visibleZones} />
            {visibleZones.map((z) => {
              const positions = (z.polygon || []).map((p) => (Array.isArray(p) ? p : [p.lat, p.lng]));
              const active = hoverId === z.id;
              return (
                <React.Fragment key={z.id}>
                  {positions.length >= 3 && (
                    <Polygon
                      positions={positions}
                      pathOptions={{
                        color: z.color || '#f59e0b',
                        weight: active ? 3 : 2,
                        fillOpacity: active ? 0.45 : 0.25,
                      }}
                      eventHandlers={{
                        mouseover: () => setHoverId(z.id),
                        mouseout: () => setHoverId(null),
                      }}
                    >
                      <Popup>
                        <div className="text-sm font-bold">{z.name}</div>
                        <div className="text-xs text-slate-600">{customerLabel(z.customer_id)}</div>
                        {(z.zip_codes || []).length > 0 && (
                          <div className="text-[11px] text-slate-500 mt-1">
                            ZIPs: {(z.zip_codes || []).join(', ')}
                          </div>
                        )}
                      </Popup>
                    </Polygon>
                  )}
                  {(z.zip_points || []).map((zp) => (
                    <CircleMarker
                      key={`${z.id}-${zp.zip}`}
                      center={[zp.lat, zp.lng]}
                      radius={active ? 7 : 5}
                      pathOptions={{
                        color: z.color || '#f59e0b',
                        fillColor: z.color || '#f59e0b',
                        fillOpacity: 0.9,
                        weight: 2,
                      }}
                      eventHandlers={{
                        mouseover: () => setHoverId(z.id),
                        mouseout: () => setHoverId(null),
                      }}
                    >
                      <Popup>
                        <div className="text-sm font-bold">{z.name}</div>
                        <div className="text-xs font-mono">{zp.zip}</div>
                      </Popup>
                    </CircleMarker>
                  ))}
                </React.Fragment>
              );
            })}
          </MapContainer>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3 max-h-[480px] overflow-y-auto">
          <h2 className="font-black text-slate-900 text-sm">Territories</h2>
          {hoverId && (
            <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
              Hovering: <strong>{customerLabel(visibleZones.find((z) => z.id === hoverId)?.customer_id)}</strong>
              {' — '}
              {visibleZones.find((z) => z.id === hoverId)?.name}
            </div>
          )}
          {visibleZones.map((z) => (
            <div
              key={z.id}
              className="rounded-xl border border-slate-100 px-3 py-2.5 hover:bg-slate-50"
              onMouseEnter={() => setHoverId(z.id)}
              onMouseLeave={() => setHoverId(null)}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: z.color || '#f59e0b' }} />
                    <span className="font-bold text-sm text-slate-900 truncate">{z.name}</span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{customerLabel(z.customer_id)}</div>
                  {(z.zip_codes || []).length > 0 ? (
                    <div className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      <span className="font-semibold text-slate-600">ZIPs:</span> {(z.zip_codes || []).join(', ')}
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400 mt-1">
                      {(z.polygon || []).length} drawn points (legacy)
                    </div>
                  )}
                </div>
                {(internal || z.customer_id === user?.customer_id) && (
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button type="button" onClick={() => startEdit(z)} className="text-slate-500 hover:text-amber-600 p-1" title="Edit">
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button type="button" onClick={() => deleteZone(z.id)} className="text-rose-500 hover:text-rose-600 p-1" title="Delete">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
          {visibleZones.length === 0 && (
            <p className="text-sm text-slate-400 py-8 text-center">
              No territories yet — add one with ZIP codes and a custom name.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
