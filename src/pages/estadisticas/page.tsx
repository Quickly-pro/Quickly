import { formatMoney, getCurrencySymbol } from '@/lib/format';
import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line,
  PieChart, Pie, Cell, AreaChart, Area, Legend,
} from 'recharts';
import PremiumGate from '@/components/feature/PremiumGate';
import { supabase } from '@/lib/supabase';

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const COLORS = ['#f97316', '#3b82f6', '#10b981', '#8b5cf6', '#ef4444', '#f59e0b'];
const STATUS_LABELS: Record<string, string> = {
  activo: 'Activos', ausente: 'Ausentes', vacaciones: 'Vacaciones', paro_temporal: 'Paro Temporal', no_servicio: 'No Servicio',
};

function Sparkline({ data, dataKey, color }: { data: any[]; dataKey: string; color: string }) {
  return (
    <div className="h-10 w-24">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

function TrendCard({
  label, value, trend, trendLabel, color, icon, sparkData, sparkKey,
}: {
  label: string; value: string; trend: number; trendLabel: string; color: string; icon: string;
  sparkData: any[]; sparkKey: string;
}) {
  const isUp = trend >= 0;
  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-4 flex flex-col justify-between">
      <div className="flex items-center justify-between mb-3">
        <span className="text-sm text-gray-500 dark:text-slate-400">{label}</span>
        <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ backgroundColor: color + '14' }}>
          <div className="w-5 h-5 flex items-center justify-center">
            <i className={`${icon} text-lg`} style={{ color }} />
          </div>
        </div>
      </div>
      <div className="flex items-end justify-between">
        <div>
          <p className="text-2xl font-bold text-gray-800 dark:text-slate-100">{value}</p>
          <div className={`flex items-center gap-1 mt-1 ${isUp ? 'text-green-600 dark:text-green-400' : 'text-red-500 dark:text-red-400'}`}>
            <div className="w-4 h-4 flex items-center justify-center">
              <i className={`${isUp ? 'ri-arrow-up-line' : 'ri-arrow-down-line'} text-sm`} />
            </div>
            <span className="text-sm font-semibold">{isUp ? '+' : ''}{trend}%</span>
            <span className="text-xs text-gray-400 dark:text-slate-500 ml-1">{trendLabel}</span>
          </div>
        </div>
        {sparkData.length > 0 && <Sparkline data={sparkData} dataKey={sparkKey} color={color} />}
      </div>
    </div>
  );
}

function YearSelector({ selectedYear, onChange, years }: { selectedYear: number; onChange: (y: number) => void; years: number[] }) {
  return (
    <div className="flex items-center gap-1 bg-gray-100 dark:bg-slate-800 rounded-lg p-1">
      {years.map(y => (
        <button
          key={y}
          onClick={() => onChange(y)}
          className={`px-3 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap
            ${selectedYear === y ? 'bg-white dark:bg-slate-700 text-gray-800 dark:text-slate-100 shadow-sm' : 'text-gray-500 dark:text-slate-400 hover:text-gray-700 dark:hover:text-slate-200'}`}
        >
          {y}
        </button>
      ))}
    </div>
  );
}

const pct = (curr: number, prev: number) => (prev ? Math.round(((curr - prev) / prev) * 100) : 0);

