import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { format } from 'date-fns';
import { Wrench, ClipboardList, Package, MessageCircle, CheckCircle2 } from 'lucide-react';
import { welcomeFirstName } from '@/lib/displayName';

export default function TechDashboard({ data, user }) {
  const workOrders = data?.workOrders || [];

  const { open, mine, recent } = useMemo(() => {
    const openList = workOrders.filter((w) =>
      ['open', 'in_progress', 'awaiting_parts', 'parts_ordered', 'assigned'].includes(w.status),
    );
    const mineList = workOrders.filter(
      (w) => w.assigned_tech_id === user?.id || w.technician_id === user?.id || w.assigned_to === user?.id,
    );
    const recentList = [...workOrders]
      .sort((a, b) => new Date(b.created_date) - new Date(a.created_date))
      .slice(0, 8);
    return { open: openList, mine: mineList, recent: recentList };
  }, [workOrders, user?.id]);

  return (
    <div className="p-4 sm:p-6 space-y-5 bg-slate-900 min-h-screen">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-white">Maintenance queue</h1>
          <p className="text-slate-400 text-xs mt-0.5">
            Hi {welcomeFirstName(user?.full_name)} · GJ Rentals tech portal
          </p>
        </div>
        <div className="text-slate-500 text-xs">{format(new Date(), 'MMMM d, yyyy')}</div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Open jobs', value: open.length, icon: Wrench, accent: 'text-orange-400' },
          { label: 'Assigned to me', value: mine.length, icon: ClipboardList, accent: 'text-amber-400' },
          { label: 'Completed (all)', value: workOrders.filter((w) => w.status === 'completed').length, icon: CheckCircle2, accent: 'text-emerald-400' },
          { label: 'Total WOs', value: workOrders.length, icon: Package, accent: 'text-sky-400' },
        ].map((k) => (
          <div key={k.label} className="bg-slate-800 rounded-xl p-4 border border-slate-700">
            <div className="flex items-center justify-between mb-1">
              <span className="text-slate-400 text-xs font-semibold uppercase tracking-wider">{k.label}</span>
              <k.icon className={`w-4 h-4 ${k.accent}`} />
            </div>
            <div className={`text-2xl font-black ${k.accent}`}>{k.value}</div>
          </div>
        ))}
      </div>

      <div className="grid sm:grid-cols-3 gap-3">
        {[
          { to: '/portal/workorders', label: 'Work orders', desc: 'Open, estimate, complete', icon: ClipboardList },
          { to: '/portal/parts', label: 'Parts', desc: 'Inventory for jobs', icon: Package },
          { to: '/portal/messages', label: 'Messages', desc: 'Talk to PM & residents', icon: MessageCircle },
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
          <h2 className="text-sm font-bold text-amber-400 uppercase tracking-wider">Job list</h2>
          <Link to="/portal/workorders" className="text-xs text-slate-400 hover:text-white">Full queue</Link>
        </div>
        {recent.length === 0 ? (
          <p className="text-slate-500 text-sm">No work orders seeded yet.</p>
        ) : (
          <ul className="space-y-2">
            {recent.map((wo) => (
              <li key={wo.id} className="flex items-center justify-between gap-3 text-sm border-b border-slate-700/60 pb-2 last:border-0">
                <div className="min-w-0">
                  <div className="text-white font-semibold truncate">{wo.title || wo.wo_number || 'Work order'}</div>
                  <div className="text-slate-500 text-xs truncate">{wo.description || 'Maintenance request'}</div>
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
