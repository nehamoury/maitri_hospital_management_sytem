import { useEffect, useState } from 'react'
import { CalendarClock, ChefHat, Hospital, Users, CheckCircle2, Clock } from 'lucide-react'
import { api, dietApi, errorMessage } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { StatCard } from '../../components/dashboard/StatCard'
import { DashboardHeader, DashboardLoading, DashboardErrorBanner } from '../../components/dashboard/QuickActions'
import { ActivityFeed } from '../../components/dashboard/ActivityFeed'
import { extractArray } from '../../components/dashboard/dashboardHelpers'

export default function StaffOpsDashboard() {
  const { user } = useAuth()
  const role = user?.role_name || ''
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [items, setItems] = useState<any[]>([])

  const loadData = async () => {
    try {
      setError('')
      if (items.length === 0) setLoading(true)
      else setRefreshing(true)

      if (role === 'THERAPIST') {
        const res = await api.get('/treatment-sessions/today')
        setItems(extractArray(res.data))
      } else if (role === 'DIET_KITCHEN') {
        const res = await dietApi.getKitchenSheet()
        setItems(extractArray(res.data))
      } else {
        const res = await api.get('/encounters')
        setItems(extractArray(res.data))
      }
    } catch (err) {
      setError(errorMessage(err, 'Failed to load workspace summary'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [role])

  if (loading && items.length === 0) {
    return <DashboardLoading label="Loading Workspace..." />
  }

  if (role === 'THERAPIST') {
    const pending = items.filter((s) => s.status === 'SCHEDULED' || s.status === 'PENDING')
    const active = items.filter((s) => s.status === 'IN_PROGRESS')
    const completed = items.filter((s) => s.status === 'COMPLETED')
    return (
      <div className="space-y-6 pb-12">
        <DashboardErrorBanner error={error} />
        <DashboardHeader
          title="Therapist Sessions Dashboard"
          subtitle="Today's assigned Panchakarma & therapy sessions"
          badge="Therapy"
          onRefresh={loadData}
          refreshing={refreshing}
          actions={[
            { label: 'My Sessions', to: '/admin/treatment-sessions', icon: CalendarClock, perm: 'treatment.session', variant: 'primary' },
          ]}
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <StatCard title="Today's Sessions" value={items.length} subtitle="assigned for today" icon={CalendarClock} accent="blue" to="/admin/treatment-sessions" />
          <StatCard title="Pending / In Progress" value={pending.length + active.length} subtitle={`${active.length} active right now`} icon={Clock} accent="amber" to="/admin/treatment-sessions" />
          <StatCard title="Completed" value={completed.length} subtitle="sessions finished today" icon={CheckCircle2} accent="emerald" to="/admin/treatment-sessions" />
        </div>
        <ActivityFeed
          title="Today's Therapy Schedule"
          viewAllTo="/admin/treatment-sessions"
          viewAllLabel="Open Sessions →"
          emptyTitle="No therapy sessions scheduled for today"
          items={items.slice(0, 8).map((s) => ({
            id: s.id,
            badgeText: `#${s.session_number || 1}`,
            title: s.patient_name || 'Patient Session',
            subtitle: `${s.procedure_name || 'Panchakarma'} · ${s.room_name || 'Therapy Room'} · ${s.scheduled_time || ''}`,
            status: s.status,
            to: '/admin/treatment-sessions',
          }))}
        />
      </div>
    )
  }

  if (role === 'DIET_KITCHEN') {
    const pending = items.filter((m) => m.status === 'PENDING' || m.status === 'PREPARED')
    const served = items.filter((m) => m.status === 'SERVED')
    return (
      <div className="space-y-6 pb-12">
        <DashboardErrorBanner error={error} />
        <DashboardHeader
          title="Diet & Kitchen Dashboard"
          subtitle="Today's therapeutic meal preparation and ward delivery"
          badge="Kitchen"
          onRefresh={loadData}
          refreshing={refreshing}
          actions={[
            { label: 'Kitchen Sheet', to: '/admin/diet', icon: ChefHat, perm: 'diet.manage', variant: 'primary' },
          ]}
        />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <StatCard title="Total Meals Today" value={items.length} subtitle="prescribed IPD meal orders" icon={ChefHat} accent="blue" to="/admin/diet" />
          <StatCard title="Pending / Prepared" value={pending.length} subtitle="awaiting delivery" icon={Clock} accent="amber" to="/admin/diet" />
          <StatCard title="Served" value={served.length} subtitle="delivered to patients" icon={CheckCircle2} accent="emerald" to="/admin/diet" />
        </div>
        <ActivityFeed
          title="Today's Meal Queue"
          viewAllTo="/admin/diet"
          viewAllLabel="Open Kitchen Sheet →"
          emptyTitle="No meal orders for today"
          items={items.slice(0, 8).map((m) => ({
            id: m.id,
            badgeText: (m.meal_type || 'ML').slice(0, 3).toUpperCase(),
            title: m.patient_name || 'Admitted Patient',
            subtitle: `${m.ward_name || 'Ward'} · ${m.diet_type || 'Pathya Diet'}`,
            status: m.status,
            to: '/admin/diet',
          }))}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-12">
      <DashboardErrorBanner error={error} />
      <DashboardHeader
        title="Ward & Support Operations"
        subtitle="Active hospital encounters and patient coordination"
        badge="Operations"
        onRefresh={loadData}
        refreshing={refreshing}
        actions={[
          { label: 'Patient Directory', to: '/admin/patients', icon: Users, perm: 'patient.view', variant: 'primary' },
          { label: 'OPD Encounters', to: '/admin/encounters', icon: Hospital, perm: 'encounter.view' },
        ]}
      />
      <ActivityFeed
        title="Active Hospital Encounters"
        viewAllTo="/admin/encounters"
        viewAllLabel="View Encounters →"
        emptyTitle="No active encounters"
        items={items.slice(0, 8).map((enc) => ({
          id: enc.id,
          badgeText: `T-${enc.token_number || 1}`,
          title: enc.patient_name,
          subtitle: `${enc.uhid || ''} · ${enc.department_name || 'General'}`,
          status: enc.status,
          to: '/admin/patients',
        }))}
      />
    </div>
  )
}

