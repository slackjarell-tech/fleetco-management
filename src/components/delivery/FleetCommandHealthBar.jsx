import React, { useMemo } from 'react';

/**
 * Facility / company health bar — glanceable stop pipeline for the selected day.
 * Categories mirror ops-portal style: Unassigned → Assigned → Out for delivery → Completed → Exceptions.
 */
export default function FleetCommandHealthBar({ routes = [], stops = [], getRouteStops }) {
  const buckets = useMemo(() => {
    const counts = {
      unassigned: 0,
      assigned: 0,
      out_for_delivery: 0,
      completed: 0,
      exceptions: 0,
    };

    for (const route of routes) {
      const routeStops = typeof getRouteStops === 'function'
        ? getRouteStops(route.id)
        : stops.filter((s) => s.route_id === route.id);
      const hasDriver = Boolean(route.driver_id);
      const inProgress = route.status === 'in_progress';

      if (!routeStops.length) {
        if (!hasDriver) counts.unassigned += 1;
        else if (inProgress) counts.out_for_delivery += 1;
        else counts.assigned += 1;
        continue;
      }

      for (const stop of routeStops) {
        const status = String(stop.status || 'pending').toLowerCase();
        if (status === 'delivered') {
          counts.completed += 1;
        } else if (status === 'failed' || status === 'attempted') {
          counts.exceptions += 1;
        } else if (!hasDriver) {
          counts.unassigned += 1;
        } else if (inProgress) {
          counts.out_for_delivery += 1;
        } else {
          counts.assigned += 1;
        }
      }
    }

    return counts;
  }, [routes, stops, getRouteStops]);

  const segments = [
    { key: 'unassigned', label: 'Unassigned', color: 'bg-slate-400', text: 'text-slate-700', value: buckets.unassigned },
    { key: 'assigned', label: 'Assigned', color: 'bg-sky-500', text: 'text-sky-700', value: buckets.assigned },
    { key: 'out_for_delivery', label: 'Out for delivery', color: 'bg-amber-500', text: 'text-amber-700', value: buckets.out_for_delivery },
    { key: 'completed', label: 'Completed', color: 'bg-emerald-500', text: 'text-emerald-700', value: buckets.completed },
    { key: 'exceptions', label: 'Exceptions', color: 'bg-rose-500', text: 'text-rose-700', value: buckets.exceptions },
  ];

  const total = segments.reduce((sum, s) => sum + s.value, 0) || 1;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-slate-400">Ops health</div>
          <h2 className="text-base font-black text-slate-900">Stop status for this day</h2>
        </div>
        <div className="text-xs text-slate-500 font-semibold">
          {total === 1 && segments.every((s) => s.value === 0) ? 'No stops yet' : `${segments.reduce((s, x) => s + x.value, 0)} stops / route slots`}
        </div>
      </div>

      <div className="h-4 w-full rounded-full overflow-hidden flex bg-slate-100 border border-slate-100">
        {segments.map((seg) => {
          if (!seg.value) return null;
          const pct = Math.max((seg.value / total) * 100, seg.value ? 2 : 0);
          return (
            <div
              key={seg.key}
              className={`${seg.color} h-full transition-all`}
              style={{ width: `${pct}%` }}
              title={`${seg.label}: ${seg.value}`}
            />
          );
        })}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {segments.map((seg) => (
          <div key={seg.key} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2">
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              <span className={`w-2 h-2 rounded-full ${seg.color}`} />
              {seg.label}
            </div>
            <div className={`text-lg font-black mt-0.5 ${seg.text}`}>{seg.value}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
