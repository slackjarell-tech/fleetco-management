import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/api/apiClient';
import { welcomeFirstName } from '@/lib/displayName';
import {
  Home, Wrench, MessageCircle, FileText, DollarSign, ClipboardList,
} from 'lucide-react';

const ACTIONS = [
  { path: '/driver/workorders', label: 'Request repair', desc: 'Submit a maintenance request', icon: Wrench },
  { path: '/driver/messages', label: 'Messages', desc: 'Talk to your property team', icon: MessageCircle },
  { path: '/driver/inspections', label: 'Move-in checklist', desc: 'Condition & walkthrough notes', icon: ClipboardList },
  { path: '/driver/change-password', label: 'Account', desc: 'Change password', icon: FileText },
];

export default function TenantDashboard({ user }) {
  const [workOrders, setWorkOrders] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    Promise.all([
      api.entities.WorkOrder.list('-created_date', 50).catch(() => []),
      api.entities.Message.list('-created_date', 30).catch(() => []),
    ]).then(([wos, msgs]) => {
      setWorkOrders(Array.isArray(wos) ? wos : []);
      setMessages(Array.isArray(msgs) ? msgs : []);
      setLoading(false);
    });
  }, [user?.id]);

  const openWOs = workOrders.filter((w) =>
    ['open', 'in_progress', 'awaiting_parts', 'parts_ordered', 'assigned'].includes(w.status),
  );

  return (
    <div className="p-4 space-y-5 bg-[var(--gj-mist)] min-h-full">
      <div>
        <h1 className="text-2xl font-black text-[var(--gj-ink)]">
          Hi {welcomeFirstName(user?.full_name)},
        </h1>
        <p className="text-[var(--gj-ink)]/55 text-sm mt-1">
          Your GJ Rentals resident portal
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="bg-white border border-[var(--gj-ink)]/10 rounded-xl p-4">
          <DollarSign className="w-5 h-5 text-[var(--gj-sage)] mb-2" />
          <div className="text-lg font-black text-[var(--gj-ink)]">Current</div>
          <div className="text-xs text-[var(--gj-ink)]/50 mt-0.5">Rent status (demo)</div>
        </div>
        <div className="bg-white border border-[var(--gj-ink)]/10 rounded-xl p-4">
          <Wrench className="w-5 h-5 text-orange-600 mb-2" />
          <div className="text-lg font-black text-[var(--gj-ink)]">{loading ? '…' : openWOs.length}</div>
          <div className="text-xs text-[var(--gj-ink)]/50 mt-0.5">Open requests</div>
        </div>
      </div>

      <div className="bg-white border border-[var(--gj-ink)]/10 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-2">
          <Home className="w-4 h-4 text-[var(--gj-sage)]" />
          <h2 className="font-bold text-[var(--gj-ink)] text-sm">Your home</h2>
        </div>
        <p className="text-sm text-[var(--gj-ink)]/65 leading-relaxed">
          Oak Street Residences — request maintenance, message the office, and keep lease updates in one place.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {ACTIONS.map((action) => (
          <Link
            key={action.path}
            to={action.path}
            className="bg-white border border-[var(--gj-ink)]/10 rounded-xl p-3 hover:border-[var(--gj-brass)] transition-colors"
          >
            <action.icon className="w-5 h-5 text-[var(--gj-sage)] mb-2" />
            <div className="font-bold text-sm text-[var(--gj-ink)]">{action.label}</div>
            <div className="text-[10px] text-[var(--gj-ink)]/45 mt-0.5">{action.desc}</div>
          </Link>
        ))}
      </div>

      <div className="bg-white border border-[var(--gj-ink)]/10 rounded-xl p-4">
        <h2 className="font-bold text-[var(--gj-ink)] text-sm mb-3">Recent updates</h2>
        {loading ? (
          <p className="text-sm text-[var(--gj-ink)]/45">Loading…</p>
        ) : messages.length === 0 && openWOs.length === 0 ? (
          <p className="text-sm text-[var(--gj-ink)]/45">No new messages or requests.</p>
        ) : (
          <ul className="space-y-2">
            {openWOs.slice(0, 3).map((wo) => (
              <li key={wo.id} className="text-sm">
                <span className="font-semibold text-[var(--gj-ink)]">{wo.title || 'Maintenance request'}</span>
                <span className="text-[var(--gj-ink)]/45"> · {wo.status}</span>
              </li>
            ))}
            {messages.slice(0, 3).map((m) => (
              <li key={m.id} className="text-sm text-[var(--gj-ink)]/70 truncate">
                {m.subject || m.body || 'Message from your property team'}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
