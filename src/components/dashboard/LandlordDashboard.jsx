import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import {
  Home, Wrench, UserCheck, DoorOpen, ClipboardList, MessageCircle, AlertTriangle,
} from 'lucide-react';
import { welcomeFirstName } from '@/lib/displayName';

function KPI({ label, value, sub, icon: Icon, accent = 'text-[var(--gj-glow)]' }) {
  return (
    <div className="bg-slate-800 rounded-xl p-4 border border-slate-700 flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-slate-400 text-xs font-semibold uppercase tracking-wider">{label}</span>
        {Icon ? <Icon className={`w-4 h-4 ${accent}`} /> : null}
      </div>
      <div className={`text-2xl font-black ${accent}`}>{value}</div>
      {sub ? <div className="text-xs text-slate-500">{sub}</div> : null}
    </div>
  );
}

function unitOccupied(v) {
  const notes = String(v?.notes || '').toLowerCase();
  if (v?.status === 'in_shop') return false;
  if (notes.includes('vacant')) return false;
  if (notes.includes('occupied') || notes.includes('tenant') || notes.includes('resident')) return true;
  return v?.status === 'active';
}

export default function LandlordDashboard({ data, user }) {
  const customers = data?.customers || [];
  const gjCustomer = customers.find((c) =>
    String(c?.company_name || '').toLowerCase().includes('gj rentals'),
  );
  const vehicles = (data?.vehicles || []).filter((v) =>
    gjCustomer ? v.customer_id === gjCustomer.id : true,
  );
  const workOrders = (data?.workOrders || []).filter((w) => {
    if (!gjCustomer) return true;
    if (w.customer_id === gjCustomer.id) return true;
    return vehicles.some((v) => v.id === w.vehicle_id);
  });
  const portfolioCount = gjCustomer ? 1 : customers.length;

  const stats = useMemo(() => {
    const units = vehicles.length;
    const occupied = vehicles.filter(unitOccupied).length;
    const vacant = vehicles.filter((v) => String(v?.notes || '').toLowerCase().includes('vacant') || v?.status === 'inactive').length;
    const maintenanceHold = vehicles.filter((v) => v?.status === 'in_shop').length;
    const openWOs = workOrders.filter((w) => ['open', 'in_progress', 'awaiting_parts', 'parts_ordered'].includes(w.status)).length;
    const occupancyPct = units > 0 ? Math.round((occupied / units) * 100) : 0;
    return { units, occupied, vacant, maintenanceHold, openWOs, occupancyPct };
  }, [vehicles, workOrders]);

  const recentWOs = [...workOrders]
    .sort((a, b) => new Date(b.created_date) - new Date(a.created_date))
    .slice(0, 5);

  return (
    <div className="p-4 sm:p-6 space-y-5 bg-slate-900 min-h-screen">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-white">
            Property dashboard
          </h1>
          <p className="text-slate-400 text-xs mt-0.5">
            Welcome, {welcomeFirstName(user?.full_name)} · GJ Rentals landlord portal
          </p>
        </div>
        <div className="text-slate-500 text-xs">{format(new Date(), 'MMMM d, yyyy')}</div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KPI label="Occupancy" value={`${stats.occupancyPct}%`} sub={`${stats.occupied}/${stats.units} units`} icon={Home} />
        <KPI label="Open work orders" value={stats.openWOs} sub="Needs attention" icon={Wrench} accent="text-orange-400" />
        <KPI label="Vacant" value={stats.vacant} sub="Ready to lease" icon={DoorOpen} accent="text-sky-400" />
        <KPI label="In maintenance" value={stats.maintenanceHold} sub="Units on hold" icon={AlertTriangle} accent="text-amber-400" />
        <KPI label="Properties" value={portfolioCount} sub={gjCustomer?.company_name || 'Portfolios'} icon={UserCheck} accent="text-emerald-400" />
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { to: '/portal/fleet', label: 'Units', desc: 'Occupancy & unit status', icon: Home },
          { to: '/portal/workorders', label: 'Work orders', desc: 'Maintenance queue', icon: ClipboardList },
          { to: '/portal/drivers', label: 'Tenants', desc: 'Residents & contacts', icon: UserCheck },
          { to: '/portal/messages', label: 'Messages', desc: 'Resident inbox', icon: MessageCircle },
        ].map((item) => (
          <Link
            key={item.to}
            to={item.to}
            className="bg-slate-800 border border-slate-700 rounded-xl p-4 hover:border-amber-500/40 transition-colors"
          >
            <item.icon className="w-5 h-5 text-amber-400 mb-2" />
            <div className="text-white font-bold text-sm">{item.label}</div>
            <div className="text-slate-500 text-xs mt-0.5">{item.desc}</div>
          </Link>
        ))}
      </div>

      <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-amber-400 uppercase tracking-wider">Recent work orders</h2>
          <Link to="/portal/workorders" className="text-xs text-slate-400 hover:text-white">View all</Link>
        </div>
        {recentWOs.length === 0 ? (
          <p className="text-slate-500 text-sm">No work orders yet.</p>
        ) : (
          <ul className="space-y-2">
            {recentWOs.map((wo) => (
              <li key={wo.id} className="flex items-center justify-between gap-3 text-sm border-b border-slate-700/60 pb-2 last:border-0">
                <div className="min-w-0">
                  <div className="text-white font-semibold truncate">{wo.title || wo.wo_number || 'Work order'}</div>
                  <div className="text-slate-500 text-xs truncate">{wo.description || wo.status}</div>
                </div>
                <span className="text-[10px] uppercase font-bold tracking-wide text-slate-400 bg-slate-900 px-2 py-1 rounded">
                  {wo.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
