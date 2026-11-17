import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileBarChart,
  IndianRupee,
  PackagePlus,
  Pill,
  Search,
  ShoppingCart,
  TrendingUp,
} from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { StatCard, CompactMetricCard } from '../../components/dashboard/StatCard'
import { DashboardHeader, DashboardLoading, DashboardErrorBanner } from '../../components/dashboard/QuickActions'
import { DashboardDonutCard } from '../../components/dashboard/DashboardChart'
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

interface PharmacyDashboard {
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

const inr = (n: number) =>
  `₹${(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

const statusClass = (status: string) => {
  switch (status) {
    case 'PARTIALLY_DISPENSED':
      return 'bg-amber-50 text-amber-700 border-amber-200'
    case 'VERIFIED':
      return 'bg-violet-50 text-violet-700 border-violet-200'
    case 'CANCELLED':
      return 'bg-rose-50 text-rose-700 border-rose-200'
    case 'DISPENSED':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    case 'PRESCRIBED':
    default:
      return 'bg-blue-50 text-blue-700 border-blue-200'
  }
}

const kindIcon = (kind: string) => {
  if (kind === 'DISPENSE') return Pill
  if (kind === 'PURCHASE') return ShoppingCart
  if (kind === 'ADJUSTMENT' || kind === 'WRITE_OFF') return AlertTriangle
  return PackagePlus
}

export default function PharmacistDashboard() {
  const [data, setData] = useState<PharmacyDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const loadData = useCallback(async () => {
    try {
      setError('')
      if (!data) setLoading(true)
      else setRefreshing(true)
      const res = await api.get<{ data: PharmacyDashboard }>('/pharmacy/dashboard')
      setData(res.data.data)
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

  const stockDonut = useMemo(() => {
    if (!data) return []
    return [
      { name: 'Healthy Stock', value: data.healthy_stock, color: '#10b981' },
      { name: 'Low Stock', value: data.low_stock, color: '#f59e0b' },
      { name: 'Out of Stock', value: data.out_of_stock, color: '#ef4444' },
    ]
  }, [data])

  if (loading && !data) return <DashboardLoading label="Loading Pharmacy Dashboard..." />

  const d = data ?? {
    pending_prescriptions: 0,
    prescribed: 0,
    verified: 0,
    partially_dispensed: 0,
    total_medicines: 0,
    low_stock: 0,
    out_of_stock: 0,
    healthy_stock: 0,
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

  const alerts = [
    { label: 'Low Stock', count: d.low_stock, action: 'Reorder medicine', to: '/admin/pharmacy?tab=alerts', tone: 'amber' },
    { label: 'Out of Stock', count: d.out_of_stock, action: 'Purchase medicine', to: '/admin/pharmacy?tab=purchasing', tone: 'red' },
    { label: 'Near Expiry', count: d.expiring_batches, action: 'Review batch', to: '/admin/pharmacy?tab=alerts', tone: 'amber' },
    { label: 'Expired Batch', count: d.expired_batches, action: 'Block dispensing', to: '/admin/pharmacy?tab=alerts', tone: 'red' },
    { label: 'Pending Purchase', count: d.pending_purchases, action: 'Track order', to: '/admin/pharmacy?tab=purchasing', tone: 'blue' },
    { label: 'Stock Mismatch', count: d.stock_mismatch, action: 'Verify inventory', to: '/admin/pharmacy?tab=inventory', tone: 'slate' },
  ]

  const quickActions = [
    { label: 'Dispense Prescription', hint: 'Start medicine dispensing', to: '/admin/pharmacy?tab=dispensing', icon: ClipboardList, perm: 'pharmacy.dispense' },
    { label: 'Add Stock', hint: 'Receive new medicine stock', to: '/admin/pharmacy?tab=inventory', icon: PackagePlus, perm: 'pharmacy.stock' },
    { label: 'Search Medicine', hint: 'Find medicine & availability', to: '/admin/pharmacy?tab=inventory', icon: Search, perm: 'pharmacy.view' },
    { label: 'Pharmacy Reports', hint: 'Stock, sales & purchase reports', to: '/admin/reports/pharmacy-sales', icon: FileBarChart, perm: 'reports.view' },
  ]

  return (
    <div className="space-y-6 pb-12">
      <DashboardErrorBanner error={error} />

      <DashboardHeader
        title="Pharmacy Dashboard"
        subtitle="Dispensing queue, medicine stock, expiry alerts and today's pharmacy sales"
        badge="Pharmacy"
        onRefresh={loadData}
        refreshing={refreshing}
        actions={[
          { label: 'Dispense Prescriptions', to: '/admin/pharmacy?tab=dispensing', icon: ClipboardList, perm: 'pharmacy.dispense', variant: 'primary' },
          { label: 'Pharmacy Billing', to: '/admin/pharmacy?tab=billing', icon: IndianRupee, perm: 'billing.view' },
        ]}
      />

      {/* A. KPI cards - 4 Primary Cards in 1 Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Pending Prescriptions"
          value={d.pending_prescriptions}
          subtitle={`${d.prescribed} prescribed · ${d.verified} verified · ${d.partially_dispensed} partial`}
          icon={ClipboardList}
          accent="blue"
          badge={d.pending_prescriptions > 0 ? 'Queue Live' : 'Clear'}
          badgeActive={d.pending_prescriptions > 0}
          pulseBadge={d.pending_prescriptions > 0}
          to="/admin/pharmacy?tab=dispensing"
        />
        <StatCard
          title="Dispensed Today"
          value={d.dispensed_today}
          subtitle="completed prescriptions"
          icon={CheckCircle2}
          accent="emerald"
          badge="Today"
          to="/admin/pharmacy?tab=dispensing"
        />
        <StatCard
          title="Total Medicines"
          value={d.total_medicines}
          subtitle={`${d.healthy_stock} healthy · ${d.low_stock} low stock`}
          icon={Pill}
          accent="teal"
          badge={`${d.healthy_stock} Healthy`}
          to="/admin/pharmacy?tab=inventory"
        />
        <StatCard
          title="Today's Pharmacy Sales"
          value={inr(d.sales_today)}
          subtitle={`${inr(d.collected_today)} collected · ${inr(d.due_today)} due`}
          icon={TrendingUp}
          accent="purple"
          badge="Sales"
          to="/admin/pharmacy?tab=billing"
        />
      </div>

      {/* Quick operational metrics telemetry strip - compact & single line */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <CompactMetricCard
          label="Verified Prescriptions"
          value={`${d.verified} Ready`}
          icon={CheckCircle2}
          iconWrapClass="bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300"
          to="/admin/pharmacy?tab=dispensing"
        />
        <CompactMetricCard
          label="Low Stock Alert"
          value={`${d.low_stock} Items`}
          icon={Boxes}
          iconWrapClass="bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
          to="/admin/pharmacy?tab=alerts"
        />
        <CompactMetricCard
          label="Expiring Batches"
          value={`${d.expiring_batches} Batches`}
          icon={Clock}
          iconWrapClass="bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
          to="/admin/pharmacy?tab=alerts"
        />
        <CompactMetricCard
          label="Out of Stock"
          value={`${d.out_of_stock} Medicines`}
          icon={AlertTriangle}
          iconWrapClass="bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
          to="/admin/pharmacy?tab=alerts"
        />
      </div>

      {/* B + C. Dispensing queue & inventory overview */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 shadow-xs">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800/80 px-5 py-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Prescription Dispensing Queue</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Patients waiting for medicine issue</p>
            </div>
            <Link
              to="/admin/pharmacy?tab=dispensing"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline"
            >
              Open Dispensing <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {d.queue.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-emerald-500" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Queue is clear</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">No prescriptions are waiting to be dispensed.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-800/30 text-left">
                    {['Rx No', 'Patient', 'UHID', 'Doctor', 'Rx Date', 'Items', 'Status', 'Action'].map((h) => (
                      <th key={h} className="px-4 py-2.5 font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {d.queue.map((rx) => (
                    <tr key={rx.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">{rx.prescription_no || '—'}</td>
                      <td className="px-4 py-2.5 font-medium text-slate-800 dark:text-slate-100">{rx.patient_name || '—'}</td>
                      <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">{rx.patient_uh_id || '—'}</td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">Dr. {rx.doctor_name || '—'}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-500">
                        {new Date(rx.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                      </td>
                      <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{rx.item_count}</td>
                      <td className="px-4 py-2.5">
                        <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase', statusClass(rx.status))}>
                          {rx.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <Can permission="pharmacy.dispense">
                          <Link
                            to="/admin/pharmacy?tab=dispensing"
                            className="inline-flex items-center gap-1 rounded-lg bg-[#25388c] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1d2d73]"
                          >
                            {rx.status === 'PRESCRIBED' ? 'Verify' : 'Dispense'}
                          </Link>
                        </Can>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <DashboardDonutCard
          title="Inventory Health"
          subtitle="Batch-wise stock distribution"
          centerValue={d.total_medicines}
          centerLabel="Items"
          items={stockDonut}
        />
      </div>

      {/* D. Alerts & notifications */}
      <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 shadow-xs">
        <div className="border-b border-slate-100 dark:border-slate-800/80 px-5 py-4">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Alerts &amp; Notifications</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">What needs action right now</p>
        </div>
        <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {alerts.map((a) => {
            const active = a.count > 0
            const tone =
              a.tone === 'red'
                ? 'border-rose-200 bg-rose-50/60 dark:bg-rose-950/20 dark:border-rose-900/40'
                : a.tone === 'amber'
                  ? 'border-amber-200 bg-amber-50/60 dark:bg-amber-950/20 dark:border-amber-900/40'
                  : a.tone === 'blue'
                    ? 'border-blue-200 bg-blue-50/60 dark:bg-blue-950/20 dark:border-blue-900/40'
                    : 'border-slate-200 bg-slate-50/60 dark:bg-slate-800/30 dark:border-slate-700'
            return (
              <div key={a.label} className={cn('rounded-xl border p-3.5', active ? tone : 'border-slate-100 dark:border-slate-800')}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{a.label}</p>
                    <p className="mt-1 text-xl font-semibold text-slate-800 dark:text-slate-100">{a.count}</p>
                  </div>
                  {active ? <AlertTriangle className="h-4 w-4 text-amber-500" /> : <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
                </div>
                <Link to={a.to} className="mt-2 inline-flex text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline">
                  {a.action} →
                </Link>
              </div>
            )
          })}
        </div>
      </div>

      {/* E + F. Recent activity & quick actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 px-5 py-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Recent Pharmacy Activity</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Dispensing, stock receipts, adjustments and purchases</p>
            </div>
            <Activity className="h-4 w-4 text-slate-400" />
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {d.activity.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500">No pharmacy activity recorded yet.</p>
            ) : (
              d.activity.map((ev) => {
                const Icon = kindIcon(ev.kind)
                return (
                  <div key={ev.id} className="flex items-start gap-3 px-5 py-3">
                    <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{ev.title}</p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{ev.detail}</p>
                      <p className="mt-0.5 flex flex-wrap gap-x-2 text-[10px] text-slate-400">
                        <span>{new Date(ev.created_at).toLocaleString('en-IN')}</span>
                        {ev.user && <span>· by {ev.user}</span>}
                        {ev.reference && <span className="font-mono">· {ev.reference}</span>}
                      </p>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-xs">
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Quick Actions</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">Common pharmacy counter tasks</p>
          <div className="mt-4 grid gap-2.5">
            {quickActions.map((a) => {
              const Icon = a.icon
              return (
                <Can key={a.label} permission={a.perm}>
                  <Link
                    to={a.to}
                    className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-3 transition-colors hover:border-teal-300 hover:bg-teal-50/40 dark:hover:bg-teal-950/20"
                  >
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#25388c]/10 text-[#25388c] dark:bg-teal-950/50 dark:text-teal-300">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">{a.label}</p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{a.hint}</p>
                    </div>
                    <ArrowUpRight className="ml-auto h-4 w-4 shrink-0 text-slate-400" />
                  </Link>
                </Can>
              )
            })}
          </div>

          <div className="mt-4 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Billing separation</p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Medicine sales are invoiced in their own <strong>PHARM</strong> series and never mix with hospital bills.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
