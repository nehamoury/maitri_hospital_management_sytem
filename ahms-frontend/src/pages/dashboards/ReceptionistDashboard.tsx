import { useEffect, useMemo, useState } from 'react'
import {
  Calendar, CalendarPlus, Users, Activity,
  UserPlus, Stethoscope, Printer, Receipt, IndianRupee, UserCheck
} from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import { printPatientSlip } from '../../lib/patientPrint'
import { StatCard } from '../../components/dashboard/StatCard'
import { DashboardHeader, DashboardLoading, DashboardErrorBanner } from '../../components/dashboard/QuickActions'
import { DashboardAreaCard, DashboardDonutCard } from '../../components/dashboard/DashboardChart'
import { ActivityFeed } from '../../components/dashboard/ActivityFeed'
import { extractArray, formatINR, isTodayDate } from '../../components/dashboard/dashboardHelpers'
import { cn } from '../../lib/utils'

export default function ReceptionistDashboard() {
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [footfallView, setFootfallView] = useState<'today' | '7days' | 'all'>('today')
  const [data, setData] = useState<any>(null)
  const [patients, setPatients] = useState<any[]>([])
  const [appointments, setAppointments] = useState<any[]>([])
  const [encounters, setEncounters] = useState<any[]>([])
  const [bills, setBills] = useState<any[]>([])
  const [doctors, setDoctors] = useState<any[]>([])

  const loadData = async () => {
    try {
      setError('')
      if (!data) setLoading(true)
      else setRefreshing(true)

      const [dashRes, patRes, apptRes, encRes, billRes, docRes] = await Promise.allSettled([
        api.get('/dashboard'),
        api.get('/patients'),
        api.get('/appointments'),
        api.get('/encounters'),
        api.get('/bills'),
        api.get('/doctors'),
      ])
      if (dashRes.status === 'fulfilled') setData(dashRes.value.data.data)
      if (patRes.status === 'fulfilled') setPatients(extractArray(patRes.value.data))
      if (apptRes.status === 'fulfilled') setAppointments(extractArray(apptRes.value.data))
      if (encRes.status === 'fulfilled') setEncounters(extractArray(encRes.value.data))
      if (billRes.status === 'fulfilled') setBills(extractArray(billRes.value.data))
      if (docRes.status === 'fulfilled') setDoctors(extractArray(docRes.value.data))
    } catch (err) {
      setError(errorMessage(err, 'Failed to fetch reception desk metrics'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    void loadData()
  }, [])

  const todaysAppointments = appointments.filter((a) => isTodayDate(a.appointment_date) && a.status !== 'CANCELLED')
  const pendingRequests = todaysAppointments.filter((a) => a.status === 'SCHEDULED')
  const todayEncounters = encounters.filter((e) => isTodayDate(e.created_at || e.visit_date) && e.status !== 'CANCELLED')
  const waitingCount = todayEncounters.filter((e) => e.status === 'REGISTERED' || e.status === 'WAITING').length

  const totalPatientsCount = data?.total_patients ?? patients.length
  const todaysCollection = useMemo(() => {
    return bills
      .filter((b) => isTodayDate(b.updated_at || b.created_at || b.bill_date))
      .reduce((sum, b) => sum + Number(b.paid_amount ?? b.amount_paid ?? 0), 0)
  }, [bills])

  const availableDoctors = useMemo(() => {
    return doctors.filter((d) => d.is_active !== false && d.status !== 'INACTIVE')
  }, [doctors])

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

  if (loading && !data) {
    return <DashboardLoading label="Loading Reception Desk..." />
  }

  return (
    <div className="space-y-6 pb-12">
      <DashboardErrorBanner error={error} />

      <DashboardHeader
        title="Reception Desk Dashboard"
        subtitle="Front-desk patient registration, appointments, OPD queue tokens, and billing"
        badge="Front Desk"
        onRefresh={loadData}
        refreshing={refreshing}
        actions={[
          { label: 'Register Patient', to: '/admin/patients/new', icon: UserPlus, perm: 'patient.create', variant: 'primary' },
          { label: 'Book Appointment', to: '/admin/appointments/new', icon: CalendarPlus, perm: 'appointment.create' },
          { label: 'OPD Registration', to: '/admin/encounters', icon: Stethoscope, perm: 'encounter.create' },
          { label: 'Generate Bill', to: '/admin/billing', icon: Receipt, perm: 'billing.create' },
        ]}
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        <StatCard
          title="Total Patients"
          value={totalPatientsCount}
          subtitle="registered in hospital"
          icon={Users}
          accent="blue"
          badge={`${patients.length || totalPatientsCount} Records`}
          badgeActive={totalPatientsCount > 0}
          to="/admin/patients"
        />
        <StatCard
          title="Today's Appointments"
          value={data?.todays_appointments_count ?? todaysAppointments.length}
          subtitle={`${pendingRequests.length} awaiting check-in`}
          icon={Calendar}
          accent="teal"
          badge={todaysAppointments.length > 0 ? `${todaysAppointments.length} Booked` : '0 Today'}
          badgeActive={todaysAppointments.length > 0}
          to="/admin/appointments"
        />
        <StatCard
          title="Waiting Patients"
          value={waitingCount}
          subtitle="OPD tokens waiting"
          icon={Activity}
          accent="amber"
          badge={waitingCount > 0 ? 'Live' : 'Queue Empty'}
          badgeActive={waitingCount > 0}
          pulseBadge={waitingCount > 0}
          to="/admin/queue-management"
        />
        <StatCard
          title="Today's Collection"
          value={formatINR(todaysCollection)}
          subtitle="payments collected today"
          icon={IndianRupee}
          accent="emerald"
          badge={todaysCollection > 0 ? 'Collected' : '₹0 Today'}
          badgeActive={todaysCollection > 0}
          to="/admin/billing"
        />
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
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ActivityFeed
          title="Today's Appointments"
          subtitle={`${todaysAppointments.length} scheduled · ${pendingRequests.length} awaiting arrival`}
          viewAllTo="/admin/appointments"
          viewAllLabel="All Appointments →"
          emptyTitle="No appointments scheduled for today"
          items={todaysAppointments.slice(0, 6).map((appt) => ({
            id: appt.id,
            badgeText: (appt.slot_time || appt.appointment_time || 'OPD').slice(0, 5),
            badgeClass: 'bg-blue-50 text-[#25388c] dark:bg-blue-900/30 dark:text-blue-300',
            title: appt.patient_name || 'Patient',
            subtitle: `${appt.doctor_name ? `Dr. ${appt.doctor_name.replace(/^Dr\.\s*/i, '')}` : 'Doctor Assigned'} · ${appt.department_name || 'OPD'}`,
            status: appt.status,
            to: '/admin/appointments',
          }))}
        />

        <ActivityFeed
          title="Live Queue"
          subtitle={`${waitingCount} waiting · ${todayEncounters.length} total tokens today`}
          viewAllTo="/admin/queue-management"
          viewAllLabel="Queue Board →"
          emptyTitle="No tokens issued today"
          items={todayEncounters.slice(0, 6).map((enc) => ({
            id: enc.id,
            badgeText: `T-${enc.token_number || 1}`,
            title: enc.patient_name,
            subtitle: `${enc.doctor_name ? `Dr. ${enc.doctor_name.replace(/^Dr\.\s*/i, '')} · ` : ''}${enc.department_name || 'General OPD'}`,
            status: enc.status,
            to: '/admin/queue-management',
          }))}
        />

        <ActivityFeed
          title="Recent Registrations"
          subtitle="Print registration & OPD slip"
          viewAllTo="/admin/patients"
          viewAllLabel="All Patients →"
          emptyTitle="No patient registrations found"
          items={(data?.recent_registrations || patients || []).slice(0, 6).map((patient: any) => ({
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
              >
                <Printer className="h-3.5 w-3.5 text-slate-500" />
                <span>Print Slip</span>
              </button>
            ),
          }))}
        />

        <ActivityFeed
          title="Doctor Availability"
          subtitle={`${availableDoctors.length} active doctors on roster`}
          viewAllTo="/admin/doctors"
          viewAllLabel="All Doctors →"
          emptyTitle="No active doctors found"
          emptyIcon={<UserCheck className="h-8 w-8 text-slate-300" />}
          items={doctors.slice(0, 6).map((doc: any) => ({
            id: doc.id,
            badgeText: doc.full_name?.replace(/^Dr\.\s*/i, '')?.charAt(0) || 'D',
            badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 rounded-full',
            title: doc.full_name?.startsWith('Dr.') ? doc.full_name : `Dr. ${doc.full_name || 'Doctor'}`,
            subtitle: `${doc.department_name || doc.specialization || 'Ayurveda Consultant'}`,
            status: doc.is_active === false || doc.status === 'INACTIVE' ? 'OFFLINE' : 'AVAILABLE',
            to: '/admin/doctors',
          }))}
        />
      </div>
    </div>
  )
}

