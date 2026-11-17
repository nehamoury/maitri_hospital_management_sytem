import { useEffect, useMemo, useState } from 'react'
import { Receipt, IndianRupee, Clock, CheckCircle2, Printer, Users } from 'lucide-react'
import { api, downloadBillPdf, errorMessage } from '../../lib/api'
import { StatCard } from '../../components/dashboard/StatCard'
import { DashboardHeader, DashboardLoading, DashboardErrorBanner } from '../../components/dashboard/QuickActions'
import { DashboardDonutCard } from '../../components/dashboard/DashboardChart'
import { ActivityFeed } from '../../components/dashboard/ActivityFeed'
import { extractArray, formatINR, isTodayDate } from '../../components/dashboard/dashboardHelpers'

export default function BillingDashboard() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [bills, setBills] = useState<any[]>([])

  const loadData = async () => {
    try {
      setError('')
      if (bills.length === 0) setLoading(true)
      else setRefreshing(true)

      const res = await api.get('/bills')
      setBills(extractArray(res.data))
    } catch (err) {
      setError(errorMessage(err, 'Failed to load billing overview'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  const todaysBills = bills.filter((b) => isTodayDate(b.created_at))
  const todaysCollection = todaysBills.reduce((sum, b) => sum + (b.paid_amount || 0), 0)
  const totalCollected = bills.reduce((sum, b) => sum + (b.paid_amount || 0), 0)
  const totalDue = bills.reduce((sum, b) => sum + (b.due_amount ?? Math.max(0, (b.total_amount || 0) - (b.paid_amount || 0))), 0)

  const unpaidBills = bills.filter((b) => b.payment_status === 'UNPAID')
  const partialBills = bills.filter((b) => b.payment_status === 'PARTIAL')
  const paidBills = bills.filter((b) => b.payment_status === 'PAID')
  const pendingBills = [...unpaidBills, ...partialBills]

  const statusDonut = useMemo(() => [
    { name: 'Paid', value: paidBills.length, color: '#10b981' },
    { name: 'Partial', value: partialBills.length, color: '#f59e0b' },
    { name: 'Unpaid', value: unpaidBills.length, color: '#ef4444' },
  ], [paidBills.length, partialBills.length, unpaidBills.length])

  if (loading && bills.length === 0) {
    return <DashboardLoading label="Loading Billing & Accounts..." />
  }

  return (
    <div className="space-y-6 pb-12">
      <DashboardErrorBanner error={error} />

      <DashboardHeader
        title="Billing & Accounts Dashboard"
        subtitle="Today's collections, pending invoices, unpaid dues, and receipts"
        badge="Accounts"
        onRefresh={loadData}
        refreshing={refreshing}
        actions={[
          { label: 'Billing Counter', to: '/admin/billing', icon: Receipt, perm: 'billing.view', variant: 'primary' },
          { label: 'Patient Directory', to: '/admin/patients', icon: Users, perm: 'patient.view' },
        ]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Today's Collections"
          value={formatINR(todaysCollection)}
          subtitle={`${todaysBills.length} invoices generated today`}
          icon={IndianRupee}
          accent="emerald"
          badge="Today"
          to="/admin/billing"
        />
        <StatCard
          title="Pending Invoices"
          value={pendingBills.length}
          subtitle={`${unpaidBills.length} unpaid · ${partialBills.length} partial`}
          icon={Clock}
          accent="amber"
          badge={pendingBills.length > 0 ? 'Collect Dues' : 'Settled'}
          badgeActive={pendingBills.length > 0}
          to="/admin/billing"
        />
        <StatCard
          title="Outstanding Dues"
          value={formatINR(totalDue)}
          subtitle="total receivable across pending bills"
          icon={Receipt}
          accent="rose"
          badge={totalDue > 0 ? 'Due' : 'Zero Due'}
          badgeActive={totalDue > 0}
          to="/admin/billing"
        />
        <StatCard
          title="Total Collected"
          value={formatINR(totalCollected)}
          subtitle={`across ${paidBills.length} fully paid bills`}
          icon={CheckCircle2}
          accent="blue"
          badge={`${bills.length} Total`}
          to="/admin/billing"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <DashboardDonutCard
          title="Invoice Payment Status"
          subtitle="Paid vs Partial vs Unpaid bills"
          centerValue={bills.length}
          centerLabel="Invoices"
          items={statusDonut}
        />

        <div className="lg:col-span-2">
          <ActivityFeed
            title="Pending & Unpaid Invoices"
            subtitle="Follow up or record payment at billing counter"
            viewAllTo="/admin/billing"
            viewAllLabel="Open Billing →"
            emptyTitle="No unpaid or partial invoices"
            items={pendingBills.slice(0, 6).map((b) => ({
              id: b.id,
              badgeText: 'DUE',
              badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
              title: `${b.patient_name} (${b.bill_no})`,
              subtitle: `Total: ${formatINR(b.net_amount ?? b.total_amount)} · Due: ${formatINR(b.due_amount ?? 0)}`,
              status: b.payment_status,
              to: '/admin/billing',
            }))}
          />
        </div>
      </div>

      <ActivityFeed
        title="Recent Invoices & Receipts"
        subtitle="Download PDF receipts directly"
        viewAllTo="/admin/billing"
        viewAllLabel="All Invoices →"
        emptyTitle="No invoices recorded"
        items={bills.slice(0, 6).map((b) => ({
          id: b.id,
          badgeText: 'INV',
          title: `${b.bill_no} — ${b.patient_name}`,
          subtitle: `Paid: ${formatINR(b.paid_amount)} / ${formatINR(b.net_amount ?? b.total_amount)} · ${new Date(b.created_at).toLocaleString()}`,
          status: b.payment_status,
          action: (
            <button
              type="button"
              onClick={() => void downloadBillPdf(b.id, b.bill_no)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 shadow-xs cursor-pointer"
              title="Download PDF Receipt"
            >
              <Printer className="h-3.5 w-3.5 text-slate-500" />
              <span>Receipt</span>
            </button>
          ),
        }))}
      />
    </div>
  )
}

