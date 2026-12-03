import React, { useEffect, useMemo, useState } from 'react';
import { usePrefillSearchFromUrl } from '@/lib/usePrefillSearchFromUrl';
import { api } from '@/api/apiClient';
import { Plus, Search, Edit, Trash2, FileText, Send, DollarSign, Clock3, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import InvoiceModal from '@/components/fleet/InvoiceModal';
import InvoiceDetail from '@/components/fleet/InvoiceDetail';
import { isFleetCoAdmin, filterByCustomerId } from '@/lib/roles';

const STATUS_STYLES = {
  draft: 'bg-slate-100 text-slate-700 ring-slate-200',
  sent: 'bg-sky-50 text-sky-800 ring-sky-200',
  paid: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  overdue: 'bg-rose-50 text-rose-800 ring-rose-200',
};

const money = (n) => `$${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function Invoices() {
  const [user, setUser] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [users, setUsers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  usePrefillSearchFromUrl(setSearch);
  const [statusFilter, setStatusFilter] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [editInvoice, setEditInvoice] = useState(null);
  const [viewInvoice, setViewInvoice] = useState(null);

  useEffect(() => {
    api.auth.me().then(async (u) => {
      setUser(u);
      await fetchData(u);
    });
  }, []);

  const fetchData = async (u) => {
    setLoading(true);
    const [inv, vs, us, cs] = await Promise.all([
      api.entities.Invoice.list('-created_date', 200),
      api.entities.Vehicle.list(),
      api.entities.User.list(),
      api.entities.Customer.list(),
    ]);
    setInvoices(filterByCustomerId(inv, u));
    setVehicles(vs);
    setUsers(us);
    setCustomers(cs);
    setLoading(false);
  };

  const handleDelete = async (id) => {
    if (!confirm('Delete this invoice?')) return;
    await api.entities.Invoice.delete(id);
    setInvoices((prev) => prev.filter((i) => i.id !== id));
  };

  const handleSave = async (data) => {
    if (editInvoice) {
      const updated = await api.entities.Invoice.update(editInvoice.id, data);
      setInvoices((prev) => prev.map((i) => (i.id === editInvoice.id ? updated : i)));
    } else {
      const created = await api.entities.Invoice.create(data);
      setInvoices((prev) => [created, ...prev]);
    }
    setShowModal(false);
    setEditInvoice(null);
  };

  const handleSendNotification = async (inv) => {
    await api.functions.invoke('sendNotification', { type: 'invoice_sent', entityId: inv.id });
    alert(`Email notification sent for Invoice #${inv.invoice_number}`);
  };

  const isAdmin = isFleetCoAdmin(user?.role) || user?.role === 'admin';
  const customerName = (id) => {
    const c = customers.find((x) => x.id === id);
    if (c) return c.company_name || c.contact_name;
    return users.find((u) => u.id === id)?.full_name || '—';
  };
  const getVehicle = (id) => vehicles.find((v) => v.id === id);

  const filtered = useMemo(() => invoices.filter((i) => {
    const q = search.toLowerCase();
    const matchSearch = !search
      || i.invoice_number?.toLowerCase().includes(q)
      || customerName(i.customer_id)?.toLowerCase().includes(q)
      || String(i.type || '').toLowerCase().includes(q);
    const matchStatus = statusFilter === 'all' || i.status === statusFilter;
    return matchSearch && matchStatus;
  }), [invoices, search, statusFilter, customers, users]);

  const totalDue = filtered.filter((i) => ['sent', 'overdue'].includes(i.status)).reduce((s, i) => s + (i.total || 0), 0);
  const totalPaid = filtered.filter((i) => i.status === 'paid').reduce((s, i) => s + (i.total || 0), 0);
  const draftCount = filtered.filter((i) => i.status === 'draft').length;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (viewInvoice) {
    return (
      <InvoiceDetail
        invoice={viewInvoice}
        users={users}
        vehicles={vehicles}
        onBack={() => setViewInvoice(null)}
      />
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Invoices</h1>
          <p className="text-sm text-slate-500 mt-1">
            {filtered.length} shown · clean billing for fleet work, fuel, and parts
          </p>
        </div>
        {isAdmin && (
          <Button
            onClick={() => { setEditInvoice(null); setShowModal(true); }}
            className="bg-amber-500 hover:bg-amber-400 text-slate-900 font-bold"
          >
            <Plus className="w-4 h-4 mr-2" /> New invoice
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl border border-rose-100 bg-gradient-to-br from-rose-50 to-white px-4 py-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-rose-600">
            <Clock3 className="w-3.5 h-3.5" /> Outstanding
          </div>
          <div className="text-2xl font-black text-rose-800 mt-1">{money(totalDue)}</div>
        </div>
        <div className="rounded-2xl border border-emerald-100 bg-gradient-to-br from-emerald-50 to-white px-4 py-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-emerald-700">
            <CheckCircle2 className="w-3.5 h-3.5" /> Collected
          </div>
          <div className="text-2xl font-black text-emerald-800 mt-1">{money(totalPaid)}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 to-white px-4 py-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
            <DollarSign className="w-3.5 h-3.5" /> Drafts
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{draftCount}</div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input
            placeholder="Search number, customer, or type…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-11 rounded-xl border-slate-200"
          />
        </div>
        <div className="flex gap-1.5 flex-wrap">
          {['all', 'draft', 'sent', 'paid', 'overdue'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-2 rounded-xl text-xs font-bold capitalize border transition-colors ${
                statusFilter === s
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-slate-400'
              }`}
            >
              {s === 'all' ? 'All' : s}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="hidden md:grid grid-cols-12 gap-3 px-5 py-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100 bg-slate-50/80">
          <div className="col-span-3">Invoice</div>
          <div className="col-span-3">Customer / unit</div>
          <div className="col-span-2">Dates</div>
          <div className="col-span-2 text-right">Amount</div>
          <div className="col-span-2 text-right">Actions</div>
        </div>
        <div className="divide-y divide-slate-100">
          {filtered.map((inv) => {
            const vehicle = getVehicle(inv.vehicle_id);
            return (
              <div
                key={inv.id}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 px-5 py-4 items-center hover:bg-amber-50/40 cursor-pointer transition-colors"
                onClick={() => setViewInvoice(inv)}
              >
                <div className="md:col-span-3 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-black text-slate-900">#{inv.invoice_number}</span>
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ring-1 ${STATUS_STYLES[inv.status] || STATUS_STYLES.draft}`}>
                      {inv.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 capitalize">{(inv.type || 'invoice').replace(/_/g, ' ')}</div>
                </div>
                <div className="md:col-span-3 text-sm text-slate-700 min-w-0">
                  <div className="truncate font-medium">{customerName(inv.customer_id)}</div>
                  <div className="text-xs text-slate-400">{vehicle ? `Unit #${vehicle.unit_number}` : 'No unit'}</div>
                </div>
                <div className="md:col-span-2 text-xs text-slate-500">
                  <div>Issued {inv.issue_date || '—'}</div>
                  <div>Due {inv.due_date || '—'}</div>
                </div>
                <div className="md:col-span-2 md:text-right">
                  <div className="text-lg font-black text-slate-900">{money(inv.total)}</div>
                  {inv.tax > 0 && <div className="text-[11px] text-slate-400">incl. {money(inv.tax)} tax</div>}
                </div>
                <div className="md:col-span-2 md:justify-end flex gap-1" onClick={(e) => e.stopPropagation()}>
                  {isAdmin && (
                    <>
                      <Button size="icon" variant="ghost" title="Send" onClick={() => handleSendNotification(inv)}>
                        <Send className="w-4 h-4 text-sky-600" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => { setEditInvoice(inv); setShowModal(true); }}>
                        <Edit className="w-4 h-4 text-slate-500" />
                      </Button>
                      <Button size="icon" variant="ghost" onClick={() => handleDelete(inv.id)}>
                        <Trash2 className="w-4 h-4 text-rose-400" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <div className="text-center py-16 text-slate-400">
              <FileText className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p className="font-medium">No invoices match this view</p>
              <p className="text-xs mt-1">Create one or clear your filters</p>
            </div>
          )}
        </div>
      </div>

      {showModal && (
        <InvoiceModal
          invoice={editInvoice}
          vehicles={vehicles}
          users={users}
          customers={customers}
          onSave={handleSave}
          onClose={() => { setShowModal(false); setEditInvoice(null); }}
        />
      )}
    </div>
  );
}
