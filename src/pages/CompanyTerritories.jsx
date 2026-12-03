import React, { useEffect, useMemo, useState } from 'react';
import { api } from '@/api/apiClient';
import { MapContainer, TileLayer, Polygon, Popup, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MapPin, Plus, Trash2, Save, X } from 'lucide-react';
import { isInternalRole, isCustomerPortalUser } from '@/lib/roles';

const COLORS = ['#f59e0b', '#3b82f6', '#10b981', '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6'];

function ClickToAdd({ enabled, onAdd }) {
  useMapEvents({
    click(e) {
      if (!enabled) return;
      onAdd([e.latlng.lat, e.latlng.lng]);
    },
  });
  return null;
}

export default function CompanyTerritories() {
  const [user, setUser] = useState(null);
  const [customers, setCustomers] = useState([]);
  const [zones, setZones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [drawing, setDrawing] = useState(false);
  const [draftPoints, setDraftPoints] = useState([]);
  const [draftName, setDraftName] = useState('');
  const [draftCustomerId, setDraftCustomerId] = useState('');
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

  const startDrawing = () => {
    setDrawing(true);
    setDraftPoints([]);
    setDraftName('');
    if (portal && user?.customer_id) setDraftCustomerId(user.customer_id);
  };

  const saveZone = async () => {
    if (draftPoints.length < 3) {
      alert('Click at least 3 points on the map to outline a territory.');
      return;
    }
    if (!draftCustomerId && internal) {
      alert('Select a company for this territory.');
      return;
    }
    const customerId = draftCustomerId || user?.customer_id;
    if (!customerId) {
      alert('Your account is not linked to a company.');
      return;
    }
    const color = COLORS[zones.length % COLORS.length];
    const created = await api.entities.CustomerGeoZone.create({
      name: draftName || `${customerLabel(customerId)} territory`,
      customer_id: customerId,
      polygon: draftPoints,
      color,
      status: 'active',
    });
    setZones((prev) => [created, ...prev]);
    setDrawing(false);
    setDraftPoints([]);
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
          <p className="text-sm text-slate-500 mt-1">
            {portal
              ? 'Draw geo areas for your company only — FleetCo can still see every company layer.'
              : 'Each customer draws their own zones. Hover a shape to see which company owns it.'}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {!drawing ? (
            <Button onClick={startDrawing} className="bg-amber-500 hover:bg-amber-400 text-slate-900 font-bold">
              <Plus className="w-4 h-4 mr-1" /> Draw territory
            </Button>
          ) : (
            <>
              <Button onClick={saveZone} className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold">
                <Save className="w-4 h-4 mr-1" /> Save ({draftPoints.length} pts)
              </Button>
              <Button variant="outline" onClick={() => { setDrawing(false); setDraftPoints([]); }}>
                <X className="w-4 h-4 mr-1" /> Cancel
              </Button>
            </>
          )}
        </div>
      </div>

      {drawing && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 flex flex-col sm:flex-row gap-3">
          <Input
            placeholder="Territory name"
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            className="bg-white"
          />
          {internal && (
            <select
              value={draftCustomerId}
              onChange={(e) => setDraftCustomerId(e.target.value)}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="">Select company…</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.company_name}</option>
              ))}
            </select>
          )}
          <p className="text-xs text-amber-900 self-center">Click the map to drop polygon corners.</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl overflow-hidden border border-slate-200" style={{ minHeight: 480 }}>
          <MapContainer center={[39.8283, -98.5795]} zoom={4} style={{ height: '100%', minHeight: 480, width: '100%' }}>
            <TileLayer
              attribution='&copy; OpenStreetMap'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            <ClickToAdd enabled={drawing} onAdd={(pt) => setDraftPoints((p) => [...p, pt])} />
            {visibleZones.map((z) => {
              const positions = (z.polygon || []).map((p) => (Array.isArray(p) ? p : [p.lat, p.lng]));
              if (positions.length < 3) return null;
              const active = hoverId === z.id;
              return (
                <Polygon
                  key={z.id}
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
                  </Popup>
                </Polygon>
              );
            })}
            {draftPoints.length >= 2 && (
              <Polygon
                positions={draftPoints}
                pathOptions={{ color: '#0f172a', dashArray: '6 4', fillOpacity: 0.15, weight: 2 }}
              />
            )}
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
              className="flex items-start justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2 hover:bg-slate-50"
              onMouseEnter={() => setHoverId(z.id)}
              onMouseLeave={() => setHoverId(null)}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: z.color || '#f59e0b' }} />
                  <span className="font-bold text-sm text-slate-900">{z.name}</span>
                </div>
                <div className="text-xs text-slate-500 mt-0.5">{customerLabel(z.customer_id)}</div>
                <div className="text-[11px] text-slate-400">{(z.polygon || []).length} points</div>
              </div>
              {(internal || z.customer_id === user?.customer_id) && (
                <button type="button" onClick={() => deleteZone(z.id)} className="text-rose-500 hover:text-rose-600">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
          {visibleZones.length === 0 && (
            <p className="text-sm text-slate-400 py-8 text-center">No territories yet — draw one on the map.</p>
          )}
        </div>
      </div>
    </div>
  );
}
