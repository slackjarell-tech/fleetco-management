import React, { useMemo } from 'react';
import { Gauge, Download, AlertTriangle, CheckCircle2, TrendingUp } from 'lucide-react';
import {
  buildUnitCostRow,
  buildFleetCostKpis,
} from '@/lib/fleetCostMetrics';

const fmt = (n) => `$${Math.round(n || 0).toLocaleString()}`;
const fmtPct = (n) => (n == null || Number.isNaN(n) ? '—' : `${Number(n).toFixed(1)}%`);
const fmtMi = (n) => (n == null || Number.isNaN(n) ? '—' : `$${Number(n).toFixed(2)}/mi`);

function inRange(dateStr, from, to) {
  if (!dateStr) return true;
  return dateStr >= from && dateStr <= to;
}

function assessCompleteness({ loads, fuel, workOrders, payroll, vehicles }) {
  const delivered = loads.filter((l) => l.status === 'delivered');
  const withRate = delivered.filter((l) => Number(l.rate) > 0).length;
  const withMiles = delivered.filter((l) => Number(l.miles) > 0 || Number(l.loaded_miles) > 0).length;
  const withDeadhead = delivered.filter((l) => l.deadhead_miles != null && l.deadhead_miles !== '').length;
  const withFsc = delivered.filter((l) => Number(l.fuel_surcharge ?? l.fsc) > 0 || Number(l.accessorial_total) > 0).length;
  const fuelWithCost = fuel.filter((f) => Number(f.total_cost) > 0 || (Number(f.gallons) > 0 && Number(f.price_per_gallon) > 0)).length;
  const fuelWithOdo = fuel.filter((f) => f.odometer_reading != null && f.odometer_reading !== '').length;
  const completedWo = workOrders.filter((w) => w.status === 'completed' && Number(w.total_cost) > 0).length;
  const payrollRows = payroll.filter((p) => Number(p.gross_pay ?? p.net_pay) > 0).length;
  const tips = [];
  if (delivered.length && withRate < delivered.length) tips.push('Add rate on every delivered load for accurate revenue.');
  if (delivered.length && withMiles < delivered.length) tips.push('Enter loaded miles on loads for true cost-per-mile.');
  if (delivered.length && withDeadhead === 0) tips.push('Add deadhead miles so break-even loaded rate is accurate.');
  if (delivered.length && withFsc === 0) tips.push('Log fuel surcharge / accessorials when collected.');
  if (fuel.length && fuelWithCost < fuel.length) tips.push('Fuel logs need gallons + price (or total cost).');
  if (fuel.length && fuelWithOdo < 2) tips.push('Add odometer readings on fuel fills for MPG tracking.');
  if (vehicles.length && completedWo === 0) tips.push('Close work orders with total cost for repair CPM.');
  if (payrollRows === 0) tips.push('Enter payroll (gross pay) so labor burden is included.');
  const scoreParts = [
    delivered.length ? withRate / delivered.length : 1,
    delivered.length ? withMiles / delivered.length : 1,
    fuel.length ? fuelWithCost / fuel.length : 1,
    vehicles.length ? Math.min(1, completedWo / Math.max(1, vehicles.length)) : 1,
  ];
  const score = Math.round((scoreParts.reduce((a, b) => a + b, 0) / scoreParts.length) * 100);
  return { tips, score, delivered: delivered.length, fuelFills: fuel.length };
}