export default function Estadisticas() {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [loading, setLoading] = useState(true);

  const [invoices, setInvoices] = useState<any[]>([]);
  const [fuelTickets, setFuelTickets] = useState<any[]>([]);
  const [timeRecords, setTimeRecords] = useState<any[]>([]);
  const [clients, setClients] = useState<any[]>([]);
  // Para el panel de Beneficio Neto necesitamos también las reparaciones y
  // mantenimientos de vehículos (gasto operativo real registrado por la
  // empresa). Si la empresa no los usa, saldrán en 0 — igual que con el
  // combustible, no se inventa nada.
  const [vehRepairs, setVehRepairs] = useState<any[]>([]);
  const [vehMaint, setVehMaint] = useState<any[]>([]);

  // Tarifa €/hora por defecto para estimar nóminas desde las horas fichadas.
  // El dueño puede cambiarla en Configuración; se guarda en localStorage.
  // Si no hay fichajes, la nómina estimada es 0 — no se añade coste fantasma.
  const hourRate = useMemo(() => {
    const raw = typeof window !== 'undefined' ? localStorage.getItem('quickly_hour_rate') : null;
    const n = raw ? parseFloat(raw) : NaN;
    return isFinite(n) && n > 0 ? n : 12;
  }, []);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [
      { data: inv, error: invErr },
      { data: fuel, error: fuelErr },
      { data: time, error: timeErr },
      { data: cl, error: clErr },
      { data: rep },
      { data: maint },
    ] = await Promise.all([
      supabase.from('invoices').select('id, amount, date, client, status'),
      supabase.from('fuel_tickets').select('id, liters, cost, date'),
      supabase.from('time_tracking').select('employee, total_hours, date'),
      supabase.from('clients').select('id, status'),
      supabase.from('vehicle_repairs').select('id, cost, date').then(r => r).catch(() => ({ data: [] })),
      supabase.from('vehicle_maintenance').select('id, cost_estimate, date').then(r => r).catch(() => ({ data: [] })),
    ]);
    if (invErr) console.error('Error al cargar las facturas', invErr);
    if (fuelErr) console.error('Error al cargar los tickets de combustible', fuelErr);
    if (timeErr) console.error('Error al cargar los fichajes', timeErr);
    if (clErr) console.error('Error al cargar los clientes', clErr);
    setInvoices(inv || []);
    setFuelTickets(fuel || []);
    setTimeRecords(time || []);
    setClients(cl || []);
    setVehRepairs(rep || []);
    setVehMaint(maint || []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const years = useMemo(() => {
    const ys = new Set<number>([currentYear]);
    invoices.forEach(i => { if (i.date) ys.add(new Date(i.date).getFullYear()); });
    return Array.from(ys).sort((a, b) => a - b).slice(-3);
  }, [invoices, currentYear]);

  const byYear = (dateStr: string | null, year: number) => !!dateStr && new Date(dateStr).getFullYear() === year;

  const monthlyFor = useCallback((year: number) => {
    const invMap = new Map<string, number>(); MONTHS.forEach(m => invMap.set(m, 0));
    invoices.filter(i => byYear(i.date, year)).forEach(i => {
      const m = MONTHS[new Date(i.date).getMonth()];
      invMap.set(m, (invMap.get(m) || 0) + Number(i.amount || 0));
    });

    const fuelMap = new Map<string, { litros: number; costo: number }>();
    MONTHS.forEach(m => fuelMap.set(m, { litros: 0, costo: 0 }));
    fuelTickets.filter(f => byYear(f.date, year)).forEach(f => {
      const m = MONTHS[new Date(f.date).getMonth()];
      const curr = fuelMap.get(m)!;
      fuelMap.set(m, { litros: curr.litros + Number(f.liters || 0), costo: curr.costo + Number(f.cost || 0) });
    });

    return {
      salesData: MONTHS.map(m => ({ month: m, ventas: Math.round(invMap.get(m) || 0) })),
      fuelData: MONTHS.map(m => ({ month: m, litros: Math.round(fuelMap.get(m)!.litros), costo: Math.round(fuelMap.get(m)!.costo) })),
    };
  }, [invoices, fuelTickets]);

  const current = useMemo(() => monthlyFor(selectedYear), [monthlyFor, selectedYear]);
  const previous = useMemo(() => monthlyFor(selectedYear - 1), [monthlyFor, selectedYear]);

  const totalSales = current.salesData.reduce((s, d) => s + d.ventas, 0);
  const totalSalesPrev = previous.salesData.reduce((s, d) => s + d.ventas, 0);
  const totalFuel = current.fuelData.reduce((s, d) => s + d.litros, 0);
  const totalFuelPrev = previous.fuelData.reduce((s, d) => s + d.litros, 0);

  const hoursByEmployee = useMemo(() => {
    const map = new Map<string, number>();
    timeRecords.filter(t => byYear(t.date, selectedYear) && t.employee).forEach(t => {
      map.set(t.employee, (map.get(t.employee) || 0) + Number(t.total_hours || 0));
    });
    return Array.from(map.entries()).map(([employee, horas]) => ({ employee, horas: Math.round(horas) })).sort((a, b) => b.horas - a.horas).slice(0, 8);
  }, [timeRecords, selectedYear]);

  const hoursByEmployeePrev = useMemo(() => {
    const map = new Map<string, number>();
    timeRecords.filter(t => byYear(t.date, selectedYear - 1) && t.employee).forEach(t => {
      map.set(t.employee, (map.get(t.employee) || 0) + Number(t.total_hours || 0));
    });
    return Array.from(map.values()).reduce((s, v) => s + v, 0);
  }, [timeRecords, selectedYear]);

  const totalHours = hoursByEmployee.reduce((s, d) => s + d.horas, 0);

  // ──────────────────────────────────────────────────────────────────
  // Panel de Beneficio (P&L) — todo calculado con datos reales de la BD.
  // Gastos = combustible + mantenimiento + reparaciones + nómina estimada.
  // Si una categoría no tiene registros, suma 0 (no se inventan).
  // ──────────────────────────────────────────────────────────────────
  const monthlyExpenses = useMemo(() => {
    const yr = selectedYear;
    const fuelByMonth = Array(12).fill(0);
    fuelTickets.filter(f => byYear(f.date, yr)).forEach(f => {
      fuelByMonth[new Date(f.date).getMonth()] += Number(f.cost || 0);
    });

    const repairByMonth = Array(12).fill(0);
    vehRepairs.filter(r => byYear(r.date, yr)).forEach(r => {
      repairByMonth[new Date(r.date).getMonth()] += Number(r.cost || 0);
    });

    const maintByMonth = Array(12).fill(0);
    vehMaint.filter(m => byYear(m.date, yr)).forEach(m => {
      maintByMonth[new Date(m.date).getMonth()] += Number(m.cost_estimate || 0);
    });

    // Nómina estimada = horas fichadas del mes × tarifa configurada.
    // Solo se cuenta si el empleado fichó realmente ese mes.
    const payrollByMonth = Array(12).fill(0);
    timeRecords.filter(t => byYear(t.date, yr)).forEach(t => {
      payrollByMonth[new Date(t.date).getMonth()] += Number(t.total_hours || 0) * hourRate;
    });

    return MONTHS.map((m, i) => ({
      month: m,
      combustible: Math.round(fuelByMonth[i]),
      mantenimiento: Math.round(maintByMonth[i]),
      reparaciones: Math.round(repairByMonth[i]),
      nomina: Math.round(payrollByMonth[i]),
      total: Math.round(fuelByMonth[i] + maintByMonth[i] + repairByMonth[i] + payrollByMonth[i]),
    }));
  }, [fuelTickets, vehRepairs, vehMaint, timeRecords, selectedYear, hourRate]);

  const totalExpenses = monthlyExpenses.reduce((s, m) => s + m.total, 0);
  const totalFuelCost = monthlyExpenses.reduce((s, m) => s + m.combustible, 0);
  const totalMaintCost = monthlyExpenses.reduce((s, m) => s + m.mantenimiento, 0);
  const totalRepairCost = monthlyExpenses.reduce((s, m) => s + m.reparaciones, 0);
  const totalPayroll = monthlyExpenses.reduce((s, m) => s + m.nomina, 0);

  const totalProfit = totalSales - totalExpenses;
  const profitMargin = totalSales > 0 ? (totalProfit / totalSales) * 100 : 0;

  // Mismo cálculo para el año anterior (para el trend %)
  const totalExpensesPrev = useMemo(() => {
    const yr = selectedYear - 1;
    let sum = 0;
    fuelTickets.filter(f => byYear(f.date, yr)).forEach(f => { sum += Number(f.cost || 0); });
    vehRepairs.filter(r => byYear(r.date, yr)).forEach(r => { sum += Number(r.cost || 0); });
    vehMaint.filter(m => byYear(m.date, yr)).forEach(m => { sum += Number(m.cost_estimate || 0); });
    timeRecords.filter(t => byYear(t.date, yr)).forEach(t => { sum += Number(t.total_hours || 0) * hourRate; });
    return Math.round(sum);
  }, [fuelTickets, vehRepairs, vehMaint, timeRecords, selectedYear, hourRate]);
  const totalProfitPrev = totalSalesPrev - totalExpensesPrev;

  const monthlyProfitData = useMemo(() => {
    return MONTHS.map((m, i) => {
      const ingresos = current.salesData[i]?.ventas || 0;
      const gastos = monthlyExpenses[i]?.total || 0;
      return { month: m, ingresos, gastos, beneficio: ingresos - gastos };
    });
  }, [current, monthlyExpenses]);

  // Desglose en tarta solo con categorías que tienen datos reales > 0
  const expenseBreakdown = useMemo(() => {
    const items = [
      { name: 'Combustible',   value: Math.round(totalFuelCost),   color: '#3b82f6' },
      { name: 'Nómina estim.', value: Math.round(totalPayroll),    color: '#f97316' },
      { name: 'Mantenimiento', value: Math.round(totalMaintCost),  color: '#10b981' },
      { name: 'Reparaciones',  value: Math.round(totalRepairCost), color: '#ef4444' },
    ];
    return items.filter(i => i.value > 0);
  }, [totalFuelCost, totalPayroll, totalMaintCost, totalRepairCost]);

  const clientStatusData = useMemo(() => {
    const map = new Map<string, number>();
    clients.forEach(c => { const s = c.status || 'activo'; map.set(s, (map.get(s) || 0) + 1); });
    return Array.from(map.entries()).map(([name, value]) => ({ name: STATUS_LABELS[name] || name, value }));
  }, [clients]);

  const topClients = useMemo(() => {
    const map = new Map<string, number>();
    invoices.filter(i => byYear(i.date, selectedYear)).forEach(i => {
      const c = i.client || 'Sin nombre';
      map.set(c, (map.get(c) || 0) + Number(i.amount || 0));
    });
    return Array.from(map.entries()).map(([name, ventas]) => ({ name, ventas: Math.round(ventas) })).sort((a, b) => b.ventas - a.ventas).slice(0, 8);
  }, [invoices, selectedYear]);

  const yoySalesData = useMemo(() => current.salesData.map((d, i) => ({
    month: d.month, actual: d.ventas, anterior: previous.salesData[i]?.ventas ?? 0,
  })), [current, previous]);

  const weeklyFromMonthly = useMemo(() => {
    // Aproximación de tendencia semanal a partir del acumulado mensual real
    let acc = 0, accPrev = 0;
    return current.salesData.slice(0, 8).map((d, i) => {
      acc += d.ventas / 4;
      accPrev += (previous.salesData[i]?.ventas || 0) / 4;
      return { semana: `S${i + 1}`, ventas: Math.round(acc), anterior: Math.round(accPrev) };
    });
  }, [current, previous]);

  return (
    <PremiumGate>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-800 dark:text-slate-100">Estadísticas y Reportes</h1>
            <p className="text-sm text-gray-500 dark:text-slate-400 mt-1">
              Calculado a partir de tus facturas, combustible y fichajes reales{loading && ' (cargando...)'}
            </p>
          </div>
          <YearSelector selectedYear={selectedYear} onChange={setSelectedYear} years={years} />
        </div>

        {!loading && invoices.length === 0 && fuelTickets.length === 0 && (
          <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800 rounded-xl p-5 text-center">
            <i className="ri-bar-chart-line text-2xl text-amber-500 mb-2 block" />
            <p className="text-sm font-medium text-gray-800 dark:text-slate-100">Aún no hay suficientes datos</p>
            <p className="text-xs text-gray-500 dark:text-slate-400 mt-1">Los gráficos se irán llenando según crees facturas, tickets de combustible y fichajes.</p>
          </div>
        )}

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <TrendCard label="Ventas Totales" value={`${formatMoney(totalSales, { decimals: 0 })}`} trend={pct(totalSales, totalSalesPrev)} trendLabel={`vs ${selectedYear - 1}`} color="#10b981" icon="ri-money-euro-circle-line" sparkData={weeklyFromMonthly} sparkKey="ventas" />
          <TrendCard label="Combustible" value={`${totalFuel.toLocaleString()}L`} trend={pct(totalFuel, totalFuelPrev)} trendLabel={`vs ${selectedYear - 1}`} color="#3b82f6" icon="ri-gas-station-line" sparkData={current.fuelData} sparkKey="litros" />
          <TrendCard label="Horas Trabajadas" value={`${totalHours}h`} trend={pct(totalHours, hoursByEmployeePrev)} trendLabel={`vs ${selectedYear - 1}`} color="#10b981" icon="ri-time-line" sparkData={hoursByEmployee} sparkKey="horas" />
          <TrendCard label="Clientes" value={String(clients.length)} trend={0} trendLabel="total" color="#8b5cf6" icon="ri-team-line" sparkData={[]} sparkKey="value" />
        </div>

        {/* ──────────── Panel de Beneficio (P&L) ──────────── */}
        {/* Ingresos − Gastos operativos reales. Si no hay datos, sale 0. */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-5">
          <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
            <div>
              <h3 className="font-semibold text-gray-800 dark:text-slate-100">
                Beneficio {selectedYear}
              </h3>
              <p className="text-xs text-gray-500 dark:text-slate-400 mt-0.5">
                Ingresos reales menos gastos operativos registrados
              </p>
            </div>
            <div className={`text-right ${totalProfit >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
              <p className="text-3xl font-bold">
                {totalProfit >= 0 ? '+' : ''}{formatMoney(totalProfit, { decimals: 0 })}
              </p>
              <p className="text-xs">
                Margen {profitMargin.toFixed(1)}%
                {totalProfitPrev !== 0 && (
                  <span className="ml-2 text-gray-400 dark:text-slate-500">
                    · vs {selectedYear - 1}: {totalProfitPrev >= 0 ? '+' : ''}{formatMoney(totalProfitPrev, { decimals: 0 })}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/40 bg-emerald-50/40 dark:bg-emerald-900/10 p-3">
              <p className="text-xs uppercase tracking-wide text-emerald-700 dark:text-emerald-400 font-medium">Ingresos</p>
              <p className="text-xl font-bold text-emerald-700 dark:text-emerald-300 mt-1">
                {formatMoney(totalSales, { decimals: 0 })}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">Facturas emitidas</p>
            </div>
            <div className="rounded-lg border border-red-200 dark:border-red-800/40 bg-red-50/40 dark:bg-red-900/10 p-3">
              <p className="text-xs uppercase tracking-wide text-red-700 dark:text-red-400 font-medium">Gastos</p>
              <p className="text-xl font-bold text-red-700 dark:text-red-300 mt-1">
                {formatMoney(totalExpenses, { decimals: 0 })}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">
                Combustible + nómina + mantenimiento
              </p>
            </div>
            <div className={`rounded-lg border p-3 ${totalProfit >= 0 ? 'border-emerald-200 dark:border-emerald-800/40 bg-emerald-50 dark:bg-emerald-900/20' : 'border-red-200 dark:border-red-800/40 bg-red-50 dark:bg-red-900/20'}`}>
              <p className={`text-xs uppercase tracking-wide font-medium ${totalProfit >= 0 ? 'text-emerald-800 dark:text-emerald-300' : 'text-red-800 dark:text-red-300'}`}>
                {totalProfit >= 0 ? 'Beneficio neto' : 'Pérdida neta'}
              </p>
              <p className={`text-xl font-bold mt-1 ${totalProfit >= 0 ? 'text-emerald-800 dark:text-emerald-200' : 'text-red-800 dark:text-red-200'}`}>
                {totalProfit >= 0 ? '+' : ''}{formatMoney(totalProfit, { decimals: 0 })}
              </p>
              <p className="text-[11px] text-gray-500 dark:text-slate-400 mt-0.5">Margen {profitMargin.toFixed(1)}%</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Gráfico mensual: ingresos vs gastos + línea de beneficio */}
            <div className="lg:col-span-2">
              <p className="text-xs font-medium text-gray-500 dark:text-slate-400 mb-2 uppercase tracking-wide">
                Evolución mensual
              </p>
              <div style={{ width: '100%', height: 260 }}>
                <ResponsiveContainer>
                  <AreaChart data={monthlyProfitData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" strokeOpacity={0.3} />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11 }} tickFormatter={(v) => `${getCurrencySymbol()}${(v / 1000).toFixed(0)}k`} />
                    <Tooltip formatter={(v: number, name: string) => [formatMoney(v, { decimals: 0 }), name]} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Area type="monotone" dataKey="ingresos" stroke="#10b981" fill="#10b981" fillOpacity={0.15} name="Ingresos" />
                    <Area type="monotone" dataKey="gastos"   stroke="#ef4444" fill="#ef4444" fillOpacity={0.15} name="Gastos" />
                    <Line type="monotone" dataKey="beneficio" stroke="#f97316" strokeWidth={2.5} dot={{ r: 3 }} name="Beneficio" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Desglose de gastos en tarta */}
            <div>
              <p className="text-xs font-medium text-gray-500 dark:text-slate-400 mb-2 uppercase tracking-wide">
                Desglose de gastos
              </p>
              {expenseBreakdown.length === 0 ? (
                <div className="h-[260px] flex items-center justify-center text-center text-sm text-gray-400 dark:text-slate-500">
                  Aún no has registrado gastos este año
                </div>
              ) : (
                <div style={{ width: '100%', height: 260 }}>
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={expenseBreakdown} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={45} outerRadius={85} paddingAngle={2}>
                        {expenseBreakdown.map((e, i) => <Cell key={i} fill={e.color} />)}
                      </Pie>
                      <Tooltip formatter={(v: number) => formatMoney(v, { decimals: 0 })} />
                      <Legend wrapperStyle={{ fontSize: 11 }} iconSize={8} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <p className="text-[11px] text-gray-400 dark:text-slate-500 mt-4">
            Todas las cifras salen de los datos reales registrados en Quickly.
            La <b>nómina estimada</b> se calcula con las horas fichadas × {formatMoney(hourRate, { decimals: 0 })}/h
            (puedes cambiar la tarifa en Configuración).
          </p>
        </div>

        {/* YoY */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-gray-800 dark:text-slate-100">Comparativa {selectedYear} vs {selectedYear - 1}</h3>
              <p className="text-xs text-gray-400 dark:text-slate-500 mt-0.5">Facturación real por mes</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yoySalesData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12 }} tickFormatter={(v) => `${formatMoney((v / 1000), { decimals: 0 })}k`} />
                <Tooltip formatter={(value: number, name: string) => [`${formatMoney(value, { decimals: 0 })}`, name === 'actual' ? `${selectedYear}` : `${selectedYear - 1}`]} />
                <Legend />
                <Bar dataKey="actual" fill="#f97316" radius={[6, 6, 0, 0]} name={String(selectedYear)} />
                <Bar dataKey="anterior" fill="#e2e8f0" radius={[6, 6, 0, 0]} name={String(selectedYear - 1)} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-5">
            <h3 className="font-semibold text-gray-800 dark:text-slate-100 mb-4">Ventas Mensuales</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={current.salesData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="ventas" fill="#f97316" radius={[6, 6, 0, 0]} name="Ventas" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-5">
            <h3 className="font-semibold text-gray-800 dark:text-slate-100 mb-4">Consumo de Combustible</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={current.fuelData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                  <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Area type="monotone" dataKey="litros" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.1} name="Litros" />
                  <Area type="monotone" dataKey="costo" stroke="#f97316" fill="#f97316" fillOpacity={0.1} name={`Costo (${getCurrencySymbol()})`} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-5">
            <h3 className="font-semibold text-gray-800 dark:text-slate-100 mb-4">Horas Trabajadas por Empleado</h3>
            <div className="h-64">
              {hoursByEmployee.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-gray-400 dark:text-slate-500">Sin fichajes registrados este año</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hoursByEmployee}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                    <XAxis dataKey="employee" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="horas" fill="#10b981" radius={[6, 6, 0, 0]} name="Horas" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-5">
            <h3 className="font-semibold text-gray-800 dark:text-slate-100 mb-4">Estado de Clientes</h3>
            <div className="h-64">
              {clientStatusData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-gray-400 dark:text-slate-500">Sin clientes registrados</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={clientStatusData} cx="50%" cy="50%" innerRadius={60} outerRadius={90} paddingAngle={5} dataKey="value">
                      {clientStatusData.map((_, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
            <div className="flex justify-center gap-4 flex-wrap">
              {clientStatusData.map((entry, index) => (
                <div key={entry.name} className="flex items-center gap-1.5">
                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                  <span className="text-xs text-gray-600 dark:text-slate-300">{entry.name} ({entry.value})</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Top clients */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-5">
          <h3 className="font-semibold text-gray-800 dark:text-slate-100 mb-4">Top Clientes por Facturación ({selectedYear})</h3>
          <div className="h-64">
            {topClients.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-gray-400 dark:text-slate-500">Sin facturas este año</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topClients} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" horizontal={false} />
                  <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} tickFormatter={(v) => `${getCurrencySymbol()}${v}`} />
                  <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} width={120} />
                  <Tooltip formatter={(v: number) => [`${formatMoney(v, { decimals: 0 })}`, 'Facturado']} />
                  <Bar dataKey="ventas" fill="#f97316" radius={[0, 4, 4, 0]} barSize={16} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Weekly trend */}
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-gray-100 dark:border-slate-700 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-gray-800 dark:text-slate-100">Tendencia de Ventas</h3>
              <p className="text-xs text-gray-400 dark:text-slate-500 mt-0.5">Acumulado real por periodo, comparado con el año anterior</p>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklyFromMonthly}>
                <defs>
                  <linearGradient id="colorVentas" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f97316" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#f97316" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" />
                <XAxis dataKey="semana" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12 }} tickFormatter={(v) => `${getCurrencySymbol()}${v}`} />
                <Tooltip formatter={(value: number, name: string) => [`${formatMoney(value, { decimals: 0 })}`, name === 'ventas' ? 'Actual' : 'Anterior']} />
                <Area type="monotone" dataKey="ventas" stroke="#f97316" strokeWidth={3} fill="url(#colorVentas)" name="ventas" />
                <Area type="monotone" dataKey="anterior" stroke="#cbd5e1" strokeWidth={2} strokeDasharray="6 4" fill="transparent" name="anterior" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </PremiumGate>
  );
}
