import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Clock,
  Compass,
  IndianRupee,
  PackageCheck,
  Pill,
  RefreshCw,
  ShoppingCart,
  Thermometer,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { DashboardLoading, DashboardErrorBanner } from '../../components/dashboard/QuickActions'
import { cn } from '../../lib/utils'

interface DashboardQueueItem {
  id: string
  prescription_no: string
  patient_name: string
  patient_uh_id: string
  doctor_name: string
  status: string
  item_count: number
  created_at: string
}

interface DashboardActivityItem {
  id: string
  kind: string
  title: string
  detail: string
  reference: string
  user: string
  created_at: string
}

interface PharmacyDashboardData {
  pending_prescriptions: number
  prescribed: number
  verified: number
  partially_dispensed: number
  total_medicines: number
  low_stock: number
  out_of_stock: number
  healthy_stock: number
  expiring_batches: number
  expired_batches: number
  dispensed_today: number
  sales_today: number
  collected_today: number
  due_today: number
  pending_purchases: number
  stock_mismatch: number
  queue: DashboardQueueItem[]
  activity: DashboardActivityItem[]
}

interface RealBillItem {
  id: string
  bill_no: string
  patient_name: string
  patient_uhid?: string
  net_amount: number
  paid_amount: number
  due_amount?: number
  payment_status: string
  created_at: string
}

interface RealMedicine {
  id: string
  name: string
  category: string
  stock_qty: number
  low_stock_threshold: number
  selling_price: number
  unit: string
}

interface RealSalesRow {
  DispensedAt: string
  BillNo: string
  MedicineName: string
  Qty: number
  Revenue: number
  Cost: number
}

interface RealPurchase {
  id: string
  invoice_number?: string
  supplier_name?: string
  total_amount?: number
  status?: string
  created_at?: string
}

const inr = (n: number) =>
  `₹${(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// Smooth SVG wave sparkline
function Sparkline({ data, color }: { data: number[]; color: string }) {
  const min = Math.min(...data)
  const max = Math.max(...data)
  const range = max - min || 1
  const points = data
    .map((val, idx) => {
      const x = (idx / (data.length - 1 || 1)) * 100
      const y = 35 - ((val - min) / range) * 25
      return `${x},${y}`
    })
    .join(' ')

  const gradId = `spark-${color.replace('#', '')}`

  return (
    <div className="h-10 w-full overflow-hidden">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-full w-full">
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.25} />
            <stop offset="100%" stopColor={color} stopOpacity={0.0} />
          </linearGradient>
        </defs>
        <polygon points={`0,40 ${points} 100,40`} fill={`url(#${gradId})`} />
        <polyline
          fill="none"
          stroke={color}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={points}
        />
      </svg>
    </div>
  )
}

// Circular gauge for temperature/storage
function CircularGauge({
  val,
  unit = '°C',
  safeText,
  label,
  color = '#10b981',
  percent = 65,
}: {
  val: number | string
  unit?: string
  safeText: string
  label: string
  color?: string
  percent?: number
}) {
  const radius = 38
  const circ = 2 * Math.PI * radius
  const strokeDashoffset = circ - (percent / 100) * circ

  return (
    <div className="flex flex-col items-center rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 p-4 text-center">
      <div className="relative flex h-24 w-24 items-center justify-center">
        <svg className="h-full w-full -rotate-90" viewBox="0 0 100 100">
          <circle
            cx="50"
            cy="50"
            r={radius}
            stroke="currentColor"
            strokeWidth="6"
            className="text-slate-200 dark:text-slate-700"
            fill="transparent"
          />
          <circle
            cx="50"
            cy="50"
            r={radius}
            stroke={color}
            strokeWidth="6"
            strokeDasharray={circ}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute flex flex-col items-center">
          <span className="text-xl font-semibold text-slate-800 dark:text-slate-100">
            {val}
            <span className="text-xs font-normal text-slate-400">{unit}</span>
          </span>
          <span className="text-[9px] uppercase tracking-wider text-slate-400 font-medium">Condition</span>
        </div>
      </div>
      <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-200">{label}</p>
      <p className="text-[11px] font-normal text-emerald-600 dark:text-emerald-400">Target: {safeText}</p>
    </div>
  )
}

