import { useEffect, useState, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, errorMessage, reportsApi } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { cn } from '../../lib/utils'
import { printPatientSlip } from '../../lib/patientPrint'
import {
  Users, Calendar, Stethoscope, Building2, UserPlus, CalendarPlus,
  Activity, Pill, Package, Bed, BriefcaseMedical,
  Phone, HeartPulse, ArrowUpRight, Printer, RefreshCw, AlertTriangle,
  Clock, Settings
} from 'lucide-react'
import {
  ResponsiveContainer, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, AreaChart, Area
} from 'recharts'

interface DashboardData {
  todays_patients_count: number
  todays_appointments_count: number
  department_count: number
  active_doctors_count: number
  recent_registrations: {
    id: string
    uhid: string
    full_name: string
    mobile: string
    created_at: string
  }[]
  todays_appointments: {
    id: string
    patient_name: string
    doctor_name: string
    token_number: number
    status: string
  }[]
}

interface Medicine {
  id: string
  name: string
  stock_qty: number
  unit: string
  low_stock: boolean
  is_expired: boolean
  near_expiry: boolean
  batch_number: string
}

interface Bill {
  id: string
  bill_no: string
  patient_name: string
  patient_uhid?: string
  total_amount: number
  paid_amount: number
  due_amount: number
  payment_status: string
  created_at: string
}

interface Encounter {
  id: string
  patient_id?: string
  uhid?: string
  patient_name: string
  department_name?: string
  doctor_name?: string
  encounter_type: string
  visit_type?: string
  visit_date?: string
  referral_id?: string
  status: string
  token_number?: number
  created_at: string
}

interface Admission {
  id: string
  admission_no: string
  patient_name: string
  uhid?: string
  ward_name?: string
  bed_no?: string
  status: string
  admission_date?: string
  created_at: string
}

interface WardOccupancyRow {
  ward_id: string
  ward_name: string
  total_beds: number
  available_beds: number
  occupied_beds: number
  reserved_beds?: number
  maintenance_beds?: number
}

interface AppointmentItem {
  id: string
  appointment_date: string
  token_number: number
  status: string
  patient_name?: string
  doctor_name?: string
  time_slot?: string
}

const ADMIN_ROLES = ['SUPER_ADMIN', 'HOSPITAL_ADMIN']

