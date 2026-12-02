import { useEffect, useMemo, useState } from 'react'
import {
  Stethoscope, Calendar, FlaskConical, Leaf, ArrowLeftRight,
  BedDouble, Clock, ClipboardList
} from 'lucide-react'
import { api, errorMessage, labApi, type LabOrderListItem } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { StatCard, CompactMetricCard } from '../../components/dashboard/StatCard'
import { DashboardHeader, DashboardLoading, DashboardErrorBanner } from '../../components/dashboard/QuickActions'
import { DashboardDonutCard } from '../../components/dashboard/DashboardChart'
import { ActivityFeed } from '../../components/dashboard/ActivityFeed'
import { extractArray, isTodayDate } from '../../components/dashboard/dashboardHelpers'

export default function DoctorDashboard() {
  const { user } = useAuth()
  const isPanchakarma = user?.role_name === 'PANCHAKARMA_DOCTOR'
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')

  const [appointments, setAppointments] = useState<any[]>([])
  const [encounters, setEncounters] = useState<any[]>([])
  const [labOrders, setLabOrders] = useState<LabOrderListItem[]>([])
  const [plans, setPlans] = useState<any[]>([])
  const [referrals, setReferrals] = useState<any[]>([])
  const [admissions, setAdmissions] = useState<any[]>([])

  const loadData = async () => {
    try {
      setError('')
      if (encounters.length === 0 && appointments.length === 0) setLoading(true)
      else setRefreshing(true)

      const [apptRes, encRes, labRes, planRes, refRes, admRes] = await Promise.allSettled([
        api.get('/appointments'),
        api.get('/encounters'),
        labApi.listOrders({ limit: 50 }),
        api.get('/treatment-plans'),
        api.get('/referrals/incoming'),
        api.get('/admissions'),
      ])

      if (apptRes.status === 'fulfilled') setAppointments(extractArray(apptRes.value.data))
      if (encRes.status === 'fulfilled') setEncounters(extractArray(encRes.value.data))
      if (labRes.status === 'fulfilled') setLabOrders(extractArray<LabOrderListItem>(labRes.value.data))
      if (planRes.status === 'fulfilled') setPlans(extractArray(planRes.value.data))
      if (refRes.status === 'fulfilled') setReferrals(extractArray(refRes.value.data))
      if (admRes.status === 'fulfilled') setAdmissions(extractArray(admRes.value.data))
    } catch (err) {
      setError(errorMessage(err, 'Failed to load clinical dashboard'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  const todaysAppointments = appointments.filter((a) => isTodayDate(a.appointment_date) && a.status !== 'CANCELLED')
  const todayEncounters = encounters.filter((e) => isTodayDate(e.created_at || e.visit_date) && e.status !== 'CANCELLED')
  const waitingEncounters = todayEncounters.filter((e) => e.status === 'REGISTERED' || e.status === 'WAITING')
  const inConsultEncounters = todayEncounters.filter((e) => e.status === 'IN_CONSULTATION')
  const completedEncounters = todayEncounters.filter((e) => e.status === 'COMPLETED')

  const pendingLabReview = labOrders.filter((o) => o.status === 'RESULT_AVAILABLE')
  const activePlans = plans.filter((p) => p.status === 'APPROVED' || p.status === 'IN_PROGRESS' || p.status === 'DRAFT')
  const pendingReferrals = referrals.filter((r) => r.status !== 'COMPLETED' && r.status !== 'CANCELLED')
  const activeAdmissions = admissions.filter((a) => a.status === 'ADMITTED')

  const consultStatusDonut = useMemo(() => [
    { name: 'Waiting', value: waitingEncounters.length, color: '#f59e0b' },
    { name: 'In Consultation', value: inConsultEncounters.length, color: '#25388c' },
    { name: 'Completed', value: completedEncounters.length, color: '#10b981' },
  ], [waitingEncounters.length, inConsultEncounters.length, completedEncounters.length])

  if (loading && encounters.length === 0 && appointments.length === 0) {
    return <DashboardLoading label="Loading Doctor Workspace..." />
  }

  return (
    <div className="space-y-6 pb-12">
      <DashboardErrorBanner error={error} />

      <DashboardHeader
        title={isPanchakarma ? 'Panchakarma Doctor Dashboard' : 'Doctor Clinical Dashboard'}
        subtitle="Today's OPD consultations, pending lab reviews, treatment plans, and referrals"
        badge={isPanchakarma ? 'Panchakarma' : 'Clinical'}
        onRefresh={loadData}
        refreshing={refreshing}
        actions={[
          { label: 'OPD Consultations', to: '/admin/encounters', icon: Stethoscope, perm: 'encounter.view', variant: 'primary' },
          { label: 'Treatment Plans', to: '/admin/treatment-plans', icon: Leaf, perm: 'treatment.view' },
          { label: 'Lab Reports', to: '/admin/lab?tab=reports', icon: FlaskConical, perm: 'lab.view' },
          { label: 'Incoming Referrals', to: '/admin/referrals', icon: ArrowLeftRight, perm: 'referral.view' },
        ]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Pending Consultations"
          value={waitingEncounters.length + inConsultEncounters.length}
          subtitle={`${waitingEncounters.length} waiting · ${inConsultEncounters.length} active`}
          icon={Clock}
          accent="amber"
          badge={waitingEncounters.length > 0 ? 'Queue Live' : 'Clear'}
          badgeActive={waitingEncounters.length > 0}
          pulseBadge={waitingEncounters.length > 0}
          to="/admin/encounters"
        />
        <StatCard
          title="Today's Appointments"
          value={todaysAppointments.length}
          subtitle="scheduled consultations today"
          icon={Calendar}
          accent="blue"
          badge={`${todaysAppointments.length} Today`}
          badgeActive={todaysAppointments.length > 0}
          to="/admin/appointments"
        />
        <StatCard
          title="Lab Reports for Review"
          value={pendingLabReview.length}
          subtitle="verified results awaiting review"
          icon={FlaskConical}
          accent="rose"
          badge={pendingLabReview.length > 0 ? 'Action Needed' : 'All Reviewed'}
          badgeActive={pendingLabReview.length > 0}
          to="/admin/lab?tab=reports"
        />
        <StatCard
          title="Active Treatment Plans"
          value={activePlans.length}
          subtitle="Panchakarma & therapy courses"
          icon={Leaf}
          accent="teal"
          badge={`${plans.length} Total`}
          to="/admin/treatment-plans"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <CompactMetricCard label="Completed Today" value={completedEncounters.length} icon={Stethoscope} iconWrapClass="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" to="/admin/encounters" />
        <CompactMetricCard label="Incoming Referrals" value={pendingReferrals.length} icon={ArrowLeftRight} iconWrapClass="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300" to="/admin/referrals" />
        <CompactMetricCard label="My IPD Patients" value={activeAdmissions.length} icon={BedDouble} iconWrapClass="bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" to="/admin/admissions" />
        <CompactMetricCard label="Total Lab Orders" value={labOrders.length} icon={ClipboardList} iconWrapClass="bg-blue-50 text-[#25388c] dark:bg-blue-950/40 dark:text-blue-300" to="/admin/lab" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <DashboardDonutCard
          title="Today's OPD Progress"
          subtitle="Consultation queue status"
          centerValue={todayEncounters.length}
          centerLabel="Patients"
          items={consultStatusDonut}
        />

        <div className="lg:col-span-2">
          <ActivityFeed
            title="Waiting & Active OPD Consultations"
            subtitle="Open a patient encounter directly for clinical notes & prescription"
            viewAllTo="/admin/encounters"
            viewAllLabel="All Encounters →"
            emptyTitle="No pending consultations today"
            items={[...inConsultEncounters, ...waitingEncounters].slice(0, 5).map((enc) => ({
              id: enc.id,
              badgeText: `T-${enc.token_number || 1}`,
              title: enc.patient_name,
              subtitle: `${enc.uhid || 'N/A'} · ${enc.department_name || 'OPD'}`,
              status: enc.status,
              to: `/admin/encounters/${enc.id}/consultation`,
            }))}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ActivityFeed
          title="Lab Reports Pending Doctor Review"
          subtitle="Results verified by lab awaiting clinical remarks"
          viewAllTo="/admin/lab?tab=reports"
          viewAllLabel="Open Lab Reports →"
          emptyTitle="No lab reports pending review"
          items={pendingLabReview.slice(0, 5).map((o) => ({
            id: o.id,
            badgeText: 'LAB',
            title: `${o.patient_name} (${o.order_no})`,
            subtitle: `${o.patient_uhid} · ${o.test_count} tests · Priority: ${o.priority}`,
            status: o.status,
            to: '/admin/lab?tab=reports',
          }))}
        />

        <ActivityFeed
          title="Incoming Referrals & Treatment Plans"
          subtitle="Cross-department referrals & active Panchakarma courses"
          viewAllTo={isPanchakarma ? '/admin/treatment-plans' : '/admin/referrals'}
          viewAllLabel={isPanchakarma ? 'All Treatment Plans →' : 'All Referrals →'}
          emptyTitle="No active referrals or plans"
          items={[
            ...pendingReferrals.slice(0, 3).map((r) => ({
              id: `ref-${r.id}`,
              badgeText: 'REF',
              title: r.patient_name || 'Referred Patient',
              subtitle: `${r.to_department_name || 'Department'} · ${r.reason || 'Clinical referral'}`,
              status: r.status,
              to: `/admin/referrals/${r.id}`,
            })),
            ...activePlans.slice(0, 3).map((p) => ({
              id: `plan-${p.id}`,
              badgeText: 'PK',
              title: p.patient_name || p.procedure_name || 'Treatment Plan',
              subtitle: `${p.procedure_name || 'Panchakarma'} · ${p.planned_sessions || 0} sessions`,
              status: p.status,
              to: `/admin/treatment-plans/${p.id}`,
            })),
          ]}
        />
      </div>
    </div>
  )
}