export default function CostMetricsDashboard({
  data,
  dateFrom,
  dateTo,
  onDownloadCostReport,
  onCustomizeCostReport,
  downloading,
}) {
  const scoped = useMemo(() => {
    const from = dateFrom || '2000-01-01';
    const to = dateTo || '2099-12-31';
    const loads = (data.loads || []).filter((l) => inRange(l.pickup_date || l.delivery_date, from, to));
    const fuel = (data.fuel || []).filter((f) => inRange(f.date, from, to));
    const workOrders = (data.workOrders || []).filter((w) => inRange(w.opened_date || w.completed_date, from, to));
    const payroll = (data.payroll || []).filter((p) => inRange(p.pay_period_start || p.pay_period_end, from, to));
    const vehicles = data.vehicles || [];
    return { loads, fuel, workOrders, payroll, vehicles };
  }, [data, dateFrom, dateTo]);

  const { kpis, completeness } = useMemo(() => {
    const unitRows = scoped.vehicles.map((v) =>
      buildUnitCostRow({
        vehicle: v,
        loads: scoped.loads.filter((l) => l.assigned_vehicle_id === v.id),
        fuelLogs: scoped.fuel.filter((f) => f.vehicle_id === v.id),
        workOrders: scoped.workOrders.filter((w) => w.vehicle_id === v.id),
        payrollRecords: scoped.payroll,
      }),
    ).filter((r) => r.revenue > 0 || r.totalCost > 0 || r.milesTotal > 0);

    return {
      kpis: buildFleetCostKpis(unitRows, {
        activeTrucks: unitRows.filter((r) => r.vehicle?.status === 'active').length || unitRows.length,
      }),
      completeness: assessCompleteness(scoped),
    };
  }, [scoped]);

  const cards = [
    { label: 'Gross Revenue', value: fmt(kpis.grossRevenue), sub: 'Linehaul + FSC + accessorials' },
    { label: 'Total Cost', value: fmt(kpis.totalCost), sub: `Fuel ${fmt(kpis.fuelCost)} · Repair ${fmt(kpis.repairCost)} · Labor ${fmt(kpis.laborCost)}` },
    { label: 'Net Profit', value: fmt(kpis.netProfit), sub: `Margin ${fmtPct(kpis.profitMarginPct)}` },
    { label: 'Operating Ratio', value: fmtPct(kpis.operatingRatioPct), sub: 'Healthy 85–93%' },
    { label: 'True CPM', value: fmtMi(kpis.trueCostPerMile), sub: `All miles · ${Math.round(kpis.milesTotal || 0).toLocaleString()} mi` },
    { label: 'Break-Even Loaded', value: fmtMi(kpis.breakEvenLoadedRpm), sub: `Deadhead ${fmtPct(kpis.deadheadRatioPct)}` },
    { label: 'Fuel % of Revenue', value: fmtPct(kpis.fuelPctOfRevenuePct), sub: 'Healthy 20–28%' },
    { label: 'Maint CPM', value: fmtMi(kpis.maintenanceCpm), sub: 'Healthy $0.15–$0.25/mi' },
  ];

  return (
    <div className="bg-white border border-orange-200 rounded-2xl p-5 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h2 className="font-black text-slate-900 text-sm flex items-center gap-2">
            <Gauge className="w-4 h-4 text-orange-500" />
            Fleet Cost Metrics Dashboard
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live from your entered loads, fuel, repairs, and payroll in the selected date range.
            Data quality score: <span className="font-bold text-orange-700">{completeness.score}%</span>
          </p>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={onCustomizeCostReport}
            className="px-3 py-2 rounded-lg text-xs font-bold border border-slate-200 text-slate-700 bg-slate-50 hover:bg-slate-100"
          >
            Customize download
          </button>
          <button
            type="button"
            onClick={onDownloadCostReport}
            disabled={downloading}
            className="px-3 py-2 rounded-lg text-xs font-bold border border-orange-200 text-orange-800 bg-orange-50 hover:bg-orange-100 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            {downloading ? 'Preparing…' : 'Download cost report'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{c.label}</div>
            <div className="text-lg font-black text-slate-900 mt-0.5">{c.value}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">{c.sub}</div>
          </div>
        ))}
      </div>

      {completeness.tips.length > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-black text-amber-900 mb-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            Enter these fields for more accurate math
          </div>
          <ul className="text-xs text-amber-900/90 space-y-1 list-disc pl-4">
            {completeness.tips.slice(0, 4).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center gap-2 text-xs font-semibold text-emerald-800">
          <CheckCircle2 className="w-3.5 h-3.5" />
          Cost inputs look complete for this range — KPIs should match your entered operations data.
        </div>
      )}

      <div className="flex items-center gap-2 text-[11px] text-slate-500">
        <TrendingUp className="w-3.5 h-3.5 text-orange-500" />
        {completeness.delivered} delivered load(s) · {completeness.fuelFills} fuel fill(s) · Use Customize to pick exact columns for Excel/CSV
      </div>
    </div>
  );
}