export default function Dashboard() {
  const { user } = useAuth()
  const rawRole = user?.role_name ?? ''
  const isAdmin = ADMIN_ROLES.includes(rawRole)

  // Allow admin to preview role dashboards if desired
  const [activeRoleView, setActiveRoleView] = useState<string>('RECEPTIONIST')
  const effectiveRole = isAdmin ? activeRoleView : (rawRole || 'RECEPTIONIST')

  const [data, setData] = useState<DashboardData | null>(null)
  const [medicines, setMedicines] = useState<Medicine[]>([])
  const [bills, setBills] = useState<Bill[]>([])
  const [encounters, setEncounters] = useState<Encounter[]>([])
  const [admissions, setAdmissions] = useState<Admission[]>([])
  const [wardOccupancy, setWardOccupancy] = useState<WardOccupancyRow[]>([])
  const [appointments, setAppointments] = useState<AppointmentItem[]>([])
  const [reportSummary, setReportSummary] = useState<any>(null)
  const [deptDistribution, setDeptDistribution] = useState<any[]>([])
  const [footfallView, setFootfallView] = useState<'today' | '7days' | 'all'>('today')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  const loadAllData = async () => {
    setRefreshing(true)
    setError('')
    try {
      const thirtyDaysAgo = new Date()
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
      const fromStr = thirtyDaysAgo.toISOString().split('T')[0]
      const toStr = new Date().toISOString().split('T')[0]

      const [dashRes, medsRes, billsRes, encRes, admRes, occRes, apptRes, summaryRes, deptDistRes] = await Promise.allSettled([
        api.get<{ data: DashboardData }>('/dashboard'),
        api.get<{ data: Medicine[] }>('/medicines'),
        api.get<{ data: Bill[] }>('/bills'),
        api.get<{ data: Encounter[] }>('/encounters'),
        api.get<{ data: Admission[] }>('/admissions'),
        api.get<{ data: WardOccupancyRow[] }>('/wards/occupancy'),
        api.get<{ data: AppointmentItem[] }>('/appointments'),
        reportsApi.getSummary({ from: fromStr, to: toStr }),
        reportsApi.getDepartmentDistribution({ from: fromStr, to: toStr }),
      ])

      if (dashRes.status === 'fulfilled') setData(dashRes.value.data.data)
      if (medsRes.status === 'fulfilled') setMedicines(medsRes.value.data.data || [])
      if (billsRes.status === 'fulfilled') setBills(billsRes.value.data.data || [])
      if (encRes.status === 'fulfilled') setEncounters(encRes.value.data.data || [])
      if (admRes.status === 'fulfilled') setAdmissions(admRes.value.data.data || [])
      if (occRes.status === 'fulfilled') setWardOccupancy(occRes.value.data.data || [])
      if (apptRes.status === 'fulfilled') setAppointments(apptRes.value.data.data || [])
      if (summaryRes.status === 'fulfilled') setReportSummary(summaryRes.value.data || null)
      if (deptDistRes.status === 'fulfilled' && deptDistRes.value.data?.rows) {
        setDeptDistribution(deptDistRes.value.data.rows)
      }
    } catch (err) {
      setError(errorMessage(err, 'Failed to fetch some dashboard metrics'))
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadAllData()
  }, [])

  // Helper for comparing with today's local date
  const todayStr = useMemo(() => {
    const d = new Date()
    const year = d.getFullYear()
    const month = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }, [])

  const isTodayDate = (dateStr?: string) => {
    if (!dateStr) return false
    const d = new Date(dateStr)
    return d.toDateString() === new Date().toDateString() || dateStr.startsWith(todayStr)
  }

  // Metrics Calculations (100% Real Database Derived - Strict Today Metrics)
  const todaysAppointmentsCount = data?.todays_appointments_count ?? 
    appointments.filter(a => isTodayDate(a.appointment_date) && a.status !== 'CANCELLED').length

  const checkedInCount = encounters.filter(e => {
    return isTodayDate(e.created_at || e.visit_date) && (e.status === 'IN_CONSULTATION' || e.status === 'COMPLETED')
  }).length

  const waitingCount = encounters.filter(e => {
    return isTodayDate(e.created_at || e.visit_date) && (e.status === 'REGISTERED' || e.status === 'WAITING')
  }).length

  const pendingRequestsCount = appointments.filter(a => {
    return isTodayDate(a.appointment_date) && a.status === 'SCHEDULED'
  }).length

  const inConsultCount = encounters.filter(e => isTodayDate(e.created_at || e.visit_date) && e.status === 'IN_CONSULTATION').length
  const completedCount = encounters.filter(e => isTodayDate(e.created_at || e.visit_date) && e.status === 'COMPLETED').length

  // Today Live Queue
  const todayLiveQueue = encounters.filter(e => isTodayDate(e.created_at || e.visit_date) && e.status !== 'CANCELLED')

  // Real Bed & Ward Occupancy from DB /wards/occupancy
  const bedTotal = wardOccupancy.length > 0 
    ? wardOccupancy.reduce((acc, w) => acc + w.total_beds, 0)
    : (reportSummary?.bed_total ?? 22)
  const bedOccupied = wardOccupancy.length > 0
    ? wardOccupancy.reduce((acc, w) => acc + w.occupied_beds, 0)
    : (reportSummary?.bed_occupied ?? admissions.filter(a => a.status === 'ADMITTED').length)
  const bedAvailable = Math.max(0, bedTotal - bedOccupied)
  const bedOccupancyPct = bedTotal > 0 ? Math.round((bedOccupied / bedTotal) * 100) : 0

  // Financial Metrics
  const totalInvoiced = bills.reduce((sum, b) => sum + (b.total_amount || 0), 0)
  const totalCollected = bills.reduce((sum, b) => sum + (b.paid_amount || 0), 0)
  const totalDue = bills.reduce((sum, b) => sum + (b.due_amount || (b.total_amount - (b.paid_amount || 0))), 0)
  const pendingBills = bills.filter(b => b.payment_status === 'UNPAID' || b.payment_status === 'PARTIAL')

  // Stock Intelligence
  const lowStockMeds = medicines.filter(m => m.low_stock || m.stock_qty < 100)
  const criticalStockMeds = medicines.filter(m => m.stock_qty <= 20)
  const nearExpiryMeds = medicines.filter(m => m.near_expiry)

  // 1. Daily Footfall Chart Data (Calculated strictly from real encounters for selected view)
  const footfallData = useMemo(() => {
    const hours = ['8AM', '9AM', '10AM', '11AM', '12PM', '1PM', '2PM', '3PM']
    const now = new Date()
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)

    let src = encounters
    if (footfallView === 'today') {
      src = encounters.filter(e => isTodayDate(e.created_at || e.visit_date))
    } else if (footfallView === '7days') {
      src = encounters.filter(e => new Date(e.created_at || e.visit_date || '') >= sevenDaysAgo)
    }

    return hours.map(h => {
      const hourNum = parseInt(h)
      const hour24 = h.includes('PM') && hourNum !== 12 ? hourNum + 12 : (h.includes('AM') && hourNum === 12 ? 0 : hourNum)
      const inThisHour = src.filter(e => new Date(e.created_at).getHours() === hour24)
      return {
        time: h,
        checkedIn: inThisHour.filter(e => e.status === 'IN_CONSULTATION' || e.status === 'COMPLETED').length,
        completed: inThisHour.filter(e => e.status === 'COMPLETED').length,
      }
    })
  }, [encounters, footfallView, todayStr])

  // 2. Appointments by Channel Donut Chart Data (Calculated dynamically from real encounters)
  const channelData = useMemo(() => {
    const now = new Date()
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)

    let src = encounters
    if (footfallView === 'today') {
      src = encounters.filter(e => isTodayDate(e.created_at || e.visit_date))
    } else if (footfallView === '7days') {
      src = encounters.filter(e => new Date(e.created_at || e.visit_date || '') >= sevenDaysAgo)
    }

    const walkin = src.filter(e => !e.referral_id && (!e.visit_type || e.visit_type === 'NEW')).length
    const followup = src.filter(e => e.visit_type === 'FOLLOW_UP').length
    const referral = src.filter(e => Boolean(e.referral_id)).length
    const total = walkin + followup + referral

    if (total > 0) {
      return {
        total,
        items: [
          { name: 'Walk-in (New)', value: walkin, percentage: Math.round((walkin / total) * 100), color: '#94a3b8' },
          { name: 'Follow-up', value: followup, percentage: Math.round((followup / total) * 100), color: '#25388c' },
          { name: 'Referral', value: referral, percentage: Math.round((referral / total) * 100), color: '#0d9488' },
        ],
      }
    }
    return {
      total: 0,
      items: [
        { name: 'Walk-in (New)', value: 0, percentage: 0, color: '#94a3b8' },
        { name: 'Follow-up', value: 0, percentage: 0, color: '#25388c' },
        { name: 'Referral', value: 0, percentage: 0, color: '#0d9488' },
      ],
    }
  }, [encounters, footfallView, todayStr])

  // 3. Bed Donut Chart Data
  const bedDonutData = useMemo(() => [
    { name: 'Occupied', value: bedOccupied, color: '#F59E0B' }, // Vibrant Amber
    { name: 'Available', value: bedAvailable, color: '#E2E8F0' }, // Slate Gray
  ], [bedOccupied, bedAvailable])

  // 4. Department Clinical Distribution Donut Chart Data
  const deptDonutData = useMemo(() => {
    const palette = ['#0F766E', '#14B8A6', '#6366F1', '#F59E0B', '#EC4899', '#8B5CF6']
    if (deptDistribution && deptDistribution.length > 0) {
      const valid = deptDistribution
        .filter(d => d.department_name && d.department_name !== 'Total')
        .map((d, i) => {
          const totalActivity = (d.opd || 0) + (d.ipd || 0) + (d.procedures || 0)
          return {
            name: d.department_name.replace(/\(.*?\)/g, '').trim(),
            value: totalActivity,
            color: palette[i % palette.length],
          }
        })
        .filter(d => d.value > 0)
      if (valid.length > 0) return valid.slice(0, 6)
    }
    return []
  }, [deptDistribution])

  const statusBadgeClass = (s: string) => {
    switch (s) {
      case 'COMPLETED':
      case 'PAID':
      case 'OPTIMAL':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/30 dark:text-emerald-400'
      case 'IN_CONSULTATION':
      case 'PARTIAL':
      case 'PROCESSING':
        return 'bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-950/30 dark:text-blue-400'
      case 'WAITING':
      case 'REGISTERED':
      case 'LOW STOCK':
      case 'STABLE':
        return 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/30 dark:text-amber-400'
      case 'CANCELLED':
      case 'UNPAID':
      case 'CRITICAL':
        return 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-950/30 dark:text-rose-400'
      default:
        return 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300'
    }
  }

  const roleTitle = useMemo(() => {
    switch (effectiveRole) {
      case 'RECEPTIONIST': return 'Receptionist Dashboard'
      case 'DOCTOR': return 'Doctor Dashboard'
      case 'PHARMACIST': return 'Pharmacy Dashboard'
      case 'BILLING_ACCOUNTS': return 'Billing & Accounts Dashboard'
      case 'SUPER_ADMIN':
      case 'HOSPITAL_ADMIN': return 'Executive Administrator Dashboard'
      default: return 'Receptionist Dashboard'
    }
  }, [effectiveRole])

  if (loading && !data) {
    return (
      <div className="flex h-96 flex-col items-center justify-center space-y-4">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-[#25388c] border-t-transparent" />
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground animate-pulse">Loading Hospital Analytics...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-12">
      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:bg-rose-950/20 dark:border-rose-900/30">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      {/* ──────────────────────────────────────────────────────────
          SECTION 1: Dashboard Top Title & Main Action Buttons (Screenshot exact match)
      ────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl md:text-2xl font-semibold text-slate-800 dark:text-slate-100 tracking-tight">
            {roleTitle}
          </h1>

          {/* Admin Role Selector Pills */}
          {isAdmin && (
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-medium">
              {[
                { role: 'RECEPTIONIST', label: 'Receptionist' },
                { role: 'DOCTOR', label: 'Doctor' },
                { role: 'SUPER_ADMIN', label: 'Executive' },
              ].map(r => (
                <button
                  key={r.role}
                  onClick={() => setActiveRoleView(r.role)}
                  className={cn(
                    'px-2.5 py-1 rounded-lg transition-all cursor-pointer',
                    effectiveRole === r.role
                      ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-white shadow-xs font-medium'
                      : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Action Buttons: + New Appointment & Register Patient */}
        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/admin/appointments"
            className="inline-flex items-center gap-2 rounded-xl bg-[#25388c] hover:bg-[#1d2d73] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-all cursor-pointer"
          >
            <CalendarPlus className="h-4 w-4" />
            <span>+ New Appointment</span>
          </Link>

          <Link
            to="/admin/patients/new"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-5 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 shadow-xs transition-all cursor-pointer"
          >
            <UserPlus className="h-4 w-4 text-slate-500 dark:text-slate-400" />
            <span>Register Patient</span>
          </Link>

          <button
            onClick={loadAllData}
            disabled={refreshing}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors shadow-xs cursor-pointer"
            title="Refresh Hospital Data"
          >
            <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
          </button>
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────────
          SECTION 2: 4 Primary KPI Hero Stat Cards (Screenshot exact match)
      ────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Today's Appointments */}
        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_4px_20px_rgba(37,56,140,0.06)] transition-all flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Today's Appointments</p>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-slate-800 dark:text-slate-100 tracking-tight">
                {todaysAppointmentsCount}
              </span>
              {todaysAppointmentsCount > 0 ? (
                <span className="inline-flex items-center rounded-md bg-[#059669] px-2 py-0.5 text-xs font-bold text-white shadow-xs">
                  {todaysAppointmentsCount} Booked
                </span>
              ) : (
                <span className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  0 Today
                </span>
              )}
            </div>
            <p className="mt-2.5 text-xs font-normal text-slate-400 dark:text-slate-500">scheduled for today</p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#25388c] text-white shadow-[0_8px_20px_rgba(37,56,140,0.38)]">
            <Calendar className="h-5 w-5" />
          </div>
        </div>

        {/* Card 2: Patients Checked In */}
        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_4px_20px_rgba(16,185,129,0.06)] transition-all flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Patients Checked In</p>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-slate-800 dark:text-slate-100 tracking-tight">
                {checkedInCount}
              </span>
              {checkedInCount > 0 ? (
                <span className="inline-flex items-center rounded-md bg-[#059669] px-2 py-0.5 text-xs font-bold text-white shadow-xs">
                  Active
                </span>
              ) : (
                <span className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  0 Today
                </span>
              )}
            </div>
            <p className="mt-2.5 text-xs font-normal text-slate-400 dark:text-slate-500">so far today</p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#10b981] text-white shadow-[0_8px_20px_rgba(16,185,129,0.38)]">
            <Users className="h-5 w-5" />
          </div>
        </div>

        {/* Card 3: Waiting in Queue */}
        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_4px_20px_rgba(245,158,11,0.06)] transition-all flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Waiting in Queue</p>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-slate-800 dark:text-slate-100 tracking-tight">
                {waitingCount}
              </span>
              {waitingCount > 0 ? (
                <span className="inline-flex items-center rounded-md bg-[#f59e0b] px-2 py-0.5 text-xs font-bold text-white shadow-xs animate-pulse">
                  Live
                </span>
              ) : (
                <span className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Queue Empty
                </span>
              )}
            </div>
            <p className="mt-2.5 text-xs font-normal text-slate-400 dark:text-slate-500">currently in queue</p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#f59e0b] text-white shadow-[0_8px_20px_rgba(245,158,11,0.38)]">
            <Activity className="h-5 w-5" />
          </div>
        </div>

        {/* Card 4: Pending Requests */}
        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-5 shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:shadow-[0_4px_20px_rgba(239,68,68,0.06)] transition-all flex items-start justify-between">
          <div>
            <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Pending Requests</p>
            <div className="mt-2.5 flex items-baseline gap-2">
              <span className="text-2xl font-semibold text-slate-800 dark:text-slate-100 tracking-tight">
                {pendingRequestsCount}
              </span>
              {pendingRequestsCount > 0 ? (
                <span className="inline-flex items-center rounded-md bg-[#ef4444] px-2 py-0.5 text-xs font-bold text-white shadow-xs">
                  {pendingRequestsCount} Pending
                </span>
              ) : (
                <span className="inline-flex items-center rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  0 Pending
                </span>
              )}
            </div>
            <p className="mt-2.5 text-xs font-normal text-slate-400 dark:text-slate-500">scheduled for today</p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#ef4444] text-white shadow-[0_8px_20px_rgba(239,68,68,0.38)]">
            <Clock className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────────
          SECTION 3: Visual Analytics (Daily Footfall & Appointments by Channel - Screenshot exact match)
      ────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Daily Footfall Curve Chart */}
        <div className="lg:col-span-7 xl:col-span-8 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div className="flex items-center gap-3">
              <h3 className="text-sm sm:text-base font-semibold text-slate-700 dark:text-slate-200">Daily Footfall</h3>
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-semibold">
                {(['today', '7days', 'all'] as const).map(v => (
                  <button
                    key={v}
                    onClick={() => setFootfallView(v)}
                    className={cn(
                      'px-2.5 py-1 rounded-md transition-all cursor-pointer',
                      footfallView === v
                        ? 'bg-white dark:bg-slate-900 text-[#25388c] dark:text-white shadow-xs font-bold'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                    )}
                  >
                    {v === 'today' ? 'Today' : v === '7days' ? 'Last 7 Days' : 'All-Time'}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs font-medium">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full bg-[#25388c]" />
                Checked In
              </span>
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="h-2.5 w-2.5 rounded-full bg-[#0d9488]" />
                Completed
              </span>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={footfallData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="checkedInGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#25388c" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#25388c" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="completedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0d9488" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0d9488" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} axisLine={false} domain={[0, Math.max(5, ...footfallData.map(d => Math.max(d.checkedIn, d.completed)))]} allowDecimals={false} />
                <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: 'none', borderRadius: '12px', color: '#fff', fontSize: '12px' }} />
                <Area type="monotone" dataKey="checkedIn" stroke="#25388c" strokeWidth={2.5} fillOpacity={1} fill="url(#checkedInGrad)" name="Checked In" />
                <Area type="monotone" dataKey="completed" stroke="#0d9488" strokeWidth={2.5} fillOpacity={1} fill="url(#completedGrad)" name="Completed" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Right: Appointments by Channel Donut Chart */}
        <div className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <h3 className="text-sm sm:text-base font-semibold text-slate-700 dark:text-slate-200">Appointments by Channel</h3>
            <span className="text-xs text-muted-foreground capitalize">
              {footfallView === 'today' ? 'Today' : footfallView === '7days' ? 'Last 7 Days' : 'All-Time'}
            </span>
          </div>

          <div className="relative my-auto flex items-center justify-center py-2">
            <div className="h-56 w-56">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={channelData.items}
                    innerRadius={68}
                    outerRadius={92}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {channelData.items.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Center Total in Donut */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Total</span>
              <span className="text-3xl font-semibold text-[#1e2b60] dark:text-white mt-0.5">
                {channelData.total}
              </span>
            </div>
          </div>

          {/* Bottom Legend with percentages */}
          <div className="mt-4 flex items-center justify-center gap-6 border-t border-slate-100 dark:border-slate-800 pt-4 text-xs font-medium text-slate-600 dark:text-slate-300">
            {channelData.items.map(c => (
              <span key={c.name} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                <span>{c.name}</span>
                <span className="text-slate-400 font-normal">({c.percentage}%)</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Floating Settings Gear Button on right edge (Screenshot match) */}
      <button
        onClick={() => navigate('/admin/profile')}
        className="fixed right-0 top-1/2 -translate-y-1/2 z-40 flex h-10 w-9 items-center justify-center rounded-l-xl bg-[#25388c] hover:bg-[#1d2d73] text-white shadow-xl transition-all cursor-pointer"
        title="Settings & Role Preferences"
      >
        <Settings className="h-4 w-4" />
      </button>

      {/* ──────────────────────────────────────────────────────────
          SECTION 4: Secondary Quick Metrics Strip
      ────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-3.5 shadow-xs">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-50 text-[#25388c] dark:bg-blue-950/40 dark:text-blue-300">
            <Calendar className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-muted-foreground truncate">Appointments</div>
            <div className="text-lg font-semibold text-foreground">{todaysAppointmentsCount}</div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-3.5 shadow-xs">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-purple-50 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300">
            <Stethoscope className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-muted-foreground truncate">Doctors on Duty</div>
            <div className="text-lg font-semibold text-foreground">{data?.active_doctors_count ?? 0}</div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-3.5 shadow-xs">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
            <Building2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-muted-foreground truncate">Departments</div>
            <div className="text-lg font-semibold text-foreground">{data?.department_count ?? 0}</div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-3.5 shadow-xs">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300">
            <BriefcaseMedical className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-muted-foreground truncate">Panchakarma</div>
            <div className="text-lg font-semibold text-foreground">{reportSummary?.treatment_plans ?? 0} Plans</div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-3.5 shadow-xs">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
            <HeartPulse className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-muted-foreground truncate">Active IPD</div>
            <div className="text-lg font-semibold text-foreground">{admissions.filter(a => a.status === 'ADMITTED').length || (reportSummary?.current_ipd ?? 0)} Cases</div>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-3.5 shadow-xs">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
            <Pill className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-muted-foreground truncate">Medicine Stock</div>
            <div className="text-lg font-semibold text-foreground">{medicines.length} Types</div>
          </div>
        </div>
      </div>

      {/* ──────────────────────────────────────────────────────────
          SECTION 5: Bed Status Donut & Department Caseload
      ────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Chart 1: Room & Bed Status */}
        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-foreground text-sm">Room & Bed Status</span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">Real-time IPD bed occupancy</p>
            </div>
            <span className="rounded-full bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1 text-xs font-bold text-amber-600 dark:text-amber-400">
              {bedOccupied} / {bedTotal} Beds
            </span>
          </div>

          <div className="relative my-4 flex items-center justify-center">
            <div className="h-52 w-52">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={bedDonutData}
                    innerRadius={64}
                    outerRadius={88}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {bedDonutData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-black text-foreground">{bedOccupancyPct}%</span>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Occupied</span>
            </div>
          </div>

          <div className="flex items-center justify-center gap-6 border-t border-border/50 pt-4 text-xs font-semibold">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-[#F59E0B]" />
              <span className="text-foreground">Occupied: {bedOccupied}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-slate-300 dark:bg-slate-700" />
              <span className="text-muted-foreground">Available: {bedAvailable}</span>
            </div>
          </div>
        </div>

        {/* Chart 2: Ayurvedic Specialty Caseload */}
        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div>
              <span className="font-semibold text-foreground text-sm">Clinical Caseload</span>
              <p className="text-xs text-muted-foreground mt-0.5">Distribution across Ayurvedic specialties</p>
            </div>
            <span className="rounded-full bg-teal-50 dark:bg-teal-950/40 px-2.5 py-1 text-xs font-bold text-teal-700 dark:text-teal-300">
              Active OPD
            </span>
          </div>

          {deptDonutData.length > 0 ? (
            <>
              <div className="relative my-4 flex items-center justify-center">
                <div className="h-52 w-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={deptDonutData}
                        innerRadius={60}
                        outerRadius={84}
                        paddingAngle={3}
                        dataKey="value"
                      >
                        {deptDonutData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-xl font-black text-foreground">
                    {deptDonutData.reduce((acc, d) => acc + d.value, 0)}
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Cases</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 border-t border-border/50 pt-3 text-[11px]">
                {deptDonutData.slice(0, 4).map((d) => (
                  <div key={d.name} className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: d.color }} />
                    <span className="truncate text-muted-foreground">{d.name}</span>
                    <span className="ml-auto font-bold text-foreground">{d.value}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="my-auto py-12 text-center text-xs text-muted-foreground">
              No clinical cases recorded in this period.
            </div>
          )}
        </div>

        {/* Card 3: Financial Summary & Dues */}
        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground text-sm">Financial Collections</span>
              <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                FY 2026
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">Billing summary & outstanding dues</p>
          </div>

          <div className="my-4 space-y-4">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/50 p-4 border border-slate-100 dark:border-slate-800">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Collected</span>
              <div className="text-2xl font-extrabold text-[#111827] dark:text-white mt-1">
                ₹{totalCollected.toLocaleString('en-IN')}
              </div>
              <div className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                From ₹{totalInvoiced.toLocaleString('en-IN')} Invoiced
              </div>
            </div>

            <div className="flex items-center justify-between text-xs px-1">
              <span className="text-slate-500">Outstanding Dues:</span>
              <span className="font-bold text-rose-600 dark:text-rose-400">₹{totalDue.toLocaleString('en-IN')}</span>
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

      {/* ──────────────────────────────────────────────────────────
          SECTION 6: Stock Intelligence & Ward Capacity & Emergency SOS
      ────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Stock Intelligence */}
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
                    <div className={cn(
                      'grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-bold',
                      isCrit ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60' : 'bg-blue-100 text-[#25388c] dark:bg-blue-950/60'
                    )}>
                      <Pill className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-foreground truncate">{med.name}</div>
                      <div className="text-[10px] text-muted-foreground uppercase">{med.batch_number || 'Batch #2026-A'}</div>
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
            <span>Critical Items: <strong className="text-rose-600">{criticalStockMeds.length}</strong></span>
            <span>Low Stock: <strong className="text-amber-600">{lowStockMeds.length}</strong></span>
            <span>Near Expiry: <strong className="text-purple-600">{nearExpiryMeds.length}</strong></span>
          </div>
        </div>

        {/* Ward Capacity Progress Bars */}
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
              wardOccupancy.map(w => {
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
              <div className="py-6 text-center text-xs text-muted-foreground">
                No ward data available
              </div>
            )}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-border/50 pt-3 text-xs">
            <span className="text-muted-foreground">Total Ward Occupancy:</span>
            <span className="font-bold text-foreground">{bedOccupied} Occupied · {bedAvailable} Free</span>
          </div>
        </div>

        {/* Emergency SOS Directory */}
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
            ].map(e => (
              <div key={e.name} className="flex items-center justify-between rounded-xl bg-slate-50/70 dark:bg-slate-800/50 p-2.5 border border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <span className="text-lg">{e.icon}</span>
                  <div>
                    <div className="text-xs font-bold text-foreground">{e.name}</div>
                    <div className="text-[10px] text-muted-foreground">{e.ext} · {e.phone}</div>
                  </div>
                </div>
                <a
                  href={`tel:${e.phone.replace(/\s+/g, '')}`}
                  className="grid h-8 w-8 place-items-center rounded-lg bg-blue-50 text-[#25388c] dark:bg-blue-950/60 dark:text-blue-300 hover:bg-blue-100 transition-colors"
                  title="Call Extension"
                >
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

      {/* ──────────────────────────────────────────────────────────
          SECTION 7: Live OPD Encounters & Recent Patients with Print Slip
      ────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Live OPD Queue */}
        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-foreground text-sm">Live OPD Queue</h3>
              <p className="text-xs text-muted-foreground">{waitingCount} Patients waiting · {inConsultCount} In-Clinic · {completedCount} Done</p>
            </div>
            <Link to="/admin/encounters" className="text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline">
              View All Encounters →
            </Link>
          </div>

          <div className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/60">
            {todayLiveQueue.length > 0 ? (
              todayLiveQueue.slice(0, 5).map((enc) => (
                <div key={enc.id} className="flex items-center justify-between p-3 bg-card hover:bg-muted/30 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-teal-50 text-[#25388c] dark:bg-teal-950/50 font-bold text-xs">
                      T-{enc.token_number || 1}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-foreground">{enc.patient_name}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {enc.uhid || 'N/A'} · {enc.department_name || 'General OPD'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase', statusBadgeClass(enc.status))}>
                      {enc.status.replace(/_/g, ' ')}
                    </span>
                    <Link
                      to={`/admin/consultation?encounter_id=${enc.id}`}
                      className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      title="Open Consultation"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center bg-card">
                <Users className="h-6 w-6 mx-auto mb-2 text-slate-300 dark:text-slate-600" />
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">No patients in OPD queue today</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">Patients registered or checked in today will appear here in real time.</p>
              </div>
            )}
          </div>
        </div>

        {/* Recent Registrations with Direct Print Slip Button */}
        <div className="rounded-2xl border border-slate-100 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-foreground text-sm">Recent Patient Registrations</h3>
              <p className="text-xs text-muted-foreground">Quick print registration & OPD slip</p>
            </div>
            <Link to="/admin/patients" className="text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline">
              View Directory →
            </Link>
          </div>

          <div className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/60">
            {(data?.recent_registrations || []).length > 0 ? (
              (data?.recent_registrations || []).slice(0, 5).map((patient) => (
                <div key={patient.id} className="flex items-center justify-between p-3 bg-card hover:bg-muted/30 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 dark:bg-slate-800 text-foreground font-bold text-xs">
                      {patient.full_name?.charAt(0) || 'P'}
                    </div>
                    <div>
                      <div className="text-xs font-bold text-foreground">{patient.full_name}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {patient.uhid} · {patient.mobile || 'No contact'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={async () => {
                        try {
                          const res = await api.get<{ data: any }>(`/patients/${patient.id}`)
                          printPatientSlip(res.data.data ?? res.data)
                        } catch {
                          printPatientSlip({
                            uhid: patient.uhid,
                            full_name: patient.full_name,
                            mobile: patient.mobile,
                            created_at: patient.created_at,
                          })
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 shadow-xs cursor-pointer"
                      title="Print Official Registration & OPD Slip"
                    >
                      <Printer className="h-3.5 w-3.5 text-slate-500" />
                      <span>Print Slip</span>
                    </button>

                    <Link
                      to={`/admin/patients/${patient.id}`}
                      className="rounded-lg p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                      title="View Profile"
                    >
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-8 text-center bg-card">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">No patient registrations found</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
