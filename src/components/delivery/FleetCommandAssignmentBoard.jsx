import React, { useEffect, useMemo, useState } from 'react';
import {
  Truck, User, MapPin, Clock, Edit, Trash2, ListOrdered, Map as MapIcon,
  CheckCircle2, AlertTriangle, Package,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import RouteMapView from '@/components/delivery/RouteMapView';
import { modeLabel, segmentLabel } from '@/lib/fleetCommandModes';

const ROUTE_STATUS = {
  pending: 'bg-slate-100 text-slate-600',
  in_progress: 'bg-blue-100 text-blue-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-600',
};

const STOP_STATUS = {
  pending: 'bg-slate-100 text-slate-600',
  delivered: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-600',
  attempted: 'bg-yellow-100 text-yellow-700',
};

function summarizeStops(stops = []) {
  const delivered = stops.filter((s) => s.status === 'delivered').length;
  const failed = stops.filter((s) => s.status === 'failed').length;
  const attempted = stops.filter((s) => s.status === 'attempted').length;
  const pending = stops.filter((s) => !s.status || s.status === 'pending').length;
  return { delivered, failed, attempted, pending, total: stops.length };
}

function RouteListCard({ route, stops, driver, vehicle, selected, onSelect }) {
  const summary = summarizeStops(stops);
  const progress = summary.total
    ? Math.round(((summary.delivered + summary.failed) / summary.total) * 100)
    : 0;

  return (
    <button
      type="button"
      onClick={() => onSelect(route)}
      className={`w-full text-left rounded-xl border p-3.5 transition ${
        selected
          ? 'border-amber-400 bg-amber-50 shadow-sm ring-1 ring-amber-300'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="font-black text-slate-900 text-sm truncate">{route.route_name}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">{route.route_date}</div>
        </div>
        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold capitalize flex-shrink-0 ${ROUTE_STATUS[route.status] || ROUTE_STATUS.pending}`}>
          {(route.status || 'pending').replace('_', ' ')}
        </span>
      </div>

      <div className="mt-2 space-y-1 text-xs text-slate-600">
        <div className="flex items-center gap-1.5 truncate">
          <User className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          {driver?.full_name || <span className="text-slate-400 italic">No driver</span>}
        </div>
        <div className="flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          {summary.total} stops
          {summary.delivered > 0 && <span className="text-emerald-600 font-semibold">· {summary.delivered} ✓</span>}
          {summary.failed > 0 && <span className="text-rose-600 font-semibold">· {summary.failed} ✗</span>}
        </div>
        {vehicle && (
          <div className="flex items-center gap-1.5 truncate">
            <Truck className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            Unit #{vehicle.unit_number}
          </div>
        )}
      </div>

      {summary.total > 0 && (
        <div className="mt-2.5">
          <div className="flex justify-between text-[10px] text-slate-400 mb-1">
            <span>Progress</span>
            <span className="font-bold text-slate-600">{progress}%</span>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-1.5">
            <div
              className={`h-1.5 rounded-full ${route.status === 'completed' ? 'bg-emerald-500' : 'bg-amber-500'}`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}
    </button>
  );
}

function ManifestTable({ stops }) {
  const sorted = useMemo(
    () => [...stops].sort((a, b) => (a.sequence || 0) - (b.sequence || 0)),
    [stops],
  );

  if (!sorted.length) {
    return (
      <div className="text-center py-12 text-slate-400">
        <Package className="w-8 h-8 mx-auto mb-2 opacity-40" />
        <p className="text-sm font-semibold text-slate-600">No stops on this route yet</p>
        <p className="text-xs mt-1">Use Manage stops or Import to add a manifest</p>
      </div>
    );
  }

  return (
    <div className="overflow-auto rounded-xl border border-slate-200">
      <table className="min-w-full text-sm">
        <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
          <tr>
            <th className="px-3 py-2 text-left font-bold">#</th>
            <th className="px-3 py-2 text-left font-bold">Recipient</th>
            <th className="px-3 py-2 text-left font-bold">Tracking</th>
            <th className="px-3 py-2 text-left font-bold">Address</th>
            <th className="px-3 py-2 text-left font-bold">City</th>
            <th className="px-3 py-2 text-left font-bold">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 bg-white">
          {sorted.map((stop, idx) => {
            const addr = [stop.address, stop.zip].filter(Boolean).join(' · ');
            return (
              <tr key={stop.id} className="hover:bg-slate-50/80">
                <td className="px-3 py-2.5 font-black text-slate-500">{stop.sequence || idx + 1}</td>
                <td className="px-3 py-2.5">
                  <div className="font-semibold text-slate-800">{stop.recipient_name || '—'}</div>
                  {stop.package_description ? (
                    <div className="text-[11px] text-slate-400 truncate max-w-[180px]">{stop.package_description}</div>
                  ) : null}
                </td>
                <td className="px-3 py-2.5 font-mono text-[11px] text-slate-500">
                  {stop.tracking_number || stop.barcode || '—'}
                </td>
                <td className="px-3 py-2.5 text-slate-600 max-w-[200px] truncate">{addr || '—'}</td>
                <td className="px-3 py-2.5 text-slate-600">{[stop.city, stop.state].filter(Boolean).join(', ') || '—'}</td>
                <td className="px-3 py-2.5">
                  <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold capitalize ${STOP_STATUS[stop.status] || STOP_STATUS.pending}`}>
                    {stop.status || 'pending'}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Master-detail Route Assignment workspace:
 * left = route summaries, right = driver + manifest / map tabs.
 */
export default function FleetCommandAssignmentBoard({
  routes = [],
  getRouteStops,
  getDriver,
  getVehicle,
  selectedRouteId,
  onSelectRoute,
  onEditRoute,
  onDeleteRoute,
  onManageStops,
}) {
  const [detailTab, setDetailTab] = useState('manifest');

  const selected = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) || routes[0] || null,
    [routes, selectedRouteId],
  );

  useEffect(() => {
    if (!selected && routes[0]) onSelectRoute?.(routes[0]);
  }, [routes, selected, onSelectRoute]);

  useEffect(() => {
    setDetailTab('manifest');
  }, [selected?.id]);

  const selectedStops = selected ? (getRouteStops?.(selected.id) || []) : [];
  const driver = selected ? getDriver?.(selected.driver_id) : null;
  const vehicle = selected ? getVehicle?.(selected.vehicle_id) : null;
  const summary = summarizeStops(selectedStops);

  if (!routes.length) return null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
      <div className="px-4 sm:px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">Route assignment</div>
          <h2 className="text-base font-black text-slate-900">Dispatch board</h2>
        </div>
        <div className="text-xs text-slate-500 font-semibold">{routes.length} route{routes.length === 1 ? '' : 's'} today</div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[520px]">
        {/* Left: route list */}
        <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 max-h-[420px] lg:max-h-[680px] overflow-y-auto p-3 space-y-2 bg-slate-50/60">
          {routes.map((route) => (
            <RouteListCard
              key={route.id}
              route={route}
              stops={getRouteStops?.(route.id) || []}
              driver={getDriver?.(route.driver_id)}
              vehicle={getVehicle?.(route.vehicle_id)}
              selected={selected?.id === route.id}
              onSelect={onSelectRoute}
            />
          ))}
        </div>

        {/* Right: detail */}
        <div className="lg:col-span-8 flex flex-col min-h-[420px]">
          {!selected ? (
            <div className="flex-1 flex items-center justify-center text-slate-400 p-8">
              Select a route to view its manifest
            </div>
          ) : (
            <>
              <div className="px-4 sm:px-5 py-4 border-b border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-black text-slate-900">{selected.route_name}</h3>
                    <div className="flex flex-wrap gap-2 mt-1.5">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold capitalize ${ROUTE_STATUS[selected.status] || ROUTE_STATUS.pending}`}>
                        {(selected.status || 'pending').replace('_', ' ')}
                      </span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-slate-100 text-slate-600">
                        {segmentLabel(selected.mile_segment || 'last_mile')}
                      </span>
                      {selected.transport_mode ? (
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-amber-50 text-amber-800">
                          {modeLabel(selected.transport_mode)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" onClick={() => onManageStops?.(selected)}>
                      <ListOrdered className="w-3.5 h-3.5 mr-1" /> Manage stops
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => onEditRoute?.(selected)}>
                      <Edit className="w-3.5 h-3.5 mr-1" /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => onDeleteRoute?.(selected.id)}>
                      <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <User className="w-3 h-3" /> Driver
                    </div>
                    <div className="text-sm font-bold text-slate-800 mt-0.5 truncate">
                      {driver?.full_name || 'Unassigned'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Truck className="w-3 h-3" /> Vehicle
                    </div>
                    <div className="text-sm font-bold text-slate-800 mt-0.5 truncate">
                      {vehicle ? `#${vehicle.unit_number}` : '—'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Delivered
                    </div>
                    <div className="text-sm font-bold text-emerald-700 mt-0.5">
                      {summary.delivered}/{summary.total}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> Exceptions
                    </div>
                    <div className="text-sm font-bold text-rose-600 mt-0.5">
                      {summary.failed + summary.attempted}
                    </div>
                  </div>
                </div>

                <div className="flex gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                  <button
                    type="button"
                    onClick={() => setDetailTab('manifest')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${
                      detailTab === 'manifest' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <ListOrdered className="w-3.5 h-3.5" /> Manifest
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailTab('map')}
                    className={`px-3 py-1.5 rounded-md text-xs font-bold transition ${
                      detailTab === 'map' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <MapIcon className="w-3.5 h-3.5" /> Map
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex-1 p-4 sm:p-5 overflow-auto">
                {detailTab === 'manifest' ? (
                  <ManifestTable stops={selectedStops} />
                ) : (
                  <RouteMapView
                    key={selected.id}
                    route={selected}
                    stops={selectedStops}
                    driver={driver}
                    embedded
                    compact
                  />
                )}
              </div>

              {selected.notes ? (
                <div className="px-4 sm:px-5 py-3 border-t border-slate-100 text-xs text-slate-500 flex items-start gap-2">
                  <Clock className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                  <span>{selected.notes}</span>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
