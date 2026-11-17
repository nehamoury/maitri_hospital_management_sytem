import { useEffect, useMemo, useState } from 'react'
import { FlaskConical, TestTube2, Activity, CheckCircle2, ClipboardCheck, AlertCircle } from 'lucide-react'
import { errorMessage, labApi, type LabOrderListItem } from '../../lib/api'
import { StatCard } from '../../components/dashboard/StatCard'
import { DashboardHeader, DashboardLoading, DashboardErrorBanner } from '../../components/dashboard/QuickActions'
import { DashboardDonutCard } from '../../components/dashboard/DashboardChart'
import { ActivityFeed } from '../../components/dashboard/ActivityFeed'

export default function LabDashboard() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [orders, setOrders] = useState<LabOrderListItem[]>([])

  const loadData = async () => {
    try {
      setError('')
      if (orders.length === 0) setLoading(true)
      else setRefreshing(true)

      const res = await labApi.listOrders({ limit: 100 })
      const list = (res.data?.data as any)?.data ?? res.data?.data ?? []
      setOrders(Array.isArray(list) ? list : [])
    } catch (err) {
      setError(errorMessage(err, 'Failed to load laboratory queue'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  const pendingCollection = orders.filter((o) => o.status === 'ORDERED')
  const collected = orders.filter((o) => o.status === 'SAMPLE_COLLECTED')
  const processing = orders.filter((o) => o.status === 'PROCESSING')
  const pendingVerification = orders.filter((o) => o.status === 'PROCESSING' && o.pending_count === 0)
  const completed = orders.filter((o) => o.status === 'RESULT_AVAILABLE' || o.status === 'DOCTOR_REVIEWED')

  const statusDonut = useMemo(() => [
    { name: 'Ordered', value: pendingCollection.length, color: '#f59e0b' },
    { name: 'Collected', value: collected.length, color: '#6366f1' },
    { name: 'Processing', value: processing.length, color: '#25388c' },
    { name: 'Completed', value: completed.length, color: '#10b981' },
  ], [pendingCollection.length, collected.length, processing.length, completed.length])

  const priorityDonut = useMemo(() => [
    { name: 'STAT', value: orders.filter((o) => o.priority === 'STAT').length, color: '#ef4444' },
    { name: 'Urgent', value: orders.filter((o) => o.priority === 'URGENT').length, color: '#f59e0b' },
    { name: 'Normal', value: orders.filter((o) => o.priority === 'NORMAL' || !o.priority).length, color: '#0d9488' },
  ], [orders])

  if (loading && orders.length === 0) {
    return <DashboardLoading label="Loading Laboratory Queue..." />
  }

  return (
    <div className="space-y-6 pb-12">
      <DashboardErrorBanner error={error} />

      <DashboardHeader
        title="Laboratory Workspace Dashboard"
        subtitle="Sample collection queue, active processing, result entry, and verification status"
        badge="Diagnostic Lab"
        onRefresh={loadData}
        refreshing={refreshing}
        actions={[
          { label: 'Sample Collection', to: '/admin/lab?tab=collection', icon: TestTube2, perm: 'lab.collect', variant: 'primary' },
          { label: 'Result Entry', to: '/admin/lab?tab=results', icon: FlaskConical, perm: 'lab.result' },
          { label: 'Verification & Reports', to: '/admin/lab?tab=reports', icon: ClipboardCheck, perm: 'lab.view' },
        ]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Sample Collection Queue"
          value={pendingCollection.length}
          subtitle="orders awaiting sample collection"
          icon={TestTube2}
          accent="amber"
          badge={pendingCollection.length > 0 ? 'Collect Next' : 'Clear'}
          badgeActive={pendingCollection.length > 0}
          pulseBadge={pendingCollection.length > 0}
          to="/admin/lab?tab=collection"
        />
        <StatCard
          title="Processing Samples"
          value={collected.length + processing.length}
          subtitle={`${collected.length} collected · ${processing.length} in lab`}
          icon={Activity}
          accent="blue"
          badge={`${processing.length} Active`}
          to="/admin/lab?tab=results"
        />
        <StatCard
          title="Verification Queue"
          value={pendingVerification.length > 0 ? pendingVerification.length : processing.length}
          subtitle="samples ready for result/verify"
          icon={AlertCircle}
          accent="rose"
          badge={processing.length > 0 ? 'Pending' : 'Up to date'}
          badgeActive={processing.length > 0}
          to="/admin/lab?tab=results"
        />
        <StatCard
          title="Results Published"
          value={completed.length}
          subtitle="available & doctor reviewed"
          icon={CheckCircle2}
          accent="emerald"
          badge={`${orders.length} Total`}
          to="/admin/lab?tab=reports"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <DashboardDonutCard
          title="Orders by Workflow Stage"
          subtitle="Real-time diagnostic pipeline"
          centerValue={orders.length}
          centerLabel="Orders"
          items={statusDonut}
        />
        <DashboardDonutCard
          title="Orders by Priority"
          subtitle="STAT, Urgent & Normal distribution"
          centerValue={orders.filter((o) => o.priority === 'STAT' || o.priority === 'URGENT').length}
          centerLabel="Urgent/STAT"
          items={priorityDonut}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ActivityFeed
          title="Sample Collection Queue"
          subtitle="Newly ordered tests awaiting specimen pickup"
          viewAllTo="/admin/lab?tab=collection"
          viewAllLabel="Open Collection →"
          emptyTitle="No samples awaiting collection"
          items={pendingCollection.slice(0, 6).map((o) => ({
            id: o.id,
            badgeText: o.priority === 'STAT' ? 'STAT' : 'COL',
            badgeClass: o.priority === 'STAT' ? 'bg-rose-100 text-rose-700' : undefined,
            title: `${o.patient_name} (${o.order_no})`,
            subtitle: `${o.patient_uhid} · ${o.test_count} tests · Ordered by ${o.ordered_by}`,
            status: o.priority || o.status,
            to: '/admin/lab?tab=collection',
          }))}
        />

        <ActivityFeed
          title="Processing & Result Entry Queue"
          subtitle="Collected samples ready for analysis & verification"
          viewAllTo="/admin/lab?tab=results"
          viewAllLabel="Open Result Entry →"
          emptyTitle="No samples currently in processing"
          items={[...processing, ...collected].slice(0, 6).map((o) => ({
            id: o.id,
            badgeText: 'LAB',
            title: `${o.patient_name} (${o.order_no})`,
            subtitle: `${o.patient_uhid} · ${o.pending_count}/${o.test_count} tests pending`,
            status: o.status,
            to: '/admin/lab?tab=results',
          }))}
        />
      </div>
    </div>
  )
}