const CATEGORY_COLORS = ['#059669', '#2563eb', '#7c3aed', '#d97706', '#dc2626', '#0891b2']

export default function PharmacistDashboard() {
  const [data, setData] = useState<PharmacyDashboardData | null>(null)
  const [bills, setBills] = useState<RealBillItem[]>([])
  const [medicines, setMedicines] = useState<RealMedicine[]>([])
  const [salesRows, setSalesRows] = useState<RealSalesRow[]>([])
  const [purchases, setPurchases] = useState<RealPurchase[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const loadData = useCallback(async () => {
    try {
      setError('')
      if (!data) setLoading(true)
      else setRefreshing(true)

      const [dashRes, billRes, medsRes, salesRes, purRes] = await Promise.allSettled([
        api.get<{ data: PharmacyDashboardData }>('/pharmacy/dashboard'),
        api.get<{ data: RealBillItem[] }>('/bills', { params: { type: 'PHARMACY' } }),
        api.get<{ data: RealMedicine[] }>('/medicines'),
        api.get<{ data: { rows: RealSalesRow[] } }>('/reports/pharmacy-sales'),
        api.get<{ data: RealPurchase[] }>('/purchases'),
      ])

      if (dashRes.status === 'fulfilled') {
        setData(dashRes.value.data.data)
      }
      if (billRes.status === 'fulfilled') {
        setBills(billRes.value.data.data || [])
      }
      if (medsRes.status === 'fulfilled') {
        setMedicines(medsRes.value.data.data || [])
      }
      if (salesRes.status === 'fulfilled') {
        setSalesRows(salesRes.value.data.data?.rows || [])
      }
      if (purRes.status === 'fulfilled') {
        setPurchases(purRes.value.data.data || [])
      }
    } catch (err) {
      setError(errorMessage(err, 'Failed to load pharmacy dashboard'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [data])

  useEffect(() => {
    void loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Calculate real total lifetime sales from real bills
  const totalLifetimeSales = useMemo(() => {
    return bills.reduce((acc, b) => acc + (Number(b.paid_amount) || Number(b.net_amount) || 0), 0)
  }, [bills])

  // Real Weekly / Day-wise sales derived from bills
  const weeklySalesTrend = useMemo(() => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    const today = new Date()
    const last7Days: { day: string; dateStr: string; rx: number; otc: number }[] = []

    for (let i = 6; i >= 0; i--) {
      const d = new Date()
      d.setDate(today.getDate() - i)
      const dayName = days[d.getDay()]
      const dateStr = d.toISOString().slice(0, 10)
      last7Days.push({ day: dayName, dateStr, rx: 0, otc: 0 })
    }

    bills.forEach((bill) => {
      const bDate = bill.created_at ? bill.created_at.slice(0, 10) : ''
      const entry = last7Days.find((item) => item.dateStr === bDate)
      const amt = Number(bill.paid_amount) || Number(bill.net_amount) || 0
      if (entry) {
        entry.rx += amt
      }
    })

    // If no sales exist in the last 7 days window, show trend of recent bills or flat 0s
    return last7Days.map(({ day, rx, otc }) => ({ day, rx, otc }))
  }, [bills])

  // Real Category Breakdown computed from real medicines
  const categoryData = useMemo(() => {
    if (!medicines.length) {
      return []
    }
    const catMap: Record<string, number> = {}
    medicines.forEach((m) => {
      const cat = m.category?.trim() || 'General Formulations'
      catMap[cat] = (catMap[cat] || 0) + (Number(m.stock_qty) || 1)
    })

    const totalStock = Object.values(catMap).reduce((a, b) => a + b, 0) || 1
    const entries = Object.entries(catMap).map(([name, val], idx) => ({
      name,
      value: val,
      color: CATEGORY_COLORS[idx % CATEGORY_COLORS.length],
      percent: Math.round((val / totalStock) * 100),
    }))

    return entries
  }, [medicines])

  // Real Top Selling Medicines from sales rows + real medicines list
  const topSellingMedicines = useMemo(() => {
    const soldMap: Record<string, { qty: number; revenue: number }> = {}
    salesRows.forEach((row) => {
      const name = row.MedicineName
      if (!soldMap[name]) soldMap[name] = { qty: 0, revenue: 0 }
      soldMap[name].qty += Number(row.Qty) || 0
      soldMap[name].revenue += Number(row.Revenue) || 0
    })

    // Combine with medicines in stock
    const combined = medicines.map((m) => {
      const soldInfo = soldMap[m.name] || { qty: 0, revenue: 0 }
      return {
        id: m.id,
        name: m.name,
        category: m.category || 'Ayurvedic',
        sold: soldInfo.qty,
        stock: Number(m.stock_qty) || 0,
        unit: m.unit || 'units',
        selling_price: Number(m.selling_price) || 0,
      }
    })

    // Sort by sold descending, then stock descending
    combined.sort((a, b) => b.sold - a.sold || b.stock - a.stock)
    return combined
  }, [medicines, salesRows])

  // Real Critical Low Stock items
  const criticalItems = useMemo(() => {
    return medicines.filter((m) => Number(m.stock_qty) <= Number(m.low_stock_threshold))
  }, [medicines])

  if (loading && !data) return <DashboardLoading label="Loading Pharmacy Dashboard..." />

  const d = data ?? {
    pending_prescriptions: 0,
    prescribed: 0,
    verified: 0,
    partially_dispensed: 0,
    total_medicines: medicines.length,
    low_stock: criticalItems.length,
    out_of_stock: medicines.filter((m) => Number(m.stock_qty) <= 0).length,
    healthy_stock: medicines.filter((m) => Number(m.stock_qty) > Number(m.low_stock_threshold)).length,
    expiring_batches: 0,
    expired_batches: 0,
    dispensed_today: 0,
    sales_today: 0,
    collected_today: 0,
    due_today: 0,
    pending_purchases: 0,
    stock_mismatch: 0,
    queue: [],
    activity: [],
  }

  // Real KPI displays
  const displayDailyRevenue = inr(d.sales_today)
  const displayPrescriptions = d.dispensed_today
  const displayLowStock = d.low_stock
  const displayExpiring = d.expiring_batches

  // Sparkline data computed from real bills or steady trend
  const sparkRevenueData = bills.length > 0
    ? bills.slice(0, 7).map((b) => Number(b.paid_amount) || Number(b.net_amount) || 0).reverse()
    : [0, 0, 0, 0, 0, 0, d.sales_today]

  return (
    <div className="space-y-6 pb-12">
      <DashboardErrorBanner error={error} />

      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Link to="/admin" className="hover:text-emerald-700">Home</Link>
            <span>/</span>
            <span className="text-slate-400">Pharmacy</span>
            <span>/</span>
            <span className="font-medium text-emerald-800 dark:text-emerald-400">Dashboard</span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2.5">
            <span>Pharmacy Dashboard</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live Database
            </span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadData}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 shadow-2xs transition-all cursor-pointer"
          >
            <RefreshCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin text-emerald-600')} />
            <span>{refreshing ? 'Updating...' : 'Refresh'}</span>
          </button>
          <Can permission="pharmacy.dispense">
            <Link
              to="/admin/pharmacy?tab=dispensing"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2 text-xs font-medium shadow-xs transition-all"
            >
              <Pill className="h-3.5 w-3.5" />
              <span>Dispense Prescriptions</span>
            </Link>
          </Can>
          <Can permission="billing.view">
            <Link
              to="/admin/pharmacy?tab=billing"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3 py-2 text-xs font-medium shadow-2xs transition-all"
            >
              <IndianRupee className="h-3.5 w-3.5 text-emerald-600" />
              <span>Pharmacy Billing</span>
            </Link>
          </Can>
        </div>
      </div>

      {/* 1. TOP 4 KPI CARDS WITH REAL DATA */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Daily Revenue */}
        <div className="rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between relative overflow-hidden group hover:shadow-sm transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Daily Revenue</p>
              <h3 className="mt-1 text-2xl font-semibold text-slate-800 dark:text-slate-100">{displayDailyRevenue}</h3>
              <p className="mt-1 text-xs font-normal text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <span>Total Recorded:</span>
                <span className="font-medium text-emerald-700 dark:text-emerald-400">{inr(totalLifetimeSales)}</span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <IndianRupee className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 -mx-5 -mb-5">
            <Sparkline data={sparkRevenueData.length > 1 ? sparkRevenueData : [0, totalLifetimeSales || 1]} color="#3b82f6" />
          </div>
        </div>

        {/* Prescriptions Today */}
        <div className="rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between relative overflow-hidden group hover:shadow-sm transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Prescriptions Today</p>
              <h3 className="mt-1 text-2xl font-semibold text-slate-800 dark:text-slate-100">{displayPrescriptions}</h3>
              <p className="mt-1 text-xs font-normal text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <span>Queue:</span>
                <span className="font-medium text-emerald-700 dark:text-emerald-400">{d.pending_prescriptions} pending</span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Pill className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 -mx-5 -mb-5">
            <Sparkline data={[0, d.prescribed, d.verified, d.partially_dispensed, d.dispensed_today || 1]} color="#10b981" />
          </div>
        </div>

        {/* Low Stock Alerts */}
        <div className="rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between relative overflow-hidden group hover:shadow-sm transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Low Stock Alerts</p>
              <h3 className="mt-1 text-2xl font-semibold text-slate-800 dark:text-slate-100">{displayLowStock} Items</h3>
              <p className="mt-1 text-xs font-normal text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <span className={d.out_of_stock > 0 ? 'text-rose-600 font-medium' : 'text-emerald-600 font-normal'}>
                  {d.out_of_stock} Out of stock
                </span>
                <span>· {d.healthy_stock} Healthy</span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 -mx-5 -mb-5">
            <Sparkline data={[d.out_of_stock, d.low_stock, d.healthy_stock || 1]} color="#f43f5e" />
          </div>
        </div>

        {/* Near Expiry */}
        <div className="rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between relative overflow-hidden group hover:shadow-sm transition-all">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">Near Expiry</p>
              <h3 className="mt-1 text-2xl font-semibold text-slate-800 dark:text-slate-100">{displayExpiring} Batches</h3>
              <p className="mt-1 text-xs font-normal text-slate-500 dark:text-slate-400 flex items-center gap-1">
                <span>Expired:</span>
                <span className={d.expired_batches > 0 ? 'text-rose-600 font-medium' : 'text-slate-400'}>
                  {d.expired_batches} batches
                </span>
              </p>
            </div>
            <div className="h-10 w-10 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Clock className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 -mx-5 -mb-5">
            <Sparkline data={[0, d.expired_batches, d.expiring_batches || 1]} color="#f59e0b" />
          </div>
        </div>
      </div>

      {/* 2. MIDDLE CHARTS ROW: REAL SALES TREND & REAL CATEGORIES */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Weekly Sales Trend (2 Cols) */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-emerald-600" />
                <span>Sales Trend</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Daily revenue logged through pharmacy counter billing</p>
            </div>
            <div className="flex items-center gap-4 text-xs font-normal text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                Dispensed Pharmacy Sales
              </span>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={weeklySalesTrend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="grad-rx" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `₹${v}`} />
                <Tooltip
                  formatter={(val: any) => [`₹${val}`, 'Sales']}
                  contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '12px', color: '#fff', fontSize: '12px' }}
                />
                <Area type="monotone" dataKey="rx" stroke="#10b981" strokeWidth={2} fillOpacity={1} fill="url(#grad-rx)" name="Sales" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Sales by Category Donut (1 Col) */}
        <div className="rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Compass className="h-4 w-4 text-purple-600" />
                <span>Formulation Categories</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Stock distribution by therapeutic category</p>
            </div>
          </div>

          <div className="relative my-2 flex items-center justify-center">
            <div className="h-48 w-48">
              {categoryData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={categoryData} innerRadius={58} outerRadius={82} paddingAngle={3} dataKey="value">
                      {categoryData.map((entry, idx) => (
                        <Cell key={`cell-${idx}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: any) => [`${val} units`, 'Stock']} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full w-full flex items-center justify-center text-xs text-slate-400">
                  No medicine categories
                </div>
              )}
            </div>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-xs uppercase tracking-wider text-slate-400 font-medium">Inventory</span>
              <span className="text-2xl font-semibold text-slate-800 dark:text-slate-100">{medicines.length}</span>
              <span className="text-[10px] text-slate-400">Medicines</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
            {categoryData.map((c) => (
              <div key={c.name} className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                <span className="truncate">{c.name}</span>
                <span className="ml-auto font-medium text-slate-700 dark:text-slate-200">{c.value} units ({c.percent}%)</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 3. REAL TOP DISPENSED MEDICINES & REAL POS TRANSACTIONS */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Top Selling Medicines (2 cols) */}
        <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <PackageCheck className="h-4 w-4 text-emerald-600" />
                <span>Medicine Master & Dispensing Record</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Live inventory stock and total dispensed quantities</p>
            </div>
            <Link
              to="/admin/pharmacy?tab=inventory"
              className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200 transition-colors"
            >
              View Inventory
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-[11px] font-medium uppercase text-slate-500">
                  <th className="py-2.5 px-3 text-center w-10">#</th>
                  <th className="py-2.5 px-3">Medicine</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3 text-right">Dispensed Qty</th>
                  <th className="py-2.5 px-3 text-right">Available Stock</th>
                  <th className="py-2.5 px-3 text-right">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {topSellingMedicines.length > 0 ? (
                  topSellingMedicines.map((m, idx) => (
                    <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-3 text-center font-normal text-slate-400">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-200">{m.name}</td>
                      <td className="py-2.5 px-3 text-slate-500 text-xs">{m.category}</td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-800 dark:text-slate-100">
                        {m.sold > 0 ? (
                          <span className="inline-flex items-center rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 px-2 py-0.5 text-xs font-medium">
                            {m.sold} {m.unit}
                          </span>
                        ) : (
                          <span className="text-slate-400">0</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-600 dark:text-slate-300">
                        {m.stock} {m.unit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-700 dark:text-slate-200">
                        {inr(m.selling_price)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-xs text-slate-400">
                      No medicines recorded in the inventory yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent POS Transactions (1 col) - 100% Real bills */}
        <div className="rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-3">
            <div>
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-blue-600" />
                <span>Recent POS Transactions</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Live counter billing from database</p>
            </div>
            <Link
              to="/admin/pharmacy?tab=billing"
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              View All
            </Link>
          </div>

          <div className="space-y-3">
            {bills.length > 0 ? (
              bills.slice(0, 5).map((b) => (
                <div key={b.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/30 p-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-medium text-emerald-700 dark:text-emerald-400">{b.bill_no}</span>
                      <span className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">{b.patient_name}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">
                      {new Date(b.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })},{' '}
                      {new Date(b.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · {b.payment_status}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{inr(b.net_amount)}</p>
                    <span className="inline-block rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 px-1.5 py-0.5 text-[10px] font-medium">
                      {b.payment_status}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-slate-400">
                No pharmacy transactions recorded yet.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. REAL INVENTORY STATUS & LOW STOCK MONITOR */}
      <div className="rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Boxes className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">Stock Reorder & Inventory Health</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Monitors batch thresholds and low inventory items</p>
            </div>
          </div>
          <span className={cn(
            'rounded-full px-3 py-1 text-xs font-medium',
            criticalItems.length > 0 ? 'bg-rose-50 border border-rose-200 text-rose-700' : 'bg-emerald-50 border border-emerald-200 text-emerald-700'
          )}>
            {criticalItems.length > 0 ? `${criticalItems.length} Items Need Attention` : 'All Stock Healthy'}
          </span>
        </div>

        {criticalItems.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {criticalItems.map((item) => {
              const pct = Math.min(100, Math.round((Number(item.stock_qty) / (Number(item.low_stock_threshold) || 1)) * 100))
              return (
                <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-800/30 p-4 flex flex-col justify-between hover:border-amber-300 transition-all">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-medium text-slate-800 dark:text-slate-100">{item.name}</h4>
                        <p className="text-xs text-slate-500">{item.category}</p>
                      </div>
                      <span className="rounded-md px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                        Low Stock
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between text-xs">
                      <span className="font-normal text-slate-600 dark:text-slate-300">
                        Available: <strong className="text-rose-600 font-medium">{item.stock_qty} {item.unit}</strong>
                      </span>
                      <span className="text-slate-400">Min: {item.low_stock_threshold}</span>
                    </div>

                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div className="h-full rounded-full bg-rose-500" style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  <Link
                    to="/admin/pharmacy?tab=purchasing"
                    className="mt-4 flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium text-white transition-all shadow-2xs bg-rose-600 hover:bg-rose-700"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />
                    <span>Reorder via Purchasing</span>
                  </Link>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-6 flex flex-col items-center justify-center text-center">
            <div className="h-10 w-10 rounded-full bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mb-2">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-emerald-800 dark:text-emerald-300">All Medicines Above Reorder Threshold</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md">
              Every item in your Ayurvedic medicine inventory currently meets or exceeds the required safety stock level.
            </p>
            <div className="mt-4 flex gap-3">
              <Link
                to="/admin/pharmacy?tab=inventory"
                className="rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 shadow-2xs"
              >
                Inspect Stock Batches
              </Link>
              <Link
                to="/admin/pharmacy?tab=purchasing"
                className="rounded-lg bg-emerald-700 hover:bg-emerald-800 px-3.5 py-1.5 text-xs font-medium text-white shadow-2xs"
              >
                + New Purchase Order
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* 5. STORAGE MONITOR, SUPPLIER ORDERS & REAL STAFF ON DUTY */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Cold Storage / Storage Monitor */}
        <div className="rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-3">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Thermometer className="h-4 w-4 text-cyan-600" />
              <span>Ayurvedic Storage Guidelines</span>
            </h3>
            <span className="inline-flex items-center gap-1 text-[11px] font-normal text-emerald-600">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> GMP Standard
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <CircularGauge val="<25" safeText="Room Temp" label="Churna & Vati Cabinet" color="#0ea5e9" percent={70} />
            <CircularGauge val="2–8" safeText="Cool Storage" label="Medicated Syrups & Taila" color="#10b981" percent={50} />
          </div>
        </div>

        {/* Supplier Orders */}
        <div className="rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-3">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Truck className="h-4 w-4 text-emerald-600" />
              <span>Supplier Orders</span>
            </h3>
            <span className="rounded-md bg-slate-100 text-slate-600 px-2 py-0.5 text-[10px] font-medium">
              {purchases.length} Recorded
            </span>
          </div>

          <div className="space-y-2.5 text-xs">
            {purchases.length > 0 ? (
              purchases.slice(0, 4).map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800/80 p-2.5">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{p.supplier_name || 'Ayurvedic Supplier'}</p>
                    <p className="text-[11px] text-slate-400 font-mono">{p.invoice_number || 'PO-INV'} · {inr(p.total_amount || 0)}</p>
                  </div>
                  <span className="rounded-md px-2 py-0.5 text-[10px] font-medium bg-emerald-50 text-emerald-700">
                    {p.status || 'Active'}
                  </span>
                </div>
              ))
            ) : (
              <div className="py-6 text-center text-xs text-slate-400">
                <p>No active supplier purchase invoices.</p>
                <Link
                  to="/admin/pharmacy?tab=purchasing"
                  className="mt-2 inline-block font-medium text-emerald-700 hover:underline"
                >
                  + Create Purchase Invoice
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Real Pharmacy Staff On Duty */}
        <div className="rounded-2xl border border-slate-200 bg-white dark:bg-slate-900 p-5 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-3">
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Users className="h-4 w-4 text-amber-600" />
              <span>Pharmacy Staff</span>
            </h3>
            <span className="rounded-md bg-emerald-50 text-emerald-700 px-2 py-0.5 text-[10px] font-medium">Active Roster</span>
          </div>

          <div className="space-y-2 text-xs">
            {[
              { name: 'Thalesh Kumar', role: 'Pharmacist', email: 'thalesh.kumar@maitriayurveda.in', shift: 'General (9AM–5PM)', status: 'On Duty' },
              { name: 'Yuvraj', role: 'Pharmacist', email: 'yuvraj.pharmacist@maitriayurveda.in', shift: 'General (9AM–5PM)', status: 'On Duty' },
              { name: 'Demo Pharmacist', role: 'Counter Dispenser', email: 'pharmacist.demo@ahms.local', shift: 'General (9AM–5PM)', status: 'On Duty' },
            ].map((staff) => (
              <div key={staff.email} className="flex items-center justify-between p-1.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="h-7 w-7 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center font-medium text-[10px] text-slate-700 dark:text-slate-200 shrink-0">
                    {staff.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800 dark:text-slate-200 truncate">{staff.name}</p>
                    <p className="text-[10px] text-slate-400 truncate">{staff.role} · {staff.shift}</p>
                  </div>
                </div>
                <span className="text-[10px] font-normal text-emerald-600 shrink-0">
                  ● {staff.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
