import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/api/apiClient';
import {
  Plus, Map, CheckCircle2, Clock, Truck, ListOrdered, Filter, Route as RouteIcon, MapPin,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import RouteModal from '@/components/delivery/RouteModal';
import RouteStopsPanel from '@/components/delivery/RouteStopsPanel';
import DeliveryFleetSettings from '@/components/delivery/DeliveryFleetSettings';
import BulkManifestImport from '@/components/delivery/BulkManifestImport';
import FleetCommandHealthBar from '@/components/delivery/FleetCommandHealthBar';
import FleetCommandAssignmentBoard from '@/components/delivery/FleetCommandAssignmentBoard';
import { MILE_SEGMENTS, modesForSegment } from '@/lib/fleetCommandModes';
import { isCustomerPortalUser } from '@/lib/customerRoles';
import { isInternalRole } from '@/lib/roles';

export default function FleetCommand() {
  const [user, setUser] = useState(null);
  const [routes, setRoutes] = useState([]);
  const [stops, setStops] = useState([]);
  const [users, setUsers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editRoute, setEditRoute] = useState(null);
  const [viewRoute, setViewRoute] = useState(null);
  const [selectedRouteId, setSelectedRouteId] = useState(null);
  const [showManifestImport, setShowManifestImport] = useState(false);
  const [filterDate, setFilterDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [filterSegment, setFilterSegment] = useState('all');
  const [filterMode, setFilterMode] = useState('all');

  const load = async () => {
    const u = await api.auth.me().catch(() => null);
    setUser(u);
    const [rs, ss, us, vs] = await Promise.all([
      api.entities.DeliveryRoute.list('-route_date', 200),
      api.entities.DeliveryStop.list('-created_date', 1000),
      api.entities.User.list(),
      api.entities.Vehicle.filter({ unit_type: 'truck' }),
    ]);
    setRoutes(rs || []);
    setStops(ss || []);
    setUsers(us || []);
    setVehicles(vs || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleSaveRoute = async (data) => {
    const payload = { ...data };
    if (user?.customer_id && !payload.customer_id) payload.customer_id = user.customer_id;
    if (editRoute) {
      const updated = await api.entities.DeliveryRoute.update(editRoute.id, payload);
      setRoutes((prev) => prev.map((r) => (r.id === editRoute.id ? updated : r)));
      setSelectedRouteId(updated.id);
    } else {
      const created = await api.entities.DeliveryRoute.create(payload);
      setRoutes((prev) => [created, ...prev]);
      setSelectedRouteId(created.id);
    }
    setShowModal(false);
    setEditRoute(null);
  };

  const handleDeleteRoute = async (id) => {
    if (!confirm('Delete this route and all its stops?')) return;
    await api.entities.DeliveryRoute.delete(id);
    setRoutes((prev) => prev.filter((r) => r.id !== id));
    if (selectedRouteId === id) setSelectedRouteId(null);
    if (viewRoute?.id === id) setViewRoute(null);
  };

  const getDriver = (id) => users.find((u) => u.id === id);
  const getVehicle = (id) => vehicles.find((v) => v.id === id);
  const getRouteStops = (routeId) => stops.filter((s) => s.route_id === routeId);

  const filteredRoutes = useMemo(() => routes.filter((r) => {
    if (filterDate && r.route_date !== filterDate) return false;
    if (filterSegment !== 'all' && (r.mile_segment || 'last_mile') !== filterSegment) return false;
    if (filterMode !== 'all' && (r.transport_mode || '') !== filterMode) return false;
    return true;
  }), [routes, filterDate, filterSegment, filterMode]);

  useEffect(() => {
    if (!filteredRoutes.length) {
      setSelectedRouteId(null);
      return;
    }
    if (!selectedRouteId || !filteredRoutes.some((r) => r.id === selectedRouteId)) {
      setSelectedRouteId(filteredRoutes[0].id);
    }
  }, [filteredRoutes, selectedRouteId]);

  const modeOptions = useMemo(() => modesForSegment(filterSegment), [filterSegment]);
  const portal = isCustomerPortalUser(user);
  const internal = isInternalRole(user?.role);

  const statCounts = {
    total: filteredRoutes.length,
    in_progress: filteredRoutes.filter((r) => r.status === 'in_progress').length,
    completed: filteredRoutes.filter((r) => r.status === 'completed').length,
    pending: filteredRoutes.filter((r) => r.status === 'pending').length,
  };

  const totalStopsToday = filteredRoutes.reduce((s, r) => s + getRouteStops(r.id).length, 0);
  const completedStopsToday = filteredRoutes.reduce(
    (s, r) => s + getRouteStops(r.id).filter((st) => st.status === 'delivered').length,
    0,
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-900 via-slate-800 to-amber-950 text-white p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-amber-400 mb-1">
              {portal ? 'Your company dispatch' : 'FleetCo + customer dispatch'}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black flex items-center gap-2">
              <Map className="w-7 h-7 text-amber-400" /> Fleet Command
            </h1>
            <p className="text-slate-300 text-sm mt-1 max-w-2xl">
              Ops board for routes, manifests, and stop health
              {portal ? ' — scoped to your fleet.' : ' across every customer account.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="border border-slate-600 rounded-lg px-3 py-2 text-sm bg-slate-900 text-white focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            <Link to="/portal/route-builder">
              <Button className="bg-amber-500 hover:bg-amber-400 text-slate-900 font-bold">
                <ListOrdered className="w-4 h-4 mr-1" /> Build route
              </Button>
            </Link>
            <Button onClick={() => setShowManifestImport(true)} variant="outline" className="border-slate-500 text-white hover:bg-slate-700">
              <Plus className="w-4 h-4 mr-1" /> Import
            </Button>
            <Button onClick={() => { setEditRoute(null); setShowModal(true); }} className="bg-white text-slate-900 font-bold hover:bg-slate-100">
              <Plus className="w-4 h-4 mr-1" /> Quick route
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5">
          {[
            { label: 'Routes', value: statCounts.total, icon: Map },
            { label: 'In progress', value: statCounts.in_progress, icon: Truck },
            { label: 'Completed', value: statCounts.completed, icon: CheckCircle2 },
            { label: 'Stops done', value: `${completedStopsToday}/${totalStopsToday}`, icon: Clock },
          ].map((s) => (
            <div key={s.label} className="rounded-xl bg-white/5 border border-white/10 px-3 py-3">
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <s.icon className="w-3.5 h-3.5 text-amber-400" /> {s.label}
              </div>
              <div className="text-xl font-black mt-1">{s.value}</div>
            </div>
          ))}
        </div>
      </div>

      <FleetCommandHealthBar
        routes={filteredRoutes}
        stops={stops}
        getRouteStops={getRouteStops}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Link to="/portal/route-builder" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-amber-300 hover:shadow-sm transition">
          <RouteIcon className="w-5 h-5 text-amber-500 mb-2" />
          <div className="font-black text-slate-900 text-sm">Route Builder</div>
          <p className="text-xs text-slate-500 mt-0.5">Add stops, assign a driver, publish the run</p>
        </Link>
        <Link to="/portal/route-dashboard" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-amber-300 hover:shadow-sm transition">
          <Truck className="w-5 h-5 text-sky-500 mb-2" />
          <div className="font-black text-slate-900 text-sm">Live routes</div>
          <p className="text-xs text-slate-500 mt-0.5">Watch progress and driver locations</p>
        </Link>
        <Link to="/portal/company-territories" className="rounded-xl border border-slate-200 bg-white p-4 hover:border-amber-300 hover:shadow-sm transition">
          <MapPin className="w-5 h-5 text-emerald-500 mb-2" />
          <div className="font-black text-slate-900 text-sm">Territories</div>
          <p className="text-xs text-slate-500 mt-0.5">Draw your company geo areas on the map</p>
        </Link>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center gap-2 text-slate-700 font-bold text-sm">
          <Filter className="w-4 h-4 text-amber-500" />
          Filter dispatch
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => { setFilterSegment('all'); setFilterMode('all'); }}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
              filterSegment === 'all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            All segments
          </button>
          {MILE_SEGMENTS.map((seg) => (
            <button
              key={seg.id}
              type="button"
              title={seg.blurb}
              onClick={() => { setFilterSegment(seg.id); setFilterMode('all'); }}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                filterSegment === seg.id ? 'bg-amber-500 text-slate-900 border-amber-500' : 'bg-white text-slate-600 border-slate-200'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>
        <select
          value={filterMode}
          onChange={(e) => setFilterMode(e.target.value)}
          className="border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-400 max-w-md"
        >
          <option value="all">All transport modes</option>
          {modeOptions.map((m) => (
            <option key={m.id} value={m.id}>{m.group}: {m.label}</option>
          ))}
        </select>
      </div>

      {(portal || internal) && <DeliveryFleetSettings user={user} />}

      {filteredRoutes.length === 0 ? (
        <div className="text-center py-16 rounded-2xl border border-dashed border-slate-200 bg-slate-50">
          <Map className="w-12 h-12 mx-auto mb-3 text-slate-300" />
          <p className="font-black text-slate-800">No routes for this day</p>
          <p className="text-sm text-slate-500 mt-1 mb-4">Start with a quick route or open Route Builder</p>
          <Button
            onClick={() => { setEditRoute(null); setShowModal(true); }}
            className="bg-amber-500 hover:bg-amber-400 text-slate-900 font-bold"
          >
            <Plus className="w-4 h-4 mr-1" /> Create first route
          </Button>
        </div>
      ) : (
        <FleetCommandAssignmentBoard
          routes={filteredRoutes}
          getRouteStops={getRouteStops}
          getDriver={getDriver}
          getVehicle={getVehicle}
          selectedRouteId={selectedRouteId}
          onSelectRoute={(route) => setSelectedRouteId(route.id)}
          onEditRoute={(route) => { setEditRoute(route); setShowModal(true); }}
          onDeleteRoute={handleDeleteRoute}
          onManageStops={(route) => setViewRoute(route)}
        />
      )}

      {showModal && (
        <RouteModal
          route={editRoute}
          users={users}
          vehicles={vehicles}
          onSave={handleSaveRoute}
          onClose={() => { setShowModal(false); setEditRoute(null); }}
        />
      )}

      {viewRoute && (
        <RouteStopsPanel
          route={viewRoute}
          stops={getRouteStops(viewRoute.id)}
          driver={getDriver(viewRoute.driver_id)}
          onClose={() => { setViewRoute(null); load(); }}
          onStopsChanged={load}
        />
      )}

      {showManifestImport && (
        <BulkManifestImport
          routeDate={filterDate}
          onImported={() => { setShowManifestImport(false); load(); }}
          onClose={() => setShowManifestImport(false)}
        />
      )}
    </div>
  );
}
