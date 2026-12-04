import { useEffect, useState, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { printAppointmentSlip, type AppointmentSlipData } from '../../lib/patientPrint'
import { PatientCombobox } from '../../components/PatientCombobox'
import { toast } from 'sonner'
import {
  Search,
  Calendar as CalendarIcon,
  X,
  CalendarPlus,
  Clock,
  CheckCircle2,
  XCircle,
  Printer,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Eye,
  Phone,
  Sparkles,
  Home,
  ListFilter,
  RotateCcw,
  Check,
  AlertCircle,
  UserCheck,
  Mail,
  Edit2,
  Trash2
} from 'lucide-react'

interface Appointment {
  id: string
  patient_id: string
  patient_name: string
  patient_uhid: string
  doctor_id: string
  doctor_name: string
  appointment_date: string
  token_number: number
  time_slot: string
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED' | string
  reason: string
  created_at?: string
}

interface Patient {
  id: string
  uhid: string
  full_name: string
  gender: string
  age?: number
  mobile: string
  email?: string
  photo_url?: string
  city?: string
  blood_group?: string
  is_active?: boolean
}

interface Doctor {
  id: string
  full_name: string
  email?: string
  mobile?: string
  department_id: string
  department_name: string
  specialization: string
  qualification?: string
  room_no?: string
  consultation_fee: number
  is_active: boolean
}

interface Department {
  id: string
  code: string
  name: string
  type: string
  room_no?: string
}

const TIME_SLOTS = [
  '09:00 AM',
  '10:00 AM',
  '11:30 AM',
  '12:30 PM',
  '02:00 PM',
  '03:30 PM',
  '04:30 PM',
  '05:30 PM',
]

export default function Appointments() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') || 'all'
  // PatientNew links here with ?patient_id=...&patient_name=... after OPD
  // registration. Default the list search and the booking form to that
  // patient so unrelated patients are not presented as the intended one.
  const linkedPatientID = searchParams.get('patient_id') || ''
  const linkedPatientName = searchParams.get('patient_name') || ''

  // Data states
  const [appointments, setAppointments] = useState<Appointment[] | null>(null)
  const [patients, setPatients] = useState<Patient[]>([])
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState(linkedPatientName)
  const [departmentFilter, setDepartmentFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [dateFilter, setDateFilter] = useState('')
  const [quickDateFilter, setQuickDateFilter] = useState<'ALL' | 'TODAY' | 'UPCOMING' | 'PAST'>('ALL')
  const [sortBy, setSortBy] = useState<'recent' | 'date_asc' | 'date_desc' | 'token'>('recent')

  // Pagination
  const [currentPage, setCurrentPage] = useState(1)
  const pageSize = 10

  // Calendar State for Calendar Tab
  const [calendarDate, setCalendarDate] = useState(new Date())

  // View / Edit Appointment Modals
  const [viewingAppt, setViewingAppt] = useState<Appointment | null>(null)
  const [editingAppt, setEditingAppt] = useState<Appointment | null>(null)
  const [editForm, setEditForm] = useState({
    doctor_id: '',
    appointment_date: '',
    time_slot: '09:00 AM',
    status: 'SCHEDULED',
    reason: '',
  })
  const [savingEdit, setSavingEdit] = useState(false)

  const openEditModal = (a: Appointment) => {
    setEditingAppt(a)
    setEditForm({
      doctor_id: a.doctor_id,
      appointment_date: (a.appointment_date || '').slice(0, 10),
      time_slot: a.time_slot || '09:00 AM',
      status: a.status,
      reason: a.reason || '',
    })
  }

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingAppt) return
    setSavingEdit(true)
    try {
      const origDate = (editingAppt.appointment_date || '').slice(0, 10)
      const rescheduled =
        editForm.doctor_id !== editingAppt.doctor_id ||
        editForm.appointment_date !== origDate ||
        editForm.time_slot !== (editingAppt.time_slot || '09:00 AM') ||
        editForm.reason !== (editingAppt.reason || '')

      if (rescheduled && editingAppt.status === 'SCHEDULED' && editForm.status !== 'CANCELLED') {
        await api.put(`/appointments/${editingAppt.id}/status`, { status: 'CANCELLED' })
        await api.post('/appointments', {
          patient_id: editingAppt.patient_id,
          doctor_id: editForm.doctor_id,
          appointment_date: editForm.appointment_date,
          time_slot: editForm.time_slot,
          reason: editForm.reason,
        })
        toast.success('Appointment updated & rescheduled!')
      } else if (editForm.status !== editingAppt.status) {
        await api.put(`/appointments/${editingAppt.id}/status`, { status: editForm.status })
        toast.success(`Appointment status updated to ${editForm.status}`)
      }
      setEditingAppt(null)
      await loadData()
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update appointment'))
    } finally {
      setSavingEdit(false)
    }
  }

  const handleDeleteAppt = async (a: Appointment) => {
    if (!window.confirm(`Cancel / remove appointment for ${a.patient_name}?`)) return
    await handleUpdateStatus(a, 'CANCELLED')
  }

  // New Appointment Form
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(activeTab === 'new')
  const [form, setForm] = useState({
    patient_id: linkedPatientID,
    doctor_id: '',
    department_id: '',
    appointment_date: new Date().toISOString().slice(0, 10),
    time_slot: '09:00 AM',
    mode: 'In-person (OPD)',
    reason: '',
  })

  // Load all primary data
  const loadData = async () => {
    setLoading(true)
    try {
      const [apptsRes, patientsRes, docsRes, deptsRes] = await Promise.all([
        api.get<{ data: Appointment[] }>('/appointments'),
        api.get<{ data: Patient[] }>('/patients').catch(() => ({ data: { data: [] } })),
        api.get<{ data: Doctor[] }>('/doctors').catch(() => ({ data: { data: [] } })),
        api.get<{ data: Department[] }>('/departments').catch(() => ({ data: { data: [] } })),
      ])

      setAppointments(apptsRes.data.data || [])
      setPatients(patientsRes.data.data || [])
      setDoctors(docsRes.data.data || [])
      setDepartments(deptsRes.data.data || [])
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to fetch appointments data'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    const refresh = () => { void loadData() }
    window.addEventListener('ahms:data-changed', refresh)
    return () => window.removeEventListener('ahms:data-changed', refresh)
  }, [])

  // Sync tab with modal
  useEffect(() => {
    if (activeTab === 'new') {
      setIsBookingModalOpen(true)
    }
  }, [activeTab])

  // Lookup maps
  const doctorsMap = useMemo(() => new Map(doctors.map((d) => [d.id, d])), [doctors])
  const patientsMap = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients])

  // Doctors filtered by selected department in booking modal
  const filteredDoctorsForBooking = useMemo(() => {
    if (!form.department_id) return doctors
    return doctors.filter((d) => d.department_id === form.department_id)
  }, [doctors, form.department_id])

  // Booking submit
  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.patient_id) {
      toast.error('Please select a patient')
      return
    }
    if (!form.doctor_id) {
      toast.error('Please select a doctor')
      return
    }
    if (!form.appointment_date) {
      toast.error('Please select an appointment date')
      return
    }

    setIsSubmitting(true)
    try {
      const payload = {
        patient_id: form.patient_id,
        doctor_id: form.doctor_id,
        // Keep the department consistent with the chosen doctor; the backend
        // rejects a mismatch so reception cannot book under the wrong specialist.
        department_id: form.department_id || doctorsMap.get(form.doctor_id)?.department_id || undefined,
        appointment_date: form.appointment_date,
        time_slot: form.time_slot,
        reason: form.reason ? `${form.mode ? '[' + form.mode + '] ' : ''}${form.reason}` : form.mode,
      }

      await api.post('/appointments', payload)
      window.dispatchEvent(new Event('ahms:data-changed'))
      toast.success('Appointment booked successfully with generated Queue Token!')
      setIsBookingModalOpen(false)

      // Reset form
      setForm({
        patient_id: '',
        doctor_id: '',
        department_id: '',
        appointment_date: new Date().toISOString().slice(0, 10),
        time_slot: '09:00 AM',
        mode: 'In-person (OPD)',
        reason: '',
      })

      // If activeTab is 'new', return to 'all'
      if (activeTab === 'new') {
        searchParams.delete('tab')
        setSearchParams(searchParams)
      }

      await loadData()
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to book appointment'))
    } finally {
      setIsSubmitting(false)
    }
  }

  // Update Status (Completed or Cancelled)
  const handleUpdateStatus = async (appt: Appointment, newStatus: 'COMPLETED' | 'CANCELLED') => {
    setUpdatingId(appt.id)
    try {
      if (newStatus === 'COMPLETED') {
        const doc = doctorsMap.get(appt.doctor_id)
        if (doc) {
          try {
            await api.post('/encounters', {
              patient_id: appt.patient_id,
              department_id: doc.department_id,
              doctor_id: appt.doctor_id,
              encounter_type: 'OPD',
              visit_type: 'NEW',
              visit_date: appt.appointment_date,
              consultation_fee: 0,
            })
          } catch {
            // Encounter auto-creation non-blocking
          }
        }
      }

      await api.put(`/appointments/${appt.id}/status`, { status: newStatus })
      toast.success(`Appointment marked as ${newStatus.toLowerCase()} successfully`)
      await loadData()
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update appointment status'))
    } finally {
      setUpdatingId(null)
    }
  }

  // Print Slip handler
  const handlePrint = (appt: Appointment) => {
    const doc = doctorsMap.get(appt.doctor_id)
    const pat = patientsMap.get(appt.patient_id)
    const slipData: AppointmentSlipData = {
      id: appt.id,
      token_number: appt.token_number,
      appointment_date: appt.appointment_date,
      time_slot: appt.time_slot || '09:00 AM',
      status: appt.status,
      patient_name: appt.patient_name || pat?.full_name || 'Patient',
      patient_uhid: appt.patient_uhid || pat?.uhid || '—',
      patient_mobile: pat?.mobile,
      patient_gender: pat?.gender,
      patient_age: pat?.age,
      doctor_name: appt.doctor_name || doc?.full_name || 'Doctor',
      department_name: doc?.department_name || 'Ayurveda General',
      specialization: doc?.specialization,
      consultation_fee: 0,
      reason: appt.reason,
      room_no: doc?.room_no || departments.find((d) => d.id === doc?.department_id || d.name === doc?.department_name)?.room_no,
    }
    printAppointmentSlip(slipData)
  }

  // Filtered & Sorted Appointments
  const filteredAppointments = useMemo(() => {
    if (!appointments) return []
    const todayStr = new Date().toISOString().slice(0, 10)

    let list = appointments.filter((a) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const doc = doctorsMap.get(a.doctor_id)
        const pat = patientsMap.get(a.patient_id)
        const matchPatient = a.patient_name?.toLowerCase().includes(q)
        const matchUHID = a.patient_uhid?.toLowerCase().includes(q)
        const matchDoctor = a.doctor_name?.toLowerCase().includes(q)
        const matchDept = doc?.department_name?.toLowerCase().includes(q)
        const matchPhone = pat?.mobile?.toLowerCase().includes(q)
        const matchReason = a.reason?.toLowerCase().includes(q)

        if (!matchPatient && !matchUHID && !matchDoctor && !matchDept && !matchPhone && !matchReason) {
          return false
        }
      }

      // Department Filter
      if (departmentFilter !== 'ALL') {
        const doc = doctorsMap.get(a.doctor_id)
        if (doc?.department_id !== departmentFilter && doc?.department_name !== departmentFilter) {
          return false
        }
      }

      // Status Filter
      if (statusFilter !== 'ALL' && a.status !== statusFilter) {
        return false
      }

      // Explicit Date Filter
      if (dateFilter && !a.appointment_date.startsWith(dateFilter)) {
        return false
      }

      // Quick Date Filter
      if (quickDateFilter === 'TODAY' && !a.appointment_date.startsWith(todayStr)) {
        return false
      }
      if (quickDateFilter === 'UPCOMING' && a.appointment_date < todayStr) {
        return false
      }
      if (quickDateFilter === 'PAST' && a.appointment_date >= todayStr) {
        return false
      }

      return true
    })

    // Sort
    list.sort((a, b) => {
      if (sortBy === 'token') {
        return a.token_number - b.token_number
      }
      const timeA = new Date(a.appointment_date).getTime()
      const timeB = new Date(b.appointment_date).getTime()
      if (sortBy === 'date_asc') {
        return timeA !== timeB ? timeA - timeB : a.token_number - b.token_number
      }
      if (sortBy === 'date_desc') {
        return timeB !== timeA ? timeB - timeA : a.token_number - b.token_number
      }
      // default: recent date first
      return timeB !== timeA ? timeB - timeA : a.token_number - b.token_number
    })

    return list
  }, [appointments, searchQuery, departmentFilter, statusFilter, dateFilter, quickDateFilter, sortBy, doctorsMap, patientsMap])

  // Pagination calculation
  const totalPages = Math.max(1, Math.ceil(filteredAppointments.length / pageSize))
  const paginatedAppointments = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return filteredAppointments.slice(start, start + pageSize)
  }, [filteredAppointments, currentPage, pageSize])

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, departmentFilter, statusFilter, dateFilter, quickDateFilter, sortBy])

  // KPI Metrics Calculation
  const metrics = useMemo(() => {
    if (!appointments) return { total: 0, today: 0, scheduledToday: 0, completed: 0, cancelled: 0 }
    const todayStr = new Date().toISOString().slice(0, 10)
    const todayAppts = appointments.filter((a) => a.appointment_date.startsWith(todayStr))
    return {
      total: appointments.length,
      today: todayAppts.length,
      // Only today's SCHEDULED count for the Kanban "today in queue" metric
      scheduledToday: todayAppts.filter((a) => a.status === 'SCHEDULED').length,
      // All-time completed/cancelled for historical KPIs
      completed: appointments.filter((a) => a.status === 'COMPLETED' && a.appointment_date.startsWith(todayStr)).length,
      cancelled: appointments.filter((a) => a.status === 'CANCELLED' && a.appointment_date.startsWith(todayStr)).length,
    }
  }, [appointments])

  // ── Today-only appointments for Kanban Board ─────────────────────────────
  const kanbanAppointments = useMemo(() => {
    if (!appointments) return []
    const todayStr = new Date().toISOString().slice(0, 10)
    return appointments.filter((a) => a.appointment_date.startsWith(todayStr))
  }, [appointments])

  // Switch tab helper
  const handleTabChange = (tab: string | null) => {
    if (tab && tab !== 'all') {
      searchParams.set('tab', tab)
    } else {
      searchParams.delete('tab')
    }
    setSearchParams(searchParams)
    if (tab === 'new') {
      setIsBookingModalOpen(true)
    }
  }

  // Format initials
  const getInitials = (name: string) => {
    if (!name) return 'AP'
    const parts = name.trim().split(' ')
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    return name.slice(0, 2).toUpperCase()
  }

  // Format date helper
  const formatDate = (dateStr: string) => {
    if (!dateStr) return '—'
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
  }

  return (
    <div className="space-y-6 pb-12">
      {/* ─── Breadcrumb & Title Bar (Matching Cliniva/PreClinic) ────────────────── */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-800 dark:text-slate-100 tracking-tight">
            {activeTab === 'calendar'
              ? 'Appointment Calendar'
              : activeTab === 'kanban'
                ? 'Appointments Kanban View'
                : activeTab === 'requests'
                  ? 'Appointment Requests'
                  : 'Appointments'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Maitri Ayurvedic Hospital OPD queue, doctor schedules & token management
          </p>
        </div>

        {/* Top Right Breadcrumb Pill */}
        <div className="inline-flex items-center gap-2.5 rounded-xl bg-white dark:bg-[#1E293B] px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 shadow-2xs border border-slate-200/80 dark:border-slate-800 self-start sm:self-auto">
          <Link to="/admin" className="hover:text-[#25388c] dark:hover:text-teal-400 transition-colors">
            <Home className="h-4 w-4 text-slate-500" />
          </Link>
          <span className="text-slate-400">&gt;</span>
          <button onClick={() => handleTabChange(null)} className="hover:text-[#25388c] dark:hover:text-teal-400 transition-colors">
            Appointments
          </button>
          <span className="text-slate-400">&gt;</span>
          <span className="text-[#25388c] dark:text-teal-400 font-bold capitalize">
            {activeTab === 'calendar' ? 'Calendar' : activeTab === 'kanban' ? 'Kanban View' : activeTab === 'requests' ? 'Requests' : 'All Appointments'}
          </span>
        </div>
      </div>

      {/* ─── Top KPI Cards Row (Cliniva/PreClinic Style) ────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111C44] p-3.5 sm:p-5 shadow-2xs flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <p className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Total Bookings</p>
            <h3 className="text-xl sm:text-2xl font-semibold text-slate-800 dark:text-slate-100 mt-0.5 sm:mt-1">{metrics.total}</h3>
            <span className="text-[10px] sm:text-[11px] font-medium text-teal-600 dark:text-teal-400 flex items-center gap-1 mt-0.5 truncate">
              <Sparkles className="h-3 w-3 shrink-0" /> All OPD encounters
            </span>
          </div>
          <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400">
            <CalendarIcon className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111C44] p-3.5 sm:p-5 shadow-2xs flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <p className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Scheduled Today</p>
            <h3 className="text-xl sm:text-2xl font-semibold text-blue-600 dark:text-blue-400 mt-0.5 sm:mt-1">{metrics.scheduledToday}</h3>
            <span className="text-[10px] sm:text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate block">
              In queue today
            </span>
          </div>
          <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
            <Clock className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111C44] p-3.5 sm:p-5 shadow-2xs flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <p className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Completed Visits</p>
            <h3 className="text-xl sm:text-2xl font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5 sm:mt-1">{metrics.completed}</h3>
            <span className="text-[10px] sm:text-[11px] font-medium text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-0.5 truncate">
              <CheckCircle2 className="h-3 w-3 shrink-0" /> Today checked out
            </span>
          </div>
          <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
            <UserCheck className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111C44] p-3.5 sm:p-5 shadow-2xs flex items-center justify-between">
          <div className="min-w-0 pr-2">
            <p className="text-[10px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">Cancelled / No-Show</p>
            <h3 className="text-xl sm:text-2xl font-semibold text-rose-600 dark:text-rose-400 mt-0.5 sm:mt-1">{metrics.cancelled}</h3>
            <span className="text-[10px] sm:text-[11px] font-medium text-rose-500 dark:text-rose-400 truncate block">
              Today's slots released
            </span>
          </div>
          <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
            <XCircle className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
        </div>
      </div>

      {/* ─── TAB: CALENDAR VIEW ──────────────────────────────────────────────── */}
      {activeTab === 'calendar' && (
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xs space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1))}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                {calendarDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </h2>
              <button
                onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1))}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                onClick={() => setCalendarDate(new Date())}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
              >
                Today
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => handleTabChange('all')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ListFilter className="h-4 w-4" /> Switch to Table
              </button>
              <Can permission="appointment.create">
                <button
                  onClick={() => setIsBookingModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-[#25388c] hover:bg-[#1b2b73] text-white shadow-xs"
                >
                  <CalendarPlus className="h-4 w-4" /> Book Appointment
                </button>
              </Can>
            </div>
          </div>

          {/* Interactive Calendar Month Grid */}
          <div className="overflow-x-auto pb-2">
            <div className="grid grid-cols-7 gap-2 min-w-[640px]">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d} className="text-center font-bold text-xs uppercase text-slate-400 dark:text-slate-500 py-2">
                  {d}
                </div>
              ))}

              {(() => {
                const year = calendarDate.getFullYear()
                const month = calendarDate.getMonth()
                const firstDayIndex = new Date(year, month, 1).getDay()
                const totalDaysInMonth = new Date(year, month + 1, 0).getDate()
                const cells = []

                for (let i = 0; i < firstDayIndex; i++) {
                  cells.push(<div key={`empty-${i}`} className="min-h-[100px] rounded-xl bg-slate-50/50 dark:bg-slate-900/30 border border-transparent" />)
                }

                for (let day = 1; day <= totalDaysInMonth; day++) {
                  const dateKey = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
                  const todayKey = new Date().toISOString().slice(0, 10)
                  const isToday = todayKey === dateKey
                  const isPast = dateKey < todayKey

                  // Calendar shows ALL appointments for that date (including past ones for history)
                  const dayAppts = (appointments || []).filter((a) => a.appointment_date.startsWith(dateKey))
                  // For past days: only show if they were actually visited (not missed scheduled)
                  const scheduledAppts = dayAppts.filter((a) => a.status === 'SCHEDULED')
                  const completedAppts = dayAppts.filter((a) => a.status === 'COMPLETED')

                  // For past days, show completed + "X missed" badge instead of showing old scheduled
                  const displayAppts = isPast && !isToday
                    ? completedAppts  // past days: only show completed
                    : dayAppts        // today & future: show all

                  cells.push(
                    <div
                      key={day}
                      onClick={() => {
                        setDateFilter(dateKey)
                        handleTabChange('all')
                      }}
                      className={`min-h-[100px] rounded-xl border p-2 transition-all cursor-pointer hover:shadow-xs ${isToday
                          ? 'border-teal-500 bg-teal-50/20 dark:bg-teal-950/20'
                          : isPast
                            ? 'border-slate-200/50 dark:border-slate-800/50 bg-slate-50/40 dark:bg-slate-900/20 opacity-70'
                            : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#111C44] hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span className={`text-xs font-bold ${isToday ? 'text-teal-600 dark:text-teal-400' : isPast ? 'text-slate-400 dark:text-slate-500' : 'text-slate-700 dark:text-slate-300'}`}>
                          {day}
                        </span>
                        {dayAppts.length > 0 && (
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${isPast && !isToday
                              ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                              : 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                            }`}>
                            {dayAppts.length}
                          </span>
                        )}
                      </div>
                      <div className="space-y-1 overflow-hidden">
                        {displayAppts.slice(0, 2).map((a) => (
                          <div
                            key={a.id}
                            className={`text-[10px] truncate px-1.5 py-0.5 rounded font-medium ${a.status === 'COMPLETED'
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                                : a.status === 'CANCELLED'
                                  ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400'
                                  : 'bg-slate-100 dark:bg-slate-800/80 text-slate-800 dark:text-slate-200'
                              }`}
                          >
                            <span className="font-bold">#{a.token_number}</span> {a.patient_name}
                          </div>
                        ))}
                        {/* Past day: show how many were missed */}
                        {isPast && !isToday && scheduledAppts.length > 0 && (
                          <span className="text-[9px] text-amber-500 font-semibold pl-1">
                            {scheduledAppts.length} missed
                          </span>
                        )}
                        {displayAppts.length > 2 && (
                          <span className="text-[9px] text-slate-400 font-semibold pl-1">
                            +{displayAppts.length - 2} more
                          </span>
                        )}
                      </div>
                    </div>
                  )
                }

                return cells
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB: KANBAN VIEW ────────────────────────────────────────────────── */}
      {activeTab === 'kanban' && (
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 sm:p-6 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">OPD Appointments Board</h2>
              <p className="text-xs text-slate-500">
                Sirf aaj ke ({new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}) appointments — real-time status
              </p>
            </div>
            <button
              onClick={() => handleTabChange('all')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100"
            >
              <ListFilter className="h-4 w-4" /> View Table
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Column 1: SCHEDULED TODAY */}
            <div className="rounded-2xl bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    Scheduled / In-Queue
                  </span>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  {kanbanAppointments.filter((a) => a.status === 'SCHEDULED').length}
                </span>
              </div>

              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                {kanbanAppointments.filter((a) => a.status === 'SCHEDULED').length === 0 ? (
                  <div className="py-10 text-center">
                    <Clock className="h-8 w-8 text-slate-200 dark:text-slate-700 mx-auto mb-2" />
                    <p className="text-xs text-slate-400">Aaj koi appointment scheduled nahi hai</p>
                  </div>
                ) : (
                  kanbanAppointments
                    .filter((a) => a.status === 'SCHEDULED')
                    .sort((a, b) => a.token_number - b.token_number)
                    .map((a) => {
                      const doc = doctorsMap.get(a.doctor_id)
                      return (
                        <div
                          key={a.id}
                          className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111C44] p-3.5 shadow-2xs space-y-2.5 hover:shadow-sm transition-shadow"
                        >
                          <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-mono text-xs font-bold">
                              Token #{a.token_number}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500">{a.time_slot || '09:00 AM'}</span>
                          </div>
                          <div>
                            <Link to={`/admin/patients/${a.patient_id}`} className="text-sm font-bold text-slate-900 dark:text-white hover:text-teal-600 block">
                              {a.patient_name}
                            </Link>
                            <span className="text-[11px] font-mono text-slate-400">{a.patient_uhid}</span>
                          </div>
                          <div className="border-t border-slate-100 dark:border-slate-800 pt-2 text-[11px]">
                            <p className="font-semibold text-slate-800 dark:text-slate-200">{a.doctor_name}</p>
                            <p className="text-teal-600 dark:text-teal-400 font-medium">{doc?.department_name || 'Ayurveda'}</p>
                          </div>
                          <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                            <button
                              onClick={() => handlePrint(a)}
                              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Print Token Slip"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={() => handleUpdateStatus(a, 'COMPLETED')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                            >
                              <Check className="h-3 w-3" /> Attend
                            </button>
                          </div>
                        </div>
                      )
                    })
                )}
              </div>
            </div>

            {/* Column 2: COMPLETED TODAY */}
            <div className="rounded-2xl bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    Completed
                  </span>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  {kanbanAppointments.filter((a) => a.status === 'COMPLETED').length}
                </span>
              </div>

              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                {kanbanAppointments.filter((a) => a.status === 'COMPLETED').length === 0 ? (
                  <div className="py-10 text-center">
                    <CheckCircle2 className="h-8 w-8 text-slate-200 dark:text-slate-700 mx-auto mb-2" />
                    <p className="text-xs text-slate-400">Aaj koi visit complete nahi hua abhi</p>
                  </div>
                ) : (
                  kanbanAppointments
                    .filter((a) => a.status === 'COMPLETED')
                    .map((a) => (
                      <div
                        key={a.id}
                        className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111C44] p-3.5 shadow-2xs space-y-2 opacity-90"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-mono text-emerald-600 font-bold">Token #{a.token_number}</span>
                          <span className="text-[10px] text-slate-400">{a.time_slot || '—'}</span>
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{a.patient_name}</h4>
                        <p className="text-[11px] text-slate-500">{a.doctor_name}</p>
                      </div>
                    ))
                )}
              </div>
            </div>

            {/* Column 3: CANCELLED TODAY */}
            <div className="rounded-2xl bg-slate-50/70 dark:bg-slate-900/50 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2.5">
                <div className="flex items-center gap-2">
                  <div className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-800 dark:text-slate-200">
                    Cancelled
                  </span>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                  {kanbanAppointments.filter((a) => a.status === 'CANCELLED').length}
                </span>
              </div>

              <div className="space-y-3 max-h-[600px] overflow-y-auto pr-1">
                {kanbanAppointments.filter((a) => a.status === 'CANCELLED').length === 0 ? (
                  <div className="py-10 text-center">
                    <XCircle className="h-8 w-8 text-slate-200 dark:text-slate-700 mx-auto mb-2" />
                    <p className="text-xs text-slate-400">Aaj koi appointment cancel nahi hua</p>
                  </div>
                ) : (
                  kanbanAppointments
                    .filter((a) => a.status === 'CANCELLED')
                    .map((a) => (
                      <div
                        key={a.id}
                        className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#111C44] p-3.5 shadow-2xs space-y-2 opacity-75"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-mono text-rose-500 font-bold">Token #{a.token_number}</span>
                          <span className="text-[10px] text-slate-400">{a.time_slot || '—'}</span>
                        </div>
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white">{a.patient_name}</h4>
                        <p className="text-[11px] text-slate-500">{a.doctor_name}</p>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB: APPOINTMENT REQUESTS (UPCOMING & PORTAL) ─────────────────── */}
      {activeTab === 'requests' && (() => {
        const now = new Date()
        const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
        const upcomingRequests = (appointments || [])
          .filter((a) => a.status === 'SCHEDULED' && (a.appointment_date || '').slice(0, 10) >= localToday)
          .sort((a, b) => (a.appointment_date || '').localeCompare(b.appointment_date || '') || a.token_number - b.token_number)

        return (
          <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Upcoming &amp; Portal Appointments ({upcomingRequests.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Today &amp; upcoming scheduled OPD bookings (including online / portal bookings)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => handleTabChange('all')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <ListFilter className="h-4 w-4" /> All Appointments Table
                </button>
                <Can permission="appointment.create">
                  <button
                    onClick={() => setIsBookingModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-[#25388c] hover:bg-[#1b2b73] text-white cursor-pointer"
                  >
                    <CalendarPlus className="h-4 w-4" /> New Booking
                  </button>
                </Can>
              </div>
            </div>

            {upcomingRequests.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                <CheckCircle2 className="h-10 w-10 text-teal-600 mx-auto mb-2 opacity-80" />
                <h3 className="text-sm font-semibold text-slate-800 dark:text-white">No Upcoming Requests</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto mt-1">
                  There are no upcoming scheduled or portal appointments right now.
                </p>
                <button
                  onClick={() => setIsBookingModalOpen(true)}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#25388c] hover:bg-[#1b2b73] text-white text-xs font-semibold cursor-pointer"
                >
                  <CalendarPlus className="h-4 w-4" /> Schedule New OPD Patient
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm whitespace-nowrap">
                  <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-400 text-xs font-semibold">
                    <tr>
                      <th className="py-3 pl-4 pr-2.5">Patient</th>
                      <th className="py-3 px-2.5">Doctor</th>
                      <th className="py-3 px-2.5">Date</th>
                      <th className="py-3 px-2.5">Time &amp; Token</th>
                      <th className="py-3 px-2.5">Mobile</th>
                      <th className="py-3 px-2.5">Channel</th>
                      <th className="py-3 pl-2.5 pr-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {upcomingRequests.map((a) => {
                      const doc = doctorsMap.get(a.doctor_id)
                      const pat = patientsMap.get(a.patient_id)
                      const isOnline =
                        a.reason?.toLowerCase().includes('online') ||
                        a.reason?.toLowerCase().includes('tele') ||
                        a.reason?.toLowerCase().includes('portal')
                      const isToday = (a.appointment_date || '').slice(0, 10) === localToday

                      return (
                        <tr key={a.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 pl-4 pr-2.5">
                            <Link
                              to={`/admin/patients/${a.patient_id}`}
                              className="font-semibold text-slate-900 dark:text-white hover:text-[#25388c] hover:underline"
                            >
                              {a.patient_name || pat?.full_name}
                            </Link>
                            <span className="ml-2 font-mono text-[11px] text-slate-400">
                              {a.patient_uhid || pat?.uhid}
                            </span>
                          </td>
                          <td className="py-3 px-2.5 text-slate-700 dark:text-slate-200">
                            {a.doctor_name.startsWith('Dr.') ? a.doctor_name : `Dr. ${a.doctor_name}`}
                            {doc?.department_name && (
                              <span className="ml-1.5 text-[11px] text-teal-700 dark:text-teal-300 font-medium">
                                ({doc.department_name})
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-2.5 text-slate-700 dark:text-slate-300">
                            {formatDate(a.appointment_date)}
                            {isToday && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 text-[10px] font-bold">
                                Today
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-2.5">
                            <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300">
                              <Clock className="h-3.5 w-3.5 text-indigo-600" />
                              {a.time_slot || '09:00 AM'}
                            </span>
                            <span className="ml-1.5 px-1.5 py-0.5 rounded font-mono text-[10px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300">
                              #{a.token_number}
                            </span>
                          </td>
                          <td className="py-3 px-2.5 text-slate-700 dark:text-slate-300">
                            {pat?.mobile || '—'}
                          </td>
                          <td className="py-3 px-2.5">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${isOnline
                                  ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300'
                                  : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                            >
                              {isOnline ? 'Online / Portal' : 'OPD Walk-in'}
                            </span>
                          </td>
                          <td className="py-3 pl-2.5 pr-4 text-right">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                onClick={() => handlePrint(a)}
                                className="p-1.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                title="Print OPD Token Slip"
                              >
                                <Printer className="h-4 w-4" />
                              </button>
                              <Link
                                to={`/admin/patients/${a.patient_id}`}
                                className="p-1.5 text-slate-500 hover:text-[#25388c] dark:text-slate-400 dark:hover:text-teal-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                                title="View Patient Record"
                              >
                                <Eye className="h-4 w-4" />
                              </Link>
                              <Can permission="appointment.update">
                                <button
                                  onClick={() => handleUpdateStatus(a, 'CANCELLED')}
                                  disabled={updatingId === a.id}
                                  className="p-1.5 rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-700 transition-colors cursor-pointer"
                                  title="Cancel Appointment"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </Can>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )
      })()}

      {/* ─── MAIN PRECLINIC APPOINTMENTS TABLE VIEW ─────────────────────────── */}
      {activeTab === 'all' && (
        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0F172A] shadow-xs overflow-hidden">
          {/* Top Filter Bar */}
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col gap-3 bg-slate-50/50 dark:bg-slate-900/40">
            {/* Row 1: Search + Date + Primary Actions */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-1 flex-wrap lg:flex-nowrap items-center gap-2.5 min-w-0">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search patient, UHID, doctor, department, mobile..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] pl-9 pr-8 py-2 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c] transition-all"
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Clear search"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Date Filter Input */}
                <div className="inline-flex items-center gap-1.5 shrink-0">
                  <input
                    type="date"
                    value={dateFilter}
                    onChange={(e) => {
                      setDateFilter(e.target.value)
                      setQuickDateFilter('ALL')
                    }}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 outline-none focus:ring-2 focus:ring-[#25388c] transition-all cursor-pointer"
                  />
                  {dateFilter && (
                    <button
                      onClick={() => setDateFilter('')}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      title="Clear date"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                {/* Reload Button */}
                <button
                  onClick={loadData}
                  disabled={loading}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                  title="Refresh Table"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </button>

                {/* New Appointment CTA Button */}
                <Can permission="appointment.create">
                  <Link
                    to={searchParams.get('patient_id') ? `/admin/appointments/new?patient_id=${searchParams.get('patient_id')}` : '/admin/appointments/new'}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#25388c] hover:bg-[#1c2c72] text-white text-xs font-bold shadow-xs cursor-pointer whitespace-nowrap"
                  >
                    <CalendarPlus className="h-4 w-4" />
                    <span>New Appointment</span>
                  </Link>
                </Can>
              </div>
            </div>

            {/* Row 2: Filter Dropdowns */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Department Filter */}
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-[#25388c]"
              >
                <option value="ALL">ALL HOSPITAL DEPARTMENTS</option>
                {departments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name.toUpperCase()}
                  </option>
                ))}
              </select>

              {/* Status Filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-[#25388c]"
              >
                <option value="ALL">All Status</option>
                <option value="SCHEDULED">Scheduled</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>

              {/* Quick Date Range Pill */}
              <select
                value={quickDateFilter}
                onChange={(e) => {
                  setQuickDateFilter(e.target.value as any)
                  setDateFilter('')
                }}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-[#25388c]"
              >
                <option value="ALL">All Dates</option>
                <option value="TODAY">Today Only</option>
                <option value="UPCOMING">Upcoming</option>
                <option value="PAST">Past</option>
              </select>

              {/* Sort By */}
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-[#25388c]"
              >
                <option value="recent">Sort: Recent</option>
                <option value="date_asc">Date (Oldest)</option>
                <option value="date_desc">Date (Newest)</option>
                <option value="token">Token Number</option>
              </select>

              {/* Clear Filters */}
              {(searchQuery || departmentFilter !== 'ALL' || statusFilter !== 'ALL' || dateFilter || quickDateFilter !== 'ALL') && (
                <button
                  onClick={() => {
                    setSearchQuery('')
                    setDepartmentFilter('ALL')
                    setStatusFilter('ALL')
                    setDateFilter('')
                    setQuickDateFilter('ALL')
                  }}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Clear
                </button>
              )}
            </div>
          </div>

          {/* Mobile Swipe Hint */}
          <div className="flex items-center justify-between px-4 py-2 bg-slate-50/90 dark:bg-slate-900/80 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-medium text-slate-500 sm:hidden">
            <span>← स्वाइप करके पूरा टेबल देखें (Swipe) →</span>
            <span className="font-semibold text-slate-700 dark:text-slate-300">{filteredAppointments.length} Appointments</span>
          </div>

          {/* Table Container */}
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-400 text-xs font-semibold tracking-wide">
                <tr>
                  <th className="py-3 pl-3.5 pr-2 whitespace-nowrap">Name</th>
                  <th className="py-3 px-2 whitespace-nowrap">Doctor</th>
                  <th className="py-3 px-2 whitespace-nowrap">Gender</th>
                  <th className="py-3 px-2 whitespace-nowrap">Date</th>
                  <th className="py-3 px-2 whitespace-nowrap">Time</th>
                  <th className="py-3 px-2 whitespace-nowrap">Mobile</th>
                  <th className="py-3 px-2 whitespace-nowrap">Email</th>
                  <th className="py-3 px-2 whitespace-nowrap">Status</th>
                  <th className="py-3 px-2 whitespace-nowrap">Visit Type</th>
                  <th className="py-3 pl-2 pr-3.5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {loading && !appointments ? (
                  <tr>
                    <td colSpan={10} className="py-12 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <RefreshCw className="h-6 w-6 animate-spin text-[#25388c]" />
                        <span className="text-xs font-semibold">Loading appointments schedule...</span>
                      </div>
                    </td>
                  </tr>
                ) : paginatedAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-16 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <AlertCircle className="h-8 w-8 text-slate-400" />
                        <p className="text-sm font-semibold text-slate-800 dark:text-white">No Appointments Found</p>
                        <p className="text-xs text-slate-400">
                          No scheduled appointments match the search or filter criteria.
                        </p>
                        <button
                          onClick={() => {
                            setSearchQuery('')
                            setDepartmentFilter('ALL')
                            setStatusFilter('ALL')
                            setDateFilter('')
                            setQuickDateFilter('ALL')
                          }}
                          className="mt-2 text-xs font-bold text-[#25388c] hover:underline"
                        >
                          Clear all filters
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedAppointments.map((a) => {
                    const doc = doctorsMap.get(a.doctor_id)
                    const pat = patientsMap.get(a.patient_id)
                    const isFemale = pat?.gender?.toUpperCase() === 'FEMALE'
                    const hasEarlierAppt = (appointments || []).some(
                      (other) =>
                        other.id !== a.id &&
                        other.patient_id === a.patient_id &&
                        other.status !== 'CANCELLED' &&
                        ((other.appointment_date || '').slice(0, 10) < (a.appointment_date || '').slice(0, 10) ||
                          ((other.appointment_date || '').slice(0, 10) === (a.appointment_date || '').slice(0, 10) &&
                            (other.created_at || '') < (a.created_at || '')))
                    )
                    const isFollowUp =
                      hasEarlierAppt || /follow[\s-]?up/i.test(a.reason || '')

                    return (
                      <tr
                        key={a.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        {/* Name Column (Avatar/Photo + Full Name) */}
                        <td className="py-3 pl-3.5 pr-2 whitespace-nowrap">
                          <div className="flex items-center gap-2 max-w-[155px]">
                            {pat?.photo_url ? (
                              <img
                                src={
                                  pat.photo_url.startsWith('/uploads/patients/')
                                    ? `/api/v1/patients/${a.patient_id}/photo`
                                    : pat.photo_url
                                }
                                alt={a.patient_name || pat?.full_name}
                                onError={(e) => {
                                  const img = e.currentTarget
                                  img.style.display = 'none'
                                  const fallback = img.nextElementSibling as HTMLElement | null
                                  if (fallback) fallback.style.display = 'flex'
                                }}
                                className="h-7 w-7 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            ) : null}
                            <div
                              style={{ display: pat?.photo_url ? 'none' : 'flex' }}
                              className="h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-100 to-indigo-200 dark:from-indigo-900 dark:to-indigo-800 text-indigo-700 dark:text-indigo-200 font-bold text-[11px] uppercase"
                            >
                              {getInitials(a.patient_name || pat?.full_name || 'PT')}
                            </div>
                            <Link
                              to={`/admin/patients/${a.patient_id}`}
                              className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white hover:text-[#25388c] dark:hover:text-teal-400 hover:underline truncate"
                              title={a.patient_name || pat?.full_name}
                            >
                              {a.patient_name || pat?.full_name}
                            </Link>
                          </div>
                        </td>

                        {/* Doctor Column */}
                        <td className="py-3 px-2 whitespace-nowrap">
                          <Link
                            to={`/admin/doctors/${a.doctor_id}`}
                            className="block max-w-[155px] truncate text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 hover:text-teal-600 dark:hover:text-teal-400 hover:underline"
                            title={`${a.doctor_name}${doc?.department_name ? ` (${doc.department_name})` : ''}`}
                          >
                            {a.doctor_name.startsWith('Dr.') ? a.doctor_name : `Dr. ${a.doctor_name}`}
                          </Link>
                        </td>

                        {/* Gender Pill */}
                        <td className="py-3 px-2 whitespace-nowrap">
                          {pat?.gender ? (
                            isFemale ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/70 dark:border-purple-800/50">
                                female
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/50">
                                male
                              </span>
                            )
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </td>

                        {/* Date Column */}
                        <td className="py-3 px-2 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {formatDate(a.appointment_date)}
                        </td>

                        {/* Time Column */}
                        <td className="py-3 px-2 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 text-xs text-slate-700 dark:text-slate-300">
                            <Clock className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span>{a.time_slot || '09:00 AM'}</span>
                            <span className="px-1.5 py-0.2 rounded font-mono text-[10px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300">
                              #{a.token_number}
                            </span>
                          </div>
                        </td>

                        {/* Mobile Column */}
                        <td className="py-3 px-2 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 text-xs text-slate-700 dark:text-slate-300">
                            <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>{pat?.mobile || '—'}</span>
                          </div>
                        </td>

                        {/* Email Column */}
                        <td className="py-3 px-2 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1 text-xs text-slate-700 dark:text-slate-300 max-w-[135px]">
                            <Mail className="h-3.5 w-3.5 text-rose-500 shrink-0" />
                            <span className="truncate" title={pat?.email || undefined}>
                              {pat?.email || '—'}
                            </span>
                          </div>
                        </td>

                        {/* Appointment Status Column */}
                        <td className="py-3 px-2 whitespace-nowrap">
                          {a.status === 'COMPLETED' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                              Completed
                            </span>
                          ) : a.status === 'CANCELLED' ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300">
                              Cancelled
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                              Scheduled
                            </span>
                          )}
                        </td>

                        {/* Visit Type Column (New Patient vs Follow-Up) */}
                        <td className="py-3 px-2 whitespace-nowrap">
                          {isFollowUp ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60">
                              Follow-Up
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
                              New Patient
                            </span>
                          )}
                        </td>

                        {/* Actions Column (View, Edit, Delete, Print) */}
                        <td className="py-3 pl-2 pr-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              onClick={() => setViewingAppt(a)}
                              className="p-1 rounded-lg text-blue-600 hover:text-blue-800 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/50 transition-colors cursor-pointer"
                              title="View Appointment Details"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>

                            <Can permission="appointment.update">
                              <button
                                type="button"
                                onClick={() => openEditModal(a)}
                                className="p-1 rounded-lg text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer"
                                title="Edit / Reschedule Appointment"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                            </Can>

                            {a.status !== 'CANCELLED' && (
                              <Can permission="appointment.update">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAppt(a)}
                                  disabled={updatingId === a.id}
                                  className="p-1 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/50 transition-colors cursor-pointer disabled:opacity-40"
                                  title="Cancel / Delete Appointment"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </Can>
                            )}

                            <button
                              type="button"
                              onClick={() => handlePrint(a)}
                              className="p-1 rounded-lg text-teal-600 hover:text-teal-800 hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950/50 transition-colors cursor-pointer"
                              title="Print OPD Token Slip"
                            >
                              <Printer className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Showing {((currentPage - 1) * pageSize) + 1} to {Math.min(currentPage * pageSize, filteredAppointments.length)} of {filteredAppointments.length} appointments
              </span>
              <div className="flex items-center gap-2">
                <button
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Previous
                </button>
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 px-2">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  disabled={currentPage === totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] text-slate-700 dark:text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── NEW APPOINTMENT MODAL (Drawer / Overlay) ─────────────────────────── */}
      {isBookingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="relative w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 overflow-hidden max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-5">
              <div>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <CalendarPlus className="h-5 w-5 text-[#25388c] dark:text-teal-400" />
                  Schedule OPD Appointment
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Assign doctor, allocate daily token number, and select clinic time slot
                </p>
              </div>
              <button
                onClick={() => {
                  setIsBookingModalOpen(false)
                  if (activeTab === 'new') {
                    searchParams.delete('tab')
                    setSearchParams(searchParams)
                  }
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleBookAppointment} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Select Patient */}
                <div className="sm:col-span-2">
                  <PatientCombobox
                    patients={patients}
                    value={form.patient_id}
                    onChange={(patientId) => setForm({ ...form, patient_id: patientId })}
                    required
                    label="Select Patient"
                    hint="Search by Name, UHID, or Mobile"
                    placeholder="Search by Patient Name, UHID, or Mobile number..."
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Patient not registered?{' '}
                    <Link to="/admin/patients/new" className="text-[#25388c] dark:text-teal-400 font-bold hover:underline">
                      Register new patient here
                    </Link>
                  </p>
                </div>

                {/* Filter by Department (Optional Helper) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Filter by Department
                  </label>
                  <select
                    value={form.department_id}
                    onChange={(e) => setForm({ ...form, department_id: e.target.value, doctor_id: '' })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                  >
                    <option value="">ALL HOSPITAL DEPARTMENTS</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Doctor Selection (Shows Department + Specialization) */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Assign Doctor <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={form.doctor_id}
                    onChange={(e) => setForm({ ...form, doctor_id: e.target.value })}
                    required
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                  >
                    <option value="">— Select Doctor —</option>
                    {filteredDoctorsForBooking.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name.startsWith('Dr.') ? d.full_name : `Dr. ${d.full_name}`} ({d.department_name} · {d.specialization})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Appointment Date */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Appointment Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={form.appointment_date}
                    onChange={(e) => setForm({ ...form, appointment_date: e.target.value })}
                    required
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                  />
                </div>

                {/* Consultation Mode */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Consultation Mode
                  </label>
                  <select
                    value={form.mode}
                    onChange={(e) => setForm({ ...form, mode: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                  >
                    <option value="In-person (OPD)">In-person (OPD Hospital Visit)</option>
                    <option value="Online (Teleconsultation)">Online (Teleconsultation)</option>
                  </select>
                </div>

                {/* Time Slot Grid */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Select Time Slot
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {TIME_SLOTS.map((slot) => (
                      <button
                        type="button"
                        key={slot}
                        onClick={() => setForm({ ...form, time_slot: slot })}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-all text-center cursor-pointer ${form.time_slot === slot
                            ? 'bg-[#25388c] text-white border-[#25388c] shadow-xs'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] text-slate-700 dark:text-slate-300 hover:border-slate-300'
                          }`}
                      >
                        {slot}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Reason / Chief Complaints */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                    Reason / Chief Complaints
                  </label>
                  <input
                    type="text"
                    value={form.reason}
                    onChange={(e) => setForm({ ...form, reason: e.target.value })}
                    placeholder="e.g. Chronic joint stiffness, Nadi Pariksha, Panchakarma consultation"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                  />
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsBookingModalOpen(false)
                    if (activeTab === 'new') {
                      searchParams.delete('tab')
                      setSearchParams(searchParams)
                    }
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 text-xs font-bold rounded-xl bg-[#25388c] hover:bg-[#1b2b73] text-white shadow-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      <span>Generating Token...</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4" />
                      <span>Confirm & Generate Token</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ─── VIEW APPOINTMENT MODAL ───────────────────────────────────────── */}
      {viewingAppt && (() => {
        const doc = doctorsMap.get(viewingAppt.doctor_id)
        const pat = patientsMap.get(viewingAppt.patient_id)
        return (
          <div role="dialog" aria-modal="true" aria-label="Appointment Details" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
            <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 sm:p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">Appointment Details</h3>
                  <p className="text-xs text-slate-500">Token #{viewingAppt.token_number} • {formatDate(viewingAppt.appointment_date)}</p>
                </div>
                <button onClick={() => setViewingAppt(null)} aria-label="Close modal" className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <span className="text-[11px] text-slate-400 uppercase font-semibold block">Patient</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{viewingAppt.patient_name || pat?.full_name}</span>
                  <span className="block text-xs font-mono text-slate-500">{viewingAppt.patient_uhid || pat?.uhid}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 uppercase font-semibold block">Contact</span>
                  <span className="text-slate-800 dark:text-slate-200 block">{pat?.mobile || '—'}</span>
                  <span className="text-xs text-slate-500 truncate block">{pat?.email || '—'}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 uppercase font-semibold block">Doctor</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {viewingAppt.doctor_name.startsWith('Dr.') ? viewingAppt.doctor_name : `Dr. ${viewingAppt.doctor_name}`}
                  </span>
                  <span className="block text-xs text-teal-600">{doc?.department_name || 'Ayurveda OPD'}</span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400 uppercase font-semibold block">Schedule &amp; Status</span>
                  <span className="text-slate-800 dark:text-slate-200 block">{viewingAppt.time_slot || '09:00 AM'}</span>
                  <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">{viewingAppt.status}</span>
                </div>
                {viewingAppt.reason && (
                  <div className="col-span-2">
                    <span className="text-[11px] text-slate-400 uppercase font-semibold block">Reason / Notes</span>
                    <span className="text-xs text-slate-700 dark:text-slate-300">{viewingAppt.reason}</span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <Link
                  to={`/admin/patients/${viewingAppt.patient_id}`}
                  className="text-xs font-semibold text-[#25388c] dark:text-teal-400 hover:underline"
                >
                  Open Patient Chart →
                </Link>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handlePrint(viewingAppt)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-100 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" /> Print Slip
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewingAppt(null)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#25388c] text-white text-xs font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )
      })()}

      {/* ─── EDIT APPOINTMENT MODAL ───────────────────────────────────────── */}
      {editingAppt && (
        <div role="dialog" aria-modal="true" aria-label="Edit / Reschedule Appointment" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 sm:p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">Edit / Reschedule Appointment</h3>
                <p className="text-xs text-slate-500">{editingAppt.patient_name} • Token #{editingAppt.token_number}</p>
              </div>
              <button onClick={() => setEditingAppt(null)} aria-label="Close modal" className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Doctor</label>
                <select
                  value={editForm.doctor_id}
                  onChange={(e) => setEditForm({ ...editForm, doctor_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3 py-2 text-sm"
                  required
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} {d.department_name ? `(${d.department_name})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Date</label>
                  <input
                    type="date"
                    value={editForm.appointment_date}
                    onChange={(e) => setEditForm({ ...editForm, appointment_date: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3 py-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Time Slot</label>
                  <select
                    value={editForm.time_slot}
                    onChange={(e) => setEditForm({ ...editForm, time_slot: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3 py-2 text-sm"
                  >
                    {['09:00 AM', '10:00 AM', '11:30 AM', '12:30 PM', '02:00 PM', '03:30 PM', '04:30 PM', '05:30 PM'].map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Status</label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3 py-2 text-sm"
                >
                  <option value="SCHEDULED">Scheduled</option>
                  <option
                    value="COMPLETED"
                    disabled={(() => {
                      const now = new Date()
                      const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
                      return editForm.appointment_date > localToday
                    })()}
                  >
                    Completed
                  </option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Reason / Notes</label>
                <input
                  type="text"
                  value={editForm.reason}
                  onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3 py-2 text-sm"
                  placeholder="Reason or follow-up notes"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button type="button" onClick={() => setEditingAppt(null)} className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                  Cancel
                </button>
                <button type="submit" disabled={savingEdit} className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#25388c] hover:bg-[#1b2b73] text-white cursor-pointer disabled:opacity-50">
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
