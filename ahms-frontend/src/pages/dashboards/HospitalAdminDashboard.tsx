import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Calendar, UserPlus, Users, Bed, Activity,
  Stethoscope, Building2, HeartPulse, Pill, Receipt,
  Package, ArrowUpRight, Printer, Phone, BriefcaseMedical,
  FileText, BarChart3
} from 'lucide-react'
import { api, errorMessage, reportsApi } from '../../lib/api'
import { printPatientSlip } from '../../lib/patientPrint'
import { StatCard, CompactMetricCard } from '../../components/dashboard/StatCard'
import { DashboardHeader, DashboardLoading, DashboardErrorBanner } from '../../components/dashboard/QuickActions'
import { DashboardAreaCard, DashboardDonutCard } from '../../components/dashboard/DashboardChart'
import { ActivityFeed } from '../../components/dashboard/ActivityFeed'
import { extractArray, formatINR, isTodayDate } from '../../components/dashboard/dashboardHelpers'
import { cn } from '../../lib/utils'

export default function HospitalAdminDashboard() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [searchParams] = useSearchParams()
  const [footfallView, setFootfallView] = useState<'today' | '7days' | 'all'>('today')
  const dashboardView: 'hospital' | 'overall' = searchParams.get('view') === 'overall' ? 'overall' : 'hospital'

  const [data, setData] = useState<any>(null)
  const [medicines, setMedicines] = useState<any[]>([])
  const [bills, setBills] = useState<any[]>([])
  const [encounters, setEncounters] = useState<any[]>([])
  const [admissions, setAdmissions] = useState<any[]>([])
  const [wardOccupancy, setWardOccupancy] = useState<any[]>([])
  const [appointments, setAppointments] = useState<any[]>([])
  const [reportSummary, setReportSummary] = useState<any>(null)
  const [deptDistribution, setDeptDistribution] = useState<any[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [departments, setDepartments] = useState<any[]>([])
  const [auditLogs, setAuditLogs] = useState<any[]>([])

  const loadAllData = async () => {
    try {
      setError('')
      if (!data) setLoading(true)
      else setRefreshing(true)

      const thirtyDaysAgo = new Date()
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
      const fromStr = thirtyDaysAgo.toISOString().split('T')[0]
      const toStr = new Date().toISOString().split('T')[0]

      const [dashRes, medsRes, billsRes, encRes, admRes, occRes, apptRes, summaryRes, deptDistRes, usersRes, deptsRes, auditRes] = await Promise.allSettled([
        api.get('/dashboard'),
        api.get('/medicines'),
        api.get('/bills'),
        api.get('/encounters'),
        api.get('/admissions'),
        api.get('/wards/occupancy'),
        api.get('/appointments'),
        reportsApi.getSummary({ from: fromStr, to: toStr }),
        reportsApi.getDepartmentDistribution({ from: fromStr, to: toStr }),
        api.get('/users'),
        api.get('/departments'),
        api.get('/audit-logs'),
      ])

      if (dashRes.status === 'fulfilled') setData(dashRes.value.data.data)
      if (medsRes.status === 'fulfilled') setMedicines(extractArray(medsRes.value.data))
      if (billsRes.status === 'fulfilled') setBills(extractArray(billsRes.value.data))
      if (encRes.status === 'fulfilled') setEncounters(extractArray(encRes.value.data))
      if (admRes.status === 'fulfilled') setAdmissions(extractArray(admRes.value.data))
      if (occRes.status === 'fulfilled') setWardOccupancy(extractArray(occRes.value.data))
      if (apptRes.status === 'fulfilled') setAppointments(extractArray(apptRes.value.data))
      if (summaryRes.status === 'fulfilled') setReportSummary(summaryRes.value.data || null)
      if (deptDistRes.status === 'fulfilled' && deptDistRes.value.data?.rows) {
        setDeptDistribution(deptDistRes.value.data.rows)
      }
      if (usersRes.status === 'fulfilled') setUsers(extractArray(usersRes.value.data))
      if (deptsRes.status === 'fulfilled') setDepartments(extractArray(deptsRes.value.data))
      if (auditRes.status === 'fulfilled') setAuditLogs(extractArray(auditRes.value.data))
    } catch (err) {
      setError(errorMessage(err, 'Failed to fetch hospital operational metrics'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void loadAllData()
  }, [])

  const todaysAppointmentsCount = data?.todays_appointments_count ??
    appointments.filter((a) => isTodayDate(a.appointment_date) && a.status !== 'CANCELLED').length

  const waitingCount = encounters.filter((e) =>
    isTodayDate(e.created_at || e.visit_date) && (e.status === 'REGISTERED' || e.status === 'WAITING'),
  ).length

  const inConsultCount = encounters.filter((e) => isTodayDate(e.created_at || e.visit_date) && e.status === 'IN_CONSULTATION').length
  const completedCount = encounters.filter((e) => isTodayDate(e.created_at || e.visit_date) && e.status === 'COMPLETED').length
  const todayLiveQueue = encounters.filter((e) => isTodayDate(e.created_at || e.visit_date) && e.status !== 'CANCELLED')

  const bedTotal = wardOccupancy.length > 0
    ? wardOccupancy.reduce((acc, w) => acc + w.total_beds, 0)
    : (reportSummary?.bed_total ?? 0)
  const bedOccupied = wardOccupancy.length > 0
    ? wardOccupancy.reduce((acc, w) => acc + w.occupied_beds, 0)
    : (reportSummary?.bed_occupied ?? admissions.filter((a) => a.status === 'ADMITTED').length)
  const bedAvailable = Math.max(0, bedTotal - bedOccupied)
  const bedOccupancyPct = bedTotal > 0 ? Math.round((bedOccupied / bedTotal) * 100) : 0

  const totalInvoiced = bills.reduce((sum, b) => sum + (b.total_amount || 0), 0)
  const totalCollected = bills.reduce((sum, b) => sum + (b.paid_amount || 0), 0)
  const totalDue = bills.reduce((sum, b) => sum + (b.due_amount || (b.total_amount - (b.paid_amount || 0))), 0)
  const pendingBills = bills.filter((b) => b.payment_status === 'UNPAID' || b.payment_status === 'PARTIAL')

  const lowStockMeds = medicines.filter((m) => m.low_stock || m.stock_qty < 100)
  const criticalStockMeds = medicines.filter((m) => m.stock_qty <= 20)
  const nearExpiryMeds = medicines.filter((m) => m.near_expiry)

  const footfallData = useMemo(() => {
    const hours = ['8AM', '9AM', '10AM', '11AM', '12PM', '1PM', '2PM', '3PM', '4PM', '5PM']
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)

    let src = encounters
    if (footfallView === 'today') {
      src = encounters.filter((e) => isTodayDate(e.created_at || e.visit_date))
    } else if (footfallView === '7days') {
      src = encounters.filter((e) => new Date(e.created_at || e.visit_date || '') >= sevenDaysAgo)
    }

    return hours.map((h) => {
      const hourNum = parseInt(h, 10)
      const hour24 = h.includes('PM') && hourNum !== 12 ? hourNum + 12 : (h.includes('AM') && hourNum === 12 ? 0 : hourNum)
      const inHour = src.filter((e) => new Date(e.created_at).getHours() === hour24)
      return {
        time: h,
        checkedIn: inHour.filter((e) => e.status === 'IN_CONSULTATION' || e.status === 'COMPLETED').length,
        completed: inHour.filter((e) => e.status === 'COMPLETED').length,
      }
    })
  }, [encounters, footfallView])

  const channelData = useMemo(() => {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    let src = encounters
    if (footfallView === 'today') {
      src = encounters.filter((e) => isTodayDate(e.created_at || e.visit_date))
    } else if (footfallView === '7days') {
      src = encounters.filter((e) => new Date(e.created_at || e.visit_date || '') >= sevenDaysAgo)
    }

    const walkin = src.filter((e) => !e.referral_id && (!e.visit_type || e.visit_type === 'NEW')).length
    const followup = src.filter((e) => e.visit_type === 'FOLLOW_UP').length
    const referral = src.filter((e) => Boolean(e.referral_id)).length
    const total = walkin + followup + referral

    return {
      total,
      items: [
        { name: 'Walk-in (New)', value: walkin, percentage: total ? Math.round((walkin / total) * 100) : 0, color: '#94a3b8' },
        { name: 'Follow-up', value: followup, percentage: total ? Math.round((followup / total) * 100) : 0, color: '#25388c' },
        { name: 'Referral', value: referral, percentage: total ? Math.round((referral / total) * 100) : 0, color: '#0d9488' },
      ],
    }
  }, [encounters, footfallView])

  const bedDonutData = useMemo(() => [
    { name: 'Occupied', value: bedOccupied, color: '#F59E0B' },
    { name: 'Available', value: bedAvailable, color: '#E2E8F0' },
  ], [bedOccupied, bedAvailable])

  const deptDonutData = useMemo(() => {
    const palette = ['#0F766E', '#14B8A6', '#6366F1', '#F59E0B', '#EC4899', '#8B5CF6']
    const valid = (deptDistribution || [])
      .filter((d) => d.department_name && d.department_name !== 'Total')
      .map((d, i) => ({
        name: String(d.department_name).replace(/\(.*?\)/g, '').trim(),
        value: (d.opd || 0) + (d.ipd || 0) + (d.procedures || 0),
        color: palette[i % palette.length],
      }))
      .filter((d) => d.value > 0)
    return valid.slice(0, 6)
  }, [deptDistribution])

  const activeUsers = users.filter((u) => u.is_active).length
  const inactiveUsers = Math.max(0, users.length - activeUsers)
  const activeDepts = departments.filter((d) => d.is_active !== false).length

  const auditActionDonut = useMemo(() => {
    const authCount = auditLogs.filter((l) => String(l.action || '').startsWith('auth')).length
    const createCount = auditLogs.filter((l) => String(l.action || '').includes('create')).length
    const updateCount = auditLogs.filter((l) => {
      const act = String(l.action || '')
      return act.includes('update') || act.includes('status') || act.includes('payment')
    }).length
    const otherCount = Math.max(0, auditLogs.length - authCount - createCount - updateCount)
    return [
      { name: 'Auth', value: authCount, color: '#6366F1' },
      { name: 'Creates', value: createCount, color: '#10B981' },
      { name: 'Updates', value: updateCount, color: '#25388C' },
      { name: 'Other', value: otherCount, color: '#94A3B8' },
    ]
  }, [auditLogs])

  if (loading && !data) {
    return <DashboardLoading label="Loading Hospital Operations..." />
  }

  return (
    <div className="space-y-6 pb-12">
      <DashboardErrorBanner error={error} />

      <DashboardHeader
        title={dashboardView === 'hospital' ? 'Hospital Operations Dashboard' : 'Overall Hospital & System Data'}
        subtitle={
          dashboardView === 'hospital'
            ? 'Patients, OPD/IPD capacity, department performance, and revenue overview'
            : 'Complete hospital-wide overview: departments, staff, revenue, audit trail, and live metrics'
        }
        badge="Hospital Admin"
        onRefresh={loadAllData}
        refreshing={refreshing}
        actions={[
          { label: 'New Appointment', to: '/admin/appointments/new', icon: Calendar, perm: 'appointment.create', variant: 'primary' },
          { label: 'Register Patient', to: '/admin/patients/new', icon: UserPlus, perm: 'patient.create' },
          { label: 'Staff Directory', to: '/admin/users', icon: Users, perm: 'user.view' },
          { label: 'Audit Logs', to: '/admin/audit', icon: FileText, perm: 'audit.view' },
        ]}
      />

      {dashboardView === 'overall' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <StatCard
              title="Active Departments"
              value={activeDepts || data?.department_count || 0}
              subtitle={`${departments.length} total departments configured`}
              icon={Building2}
              accent="blue"
              badge="Hospital Units"
              to="/admin/departments"
            />
            <StatCard
              title="Staff Users"
              value={users.length}
              subtitle={`${activeUsers} active · ${inactiveUsers} inactive`}
              icon={Users}
              accent="emerald"
              badge={`${activeUsers} Active`}
              to="/admin/users"
            />
            <StatCard
              title="30-Day Revenue"
              value={formatINR(reportSummary?.total_revenue ?? 0)}
              subtitle={`${bills.length} total bills recorded`}
              icon={BarChart3}
              accent="amber"
              badge="Billing & Reports"
              to="/admin/reports"
            />
            <StatCard
              title="System Audit Events"
              value={auditLogs.length}
              subtitle="Recent tracked security & data actions"
              icon={Activity}
              accent="purple"
              badge="Live Trail"
              to="/admin/audit"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <CompactMetricCard label="Today Patients" value={data?.todays_patients_count ?? 0} icon={Users} iconWrapClass="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" to="/admin/patients" />
            <CompactMetricCard label="Today Appts" value={todaysAppointmentsCount} icon={Calendar} iconWrapClass="bg-blue-50 text-[#25388c] dark:bg-blue-950/40 dark:text-blue-300" to="/admin/appointments" />
            <CompactMetricCard label="Active Doctors" value={data?.active_doctors_count ?? 0} icon={Stethoscope} iconWrapClass="bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300" to="/admin/doctors" />
            <CompactMetricCard label="Active IPD" value={reportSummary?.current_ipd ?? admissions.filter((a) => a.status === 'ADMITTED').length} icon={Bed} iconWrapClass="bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" to="/admin/admissions" />
            <CompactMetricCard label="Bed Occupancy" value={`${bedOccupied}/${bedTotal}`} icon={Building2} iconWrapClass="bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300" to="/admin/wards" />
            <CompactMetricCard label="Pending Bills" value={pendingBills.length} icon={Receipt} iconWrapClass="bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" to="/admin/billing" />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <DashboardDonutCard
              title="Audit Activity Breakdown"
              subtitle="Recent security & CRUD events"
              centerValue={auditLogs.length}
              centerLabel="Events"
              items={auditActionDonut}
              badge={
                <Link to="/admin/audit" className="text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline">
                  View Trail →
                </Link>
              }
            />

            <div className="lg:col-span-2">
              <ActivityFeed
                title="Recent System Activity & Audit Logs"
                subtitle="Latest recorded actions across all hospital modules"
                viewAllTo="/admin/audit"
                viewAllLabel="Open Audit Logs →"
                emptyTitle="No recent audit events"
                items={auditLogs.slice(0, 6).map((log) => ({
                  id: log.id,
                  badgeText: String(log.entity_type || 'SYS').slice(0, 3).toUpperCase(),
                  title: `${log.user_name || 'System'} — ${log.action}`,
                  subtitle: `${log.entity_type || 'system'}${log.ip_address ? ` · ${log.ip_address}` : ''} · ${new Date(log.created_at).toLocaleString()}`,
                  status: String(log.action || '').startsWith('auth') ? 'PROCESSING' : 'COMPLETED',
                }))}
              />
            </div>
          </div>

          {/* Hospital Reports & Analytics Overview */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">Reports &amp; Hospital Analytics</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Direct access to hospital-wide clinical, pharmacy, revenue, and operational reports
                </p>
              </div>
              <Link
                to="/admin/reports/summary"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline"
              >
                Open Full Reports <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {[
                { label: 'Summary Overview', sub: `${reportSummary?.opd_visits ?? encounters.length} OPD visits`, to: '/admin/reports/summary' },
                { label: 'Department Distribution', sub: `${activeDepts || departments.length} departments`, to: '/admin/reports/department-distribution' },
                { label: 'Revenue Trends', sub: formatINR(reportSummary?.total_revenue ?? totalCollected), to: '/admin/reports/revenue' },
                { label: 'Pharmacy Dispensing', sub: `${medicines.length} medicines stocked`, to: '/admin/reports/pharmacy-dispensing' },
                { label: 'Practitioner Performance', sub: `${data?.active_doctors_count ?? 0} active doctors`, to: '/admin/reports/practitioners' },
                { label: 'Patient Demographics', sub: `${data?.todays_patients_count ?? 0} today registered`, to: '/admin/reports/demographics' },
                { label: 'Panchakarma Cycles', sub: 'Therapy & session stats', to: '/admin/reports/panchakarma' },
                { label: 'Stock Valuation', sub: `${lowStockMeds.length} low-stock alerts`, to: '/admin/reports/stock-valuation' },
              ].map((rep) => (
                <Link
                  key={rep.to}
                  to={rep.to}
                  className="group rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 hover:bg-white dark:hover:bg-slate-800 hover:border-teal-400/70 p-3.5 transition-all"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-800 dark:text-slate-100 group-hover:text-[#25388c] dark:group-hover:text-teal-300 transition-colors">
                      {rep.label}
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-teal-600 shrink-0" />
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{rep.sub}</p>
                </Link>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Today's Appointments"
          value={todaysAppointmentsCount}
          subtitle="scheduled for today"
          icon={Calendar}
          accent="blue"
          badge={todaysAppointmentsCount > 0 ? `${todaysAppointmentsCount} Booked` : '0 Today'}
          badgeActive={todaysAppointmentsCount > 0}
          to="/admin/appointments"
        />
        <StatCard
          title="Waiting in Queue"
          value={waitingCount}
          subtitle="currently in OPD queue"
          icon={Activity}
          accent="amber"
          badge={waitingCount > 0 ? 'Live' : 'Queue Empty'}
          badgeActive={waitingCount > 0}
          pulseBadge={waitingCount > 0}
          to="/admin/queue-management"
        />
        <StatCard
          title="IPD Bed Occupancy"
          value={`${bedOccupied}/${bedTotal}`}
          subtitle={`${bedOccupancyPct}% occupied · ${bedAvailable} free`}
          icon={Bed}
          accent="teal"
          badge={`${bedOccupancyPct}% Full`}
          to="/admin/wards"
        />
        <StatCard
          title="Total Collections"
          value={formatINR(totalCollected)}
          subtitle={`${pendingBills.length} pending invoices (${formatINR(totalDue)} due)`}
          icon={Receipt}
          accent="emerald"
          badge={pendingBills.length > 0 ? `${pendingBills.length} Pending` : 'Settled'}
          to="/admin/billing"
        />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <CompactMetricCard label="Today Patients" value={data?.todays_patients_count ?? 0} icon={Users} iconWrapClass="bg-blue-50 text-[#25388c] dark:bg-blue-950/40 dark:text-blue-300" to="/admin/patients" />
        <CompactMetricCard label="Doctors on Duty" value={data?.active_doctors_count ?? 0} icon={Stethoscope} iconWrapClass="bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300" to="/admin/doctors" />
        <CompactMetricCard label="Departments" value={data?.department_count ?? 0} icon={Building2} iconWrapClass="bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" to="/admin/departments" />
        <CompactMetricCard label="Panchakarma" value={`${reportSummary?.treatment_plans ?? 0} Plans`} icon={BriefcaseMedical} iconWrapClass="bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300" to="/admin/treatment-plans" />
        <CompactMetricCard label="Active IPD" value={`${admissions.filter((a) => a.status === 'ADMITTED').length || (reportSummary?.current_ipd ?? 0)} Cases`} icon={HeartPulse} iconWrapClass="bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" to="/admin/admissions" />
        <CompactMetricCard label="Medicine Stock" value={`${medicines.length} Types`} icon={Pill} iconWrapClass="bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300" to="/admin/pharmacy" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 xl:col-span-8">
          <DashboardAreaCard
            title="Daily Footfall"
            data={footfallData}
            xKey="time"
            series={[
              { key: 'checkedIn', label: 'Checked In', color: '#25388c' },
              { key: 'completed', label: 'Completed', color: '#0d9488' },
            ]}
            controls={
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-semibold">
                {(['today', '7days', 'all'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setFootfallView(v)}
                    className={cn(
                      'px-2.5 py-1 rounded-md transition-all cursor-pointer',
                      footfallView === v
                        ? 'bg-white dark:bg-slate-900 text-[#25388c] dark:text-white shadow-xs font-bold'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white',
                    )}
                  >
                    {v === 'today' ? 'Today' : v === '7days' ? 'Last 7 Days' : 'All-Time'}
                  </button>
                ))}
              </div>
            }
          />
        </div>

        <div className="lg:col-span-5 xl:col-span-4">
          <DashboardDonutCard
            title="Appointments by Channel"
            centerValue={channelData.total}
            centerLabel="Total"
            items={channelData.items}
            badge={<span className="text-xs text-muted-foreground">{footfallView === 'today' ? 'Today' : footfallView === '7days' ? 'Last 7 Days' : 'All-Time'}</span>}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <DashboardDonutCard
          title="Room & Bed Status"
          subtitle="Real-time IPD bed occupancy"
          centerValue={`${bedOccupancyPct}%`}
          centerLabel="Occupied"
          items={bedDonutData}
          badge={
            <span className="rounded-full bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 text-xs font-bold text-amber-600 dark:text-amber-400">
              {bedOccupied} / {bedTotal} Beds
            </span>
          }
        />

        <DashboardDonutCard
          title="Department Performance"
          subtitle="Distribution across Ayurvedic specialties"
          centerValue={deptDonutData.reduce((acc, d) => acc + d.value, 0)}
          centerLabel="Cases"
          items={deptDonutData}
          emptyMessage="No clinical cases recorded in this period."
          badge={
            <Link to="/admin/reports" className="text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline">
              Reports →
            </Link>
          }
        />

        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground text-sm">Revenue & Billing Overview</span>
              <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                Live
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">Billing summary & outstanding dues</p>
          </div>

          <div className="my-4 space-y-4">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-4 border border-slate-100 dark:border-slate-800">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Collected</span>
              <div className="text-2xl font-extrabold text-[#111827] dark:text-white mt-1">{formatINR(totalCollected)}</div>
              <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                From {formatINR(totalInvoiced)} Invoiced
              </div>
            </div>

            <div className="flex items-center justify-between text-xs px-1">
              <span className="text-slate-500">Outstanding Dues:</span>
              <span className="font-bold text-rose-600 dark:text-rose-400">{formatINR(totalDue)}</span>
            </div>
            <div className="flex items-center justify-between text-xs px-1">
              <span className="text-slate-500">Pending Invoices:</span>
              <span className="font-bold text-slate-700 dark:text-slate-300">{pendingBills.length} Bills</span>
            </div>
          </div>

          <Link
            to="/admin/billing"
            className="inline-flex items-center justify-center gap-1.5 w-full rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors"
          >
            <span>Open Billing Counter</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Package className="h-4 w-4 text-rose-500" />
              <h3 className="font-semibold text-foreground text-sm">Stock Intelligence</h3>
            </div>
            <Link to="/admin/pharmacy" className="text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline">
              Inventory →
            </Link>
          </div>
          <div className="space-y-3">
            {medicines.slice(0, 4).map((med) => {
              const isCrit = med.stock_qty <= 20 || med.low_stock
              return (
                <div key={med.id} className="flex items-center justify-between rounded-xl bg-slate-50/70 dark:bg-slate-800/50 p-2.5 border border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className={cn('grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-bold', isCrit ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60' : 'bg-blue-100 text-[#25388c] dark:bg-blue-950/60')}>
                      <Pill className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-foreground truncate">{med.name}</div>
                      <div className="text-[10px] text-muted-foreground uppercase">{med.formulation || 'Ayurvedic'}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={cn('text-xs font-bold', isCrit ? 'text-rose-600' : 'text-emerald-600')}>
                      {med.stock_qty} {med.unit || 'units'}
                    </span>
                    <div className="text-[10px] text-muted-foreground">{isCrit ? 'LOW STOCK' : 'IN STOCK'}</div>
                  </div>
                </div>
              )
            })}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-3 text-[11px] text-muted-foreground">
            <span>Critical: <strong className="text-rose-600">{criticalStockMeds.length}</strong></span>
            <span>Low Stock: <strong className="text-amber-600">{lowStockMeds.length}</strong></span>
            <span>Near Expiry: <strong className="text-purple-600">{nearExpiryMeds.length}</strong></span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Bed className="h-4 w-4 text-amber-500" />
              <h3 className="font-semibold text-foreground text-sm">Ward Capacity Monitor</h3>
            </div>
            <Link to="/admin/wards" className="text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline">
              Wards →
            </Link>
          </div>
          <div className="space-y-3.5">
            {wardOccupancy.length > 0 ? (
              wardOccupancy.slice(0, 5).map((w) => {
                const pct = w.total_beds > 0 ? Math.round((w.occupied_beds / w.total_beds) * 100) : 0
                const color = pct >= 80 ? 'bg-rose-500' : pct >= 50 ? 'bg-amber-500' : 'bg-emerald-500'
                return (
                  <div key={w.ward_id} className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="font-semibold text-foreground">{w.ward_name}</span>
                      <span className="font-bold text-muted-foreground">{w.occupied_beds}/{w.total_beds} ({pct}%)</span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className={cn('h-full rounded-full transition-all duration-500', color)} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })
            ) : (
              <div className="py-6 text-center text-xs text-muted-foreground">No ward data available</div>
            )}
          </div>
          <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-3 text-xs">
            <span className="text-muted-foreground">Total Occupancy:</span>
            <span className="font-bold text-foreground">{bedOccupied} Occupied · {bedAvailable} Free</span>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Phone className="h-4 w-4 text-rose-500" />
              <h3 className="font-semibold text-foreground text-sm">Emergency Directory</h3>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs">
              ! SOS
            </span>
          </div>
          <div className="space-y-2.5">
            {[
              { name: 'Main Casualty Desk', ext: 'Ext. 101', phone: '+91 788 221100', icon: '🚨' },
              { name: 'Blood Bank Coordination', ext: 'Ext. 204', phone: '+91 788 221105', icon: '🩸' },
              { name: 'Hospital Security & Gate', ext: 'Ext. 999', phone: '+91 788 221199', icon: '🛡️' },
              { name: 'Ambulance Dispatch', ext: 'Ext. 111', phone: '+91 788 221111', icon: '🚑' },
            ].map((e) => (
              <div key={e.name} className="flex items-center justify-between rounded-xl bg-slate-50/70 dark:bg-slate-800/50 p-2.5 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <span className="text-lg">{e.icon}</span>
                  <div>
                    <div className="text-xs font-bold text-foreground">{e.name}</div>
                    <div className="text-[10px] text-muted-foreground">{e.ext} · {e.phone}</div>
                  </div>
                </div>
                <a href={`tel:${e.phone.replace(/\s+/g, '')}`} className="grid h-8 w-8 place-items-center rounded-lg bg-blue-50 text-[#25388c] dark:bg-blue-950/60 dark:text-blue-300 hover:bg-blue-100 transition-colors" title="Call Extension">
                  <Phone className="h-3.5 w-3.5" />
                </a>
              </div>
            ))}
          </div>
          <div className="mt-4 border-t border-border/50 pt-3 text-[11px] text-muted-foreground flex items-center justify-between">
            <span>Hospital Code: <strong>MAITRI-DURG-CG</strong></span>
            <span className="text-emerald-600 font-bold">● Live Operations</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ActivityFeed
          title="Live OPD Queue"
          subtitle={`${waitingCount} waiting · ${inConsultCount} in-clinic · ${completedCount} done`}
          viewAllTo="/admin/encounters"
          viewAllLabel="View All Encounters →"
          emptyIcon={<Users className="h-6 w-6 text-slate-300 dark:text-slate-600" />}
          emptyTitle="No patients in OPD queue today"
          items={todayLiveQueue.slice(0, 5).map((enc) => ({
            id: enc.id,
            badgeText: `T-${enc.token_number || 1}`,
            title: enc.patient_name,
            subtitle: `${enc.uhid || 'N/A'} · ${enc.department_name || 'General OPD'}`,
            status: enc.status,
            to: `/admin/encounters/${enc.id}/consultation`,
          }))}
        />

        <ActivityFeed
          title="Recent Patient Registrations"
          subtitle="Quick print registration & OPD slip"
          viewAllTo="/admin/patients"
          viewAllLabel="View Directory →"
          emptyTitle="No patient registrations found"
          items={(data?.recent_registrations || []).slice(0, 5).map((patient: any) => ({
            id: patient.id,
            badgeText: patient.full_name?.charAt(0) || 'P',
            badgeClass: 'bg-slate-100 dark:bg-slate-800 text-foreground rounded-full',
            title: patient.full_name,
            subtitle: `${patient.uhid} · ${patient.mobile || 'No contact'}`,
            to: `/admin/patients/${patient.id}`,
            action: (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await api.get(`/patients/${patient.id}`)
                    printPatientSlip(res.data.data ?? res.data)
                  } catch {
                    printPatientSlip(patient)
                  }
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 shadow-xs cursor-pointer"
                title="Print Official Registration & OPD Slip"
              >
                <Printer className="h-3.5 w-3.5 text-slate-500" />
                <span>Print Slip</span>
              </button>
            ),
          }))}
        />
      </div>
      </>
      )}
    </div>
  )
}

