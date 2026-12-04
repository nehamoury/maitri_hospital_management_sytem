import { useEffect, useState, useMemo } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { PatientProfileOverview } from '../../components/PatientProfileOverview'
import { printPatientSlip, printPatientsList } from '../../lib/patientPrint'
import {
  Search, X, User, Printer, Edit2, Eye, Trash2, Plus, RotateCw,
  Download, Filter, Phone, MapPin, ChevronLeft, ChevronRight,
  Home, Check, Sparkles, Activity, FileText, HeartPulse,
  Clock, CheckCircle2, AlertTriangle
} from 'lucide-react'
import { toast } from 'sonner'
import { motion, AnimatePresence } from 'framer-motion'

export interface Patient {
  id: string
  uhid: string
  full_name: string
  gender: string
  dob?: string
  age: number
  mobile: string
  alternate_mobile?: string
  email?: string
  blood_group?: string
  marital_status?: string
  occupation?: string
  photo_url?: string
  address?: string
  city?: string
  state?: string
  district?: string
  pincode?: string
  country?: string
  emergency_contact_name?: string
  emergency_contact_relation?: string
  emergency_contact?: string
  emergency_contact_address?: string
  height_cm?: number
  weight_kg?: number
  bmi?: number
  blood_pressure?: string
  pulse?: string
  sugar?: string
  allergies?: string
  chronic_diseases?: string
  current_medication?: string
  registration_type?: string
  referred_by?: string
  branch?: string
  remarks?: string
  is_active: boolean
  created_at: string
}

interface Doctor {
  id: string
  full_name: string
  department_name?: string
}

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

const normalizeId = (val: unknown) => String(val || '').toLowerCase().trim()

const encounterCreatedTs = (enc: any) => {
  const ts = enc?.created_at ? new Date(enc.created_at).getTime() : 0
  return Number.isNaN(ts) ? 0 : ts
}

/**
 * Resolves a patient's display status by separating confirmed active IPD
 * admissions from OPD queue/consultation encounters.
 */
export function resolvePatientStatus(
  p: Pick<Patient, 'id' | 'is_active'>,
  encounters: any[],
  appointments: any[],
  admissions: any[],
) {
  if (!p.is_active) {
    return {
      label: 'Inactive',
      className: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400 border-rose-200/60',
    }
  }

  const patId = normalizeId(p.id)

  const activeAdmission = admissions.find(
    (a) => normalizeId(a.patient_id) === patId && String(a.status || '').toUpperCase() === 'ADMITTED',
  )
  if (activeAdmission) {
    return {
      label: 'Admitted',
      className: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-400 border-purple-200/60',
    }
  }

  // Evaluate only non-cancelled OPD encounters; IPD encounters must not drive OPD queue status.
  const opdEncounters = encounters
    .filter((e) => {
      if (normalizeId(e.patient_id) !== patId) return false
      const status = String(e.status || '').toUpperCase()
      const encType = String(e.encounter_type || 'OPD').toUpperCase()
      return status !== 'CANCELLED' && encType !== 'IPD'
    })
    .sort((a, b) => {
      const dateA = String(a?.visit_date || '').slice(0, 10)
      const dateB = String(b?.visit_date || '').slice(0, 10)
      if (dateB !== dateA) return dateB.localeCompare(dateA)
      return encounterCreatedTs(b) - encounterCreatedTs(a)
    })

  if (opdEncounters.some((e) => String(e.status || '').toUpperCase() === 'IN_CONSULTATION')) {
    return {
      label: 'In Consultation',
      className: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400 border-blue-200/60',
    }
  }

  const latestOpdEnc = opdEncounters[0]
  if (latestOpdEnc) {
    const status = String(latestOpdEnc.status || '').toUpperCase()
    if (status === 'WAITING' || status === 'REGISTERED') {
      return {
        label: 'In Queue',
        className: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400 border-amber-200/60',
      }
    }
    if (status === 'COMPLETED') {
      return {
        label: 'Consulted',
        className: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400 border-teal-200/60',
      }
    }
  }

  const appt = appointments.find(
    (a) => normalizeId(a.patient_id) === patId && String(a.status || '').toUpperCase() === 'SCHEDULED',
  )
  if (appt) {
    return {
      label: 'Appointment Scheduled',
      className: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-400 border-indigo-200/60',
    }
  }

  return {
    label: 'Registered',
    className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border-emerald-200/60',
  }
}

export default function Patients() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const currentTab = searchParams.get('tab') // 'records' | 'journey' | 'profile' | null
  const isEditModeParam = searchParams.get('mode') === 'edit'

  const [patients, setPatients] = useState<Patient[] | null>(null)
  const [doctors, setDoctors] = useState<Doctor[]>([])
  const [encounters, setEncounters] = useState<any[]>([])
  const [appointments, setAppointments] = useState<any[]>([])
  const [admissions, setAdmissions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // Filters state
  const [showFilter, setShowFilter] = useState(false)
  const [genderFilter, setGenderFilter] = useState('ALL')
  const [bloodFilter, setBloodFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')

  // In-place Edit Modal State ("bas edit ka usi page me jis patient ka page edit karna")
  const [editingPatient, setEditingPatient] = useState<Patient | null>(null)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [isSavingEdit, setIsSavingEdit] = useState(false)
  const [editForm, setEditForm] = useState({
    full_name: '',
    gender: 'MALE',
    age: 0,
    dob: '',
    mobile: '',
    alternate_mobile: '',
    email: '',
    blood_group: 'B+',
    address: '',
    city: '',
    state: '',
    emergency_contact_name: '',
    emergency_contact: '',
    allergies: '',
    chronic_diseases: '',
    remarks: '',
    is_active: true,
  })

  // Quick In-Place Delete Confirm State
  const [deletingPatient, setDeletingPatient] = useState<Patient | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  // Selected patient for Journey / Profile tabs
  const [selectedPatientForView, setSelectedPatientForView] = useState<Patient | null>(null)

  // Fetch real patients and doctors
  const fetchPatients = async () => {
    setLoading(true)
    setError('')
    try {
      const [pRes, dRes, eRes, aRes, admRes] = await Promise.allSettled([
        api.get<{ data: Patient[] }>('/patients', { params: { search: query || undefined } }),
        api.get<{ data: Doctor[] }>('/doctors'),
        api.get<{ data: any[] }>('/encounters'),
        api.get<{ data: any[] }>('/appointments'),
        api.get<{ data: any[] }>('/admissions'),
      ])

      if (pRes.status === 'fulfilled') {
        const list = pRes.value.data.data || []
        setPatients(list)
      } else {
        setError(errorMessage(pRes.reason, 'Failed to load patient directory'))
      }

      if (dRes.status === 'fulfilled') {
        setDoctors(dRes.value.data.data || [])
      }

      if (eRes.status === 'fulfilled') {
        setEncounters(eRes.value.data.data || [])
      }

      if (aRes.status === 'fulfilled') {
        setAppointments(aRes.value.data.data || [])
      }

      if (admRes.status === 'fulfilled') {
        setAdmissions(admRes.value.data.data || [])
      }
    } catch (err) {
      setError(errorMessage(err, 'Failed to fetch patients'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setPage(1)
    fetchPatients()

    // Auto-refresh when tab is focused
    const handleFocus = () => {
      fetchPatients()
    }
    // Registration/booking screens dispatch this after a successful write;
    // refetch so a newly registered+appointed patient shows up immediately.
    const handleDataChanged = () => { fetchPatients() }
    window.addEventListener('focus', handleFocus)
    window.addEventListener('ahms:data-changed', handleDataChanged)
    return () => {
      window.removeEventListener('focus', handleFocus)
      window.removeEventListener('ahms:data-changed', handleDataChanged)
    }
  }, [query])

  // Open Edit Modal for a specific patient in-place
  const handleOpenEdit = (patient: Patient) => {
    setEditingPatient(patient)
    setEditForm({
      full_name: patient.full_name || '',
      gender: patient.gender || 'MALE',
      age: patient.age || 0,
      dob: patient.dob ? patient.dob.substring(0, 10) : '',
      mobile: patient.mobile || '',
      alternate_mobile: patient.alternate_mobile || '',
      email: patient.email || '',
      blood_group: patient.blood_group || 'B+',
      address: patient.address || '',
      city: patient.city || '',
      state: patient.state || '',
      emergency_contact_name: patient.emergency_contact_name || '',
      emergency_contact: patient.emergency_contact || '',
      allergies: patient.allergies || '',
      chronic_diseases: patient.chronic_diseases || '',
      remarks: patient.remarks || '',
      is_active: patient.is_active ?? true,
    })
    setIsEditModalOpen(true)
  }

  // If opened with ?mode=edit, automatically prepare edit on top patient if none selected
  useEffect(() => {
    if (isEditModeParam && patients && patients.length > 0 && !editingPatient && !isEditModalOpen) {
      handleOpenEdit(patients[0])
    }
  }, [isEditModeParam, patients])

  // Save Edit in-place via PUT /patients/:id
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingPatient) return

    if (!editForm.full_name.trim()) {
      toast.error('Patient full name is required')
      return
    }
    if (!editForm.mobile.trim() || editForm.mobile.length < 10) {
      toast.error('A valid mobile number is required')
      return
    }

    setIsSavingEdit(true)
    try {
      const payload: Record<string, any> = {
        full_name: editForm.full_name.trim(),
        gender: editForm.gender,
        age: Number(editForm.age) || 0,
        mobile: editForm.mobile.trim(),
        is_active: editForm.is_active ?? editingPatient.is_active ?? true,
      }

      if (editForm.dob && /^\d{4}-\d{2}-\d{2}$/.test(editForm.dob)) {
        payload.dob = editForm.dob
      }
      if (editForm.alternate_mobile?.trim() && editForm.alternate_mobile.trim().length >= 10) {
        payload.alternate_mobile = editForm.alternate_mobile.trim()
      }
      if (editForm.email?.trim() && editForm.email.includes('@')) {
        payload.email = editForm.email.trim()
      }
      if (editForm.blood_group?.trim()) {
        payload.blood_group = editForm.blood_group.trim()
      }
      if (editForm.address?.trim()) {
        payload.address = editForm.address.trim()
      }
      if (editForm.city?.trim()) {
        payload.city = editForm.city.trim()
      }
      if (editForm.state?.trim()) {
        payload.state = editForm.state.trim()
      }
      if (editForm.emergency_contact_name?.trim()) {
        payload.emergency_contact_name = editForm.emergency_contact_name.trim()
      }
      if (editForm.emergency_contact?.trim() && editForm.emergency_contact.trim().length >= 10) {
        payload.emergency_contact = editForm.emergency_contact.trim()
      }
      if (editForm.allergies?.trim()) {
        payload.allergies = editForm.allergies.trim()
      }
      if (editForm.chronic_diseases?.trim()) {
        payload.chronic_diseases = editForm.chronic_diseases.trim()
      }
      if (editForm.remarks?.trim()) {
        payload.remarks = editForm.remarks.trim()
      }

      const res = await api.put<{ data: Patient }>(`/patients/${editingPatient.id}`, payload)
      const updated = res.data.data

      // Update in-place in state
      setPatients(prev => (prev ? prev.map(p => (p.id === updated.id ? updated : p)) : prev))
      if (selectedPatientForView?.id === updated.id) {
        setSelectedPatientForView(updated)
      }

      toast.success(`Patient ${updated.full_name} (${updated.uhid}) updated successfully!`)
      setIsEditModalOpen(false)
      setEditingPatient(null)

      // Clear ?mode=edit if present
      if (searchParams.get('mode')) {
        searchParams.delete('mode')
        setSearchParams(searchParams)
      }
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update patient record'))
    } finally {
      setIsSavingEdit(false)
    }
  }

  // Delete patient in-place
  const handleDeleteConfirm = async () => {
    if (!deletingPatient) return
    setIsDeleting(true)
    try {
      await api.delete(`/patients/${deletingPatient.id}`)
      setPatients(prev => (prev ? prev.filter(p => p.id !== deletingPatient.id) : prev))
      toast.success(`Patient record deactivated successfully`)
      setDeletingPatient(null)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to deactivate patient'))
    } finally {
      setIsDeleting(false)
    }
  }

  // Filtered patients
  const filteredPatients = useMemo(() => {
    if (!patients) return []
    return patients.filter((p) => {
      if (genderFilter !== 'ALL' && p.gender.toUpperCase() !== genderFilter.toUpperCase()) return false
      if (bloodFilter !== 'ALL' && p.blood_group !== bloodFilter) return false
      if (statusFilter !== 'ALL') {
        const isAct = p.is_active
        if (statusFilter === 'ACTIVE' && !isAct) return false
        if (statusFilter === 'INACTIVE' && isAct) return false
      }
      return true
    })
  }, [patients, genderFilter, bloodFilter, statusFilter])

  // Pagination calculation
  const totalCount = filteredPatients.length
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const paginatedPatients = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredPatients.slice(start, start + pageSize)
  }, [filteredPatients, page, pageSize])

  // Export CSV
  const handleExportCSV = () => {
    if (!patients || patients.length === 0) {
      toast.error('No patient data to export')
      return
    }
    const headers = ['UHID', 'Full Name', 'Gender', 'Age', 'Mobile', 'Blood Group', 'Address', 'City', 'Status', 'Registration Date']
    const rows = filteredPatients.map((p) => [
      `"${p.uhid || ''}"`,
      `"${p.full_name || ''}"`,
      `"${p.gender || ''}"`,
      p.age || 0,
      `"${p.mobile || ''}"`,
      `"${p.blood_group || ''}"`,
      `"${(p.address || '').replace(/"/g, '""')}"`,
      `"${p.city || ''}"`,
      p.is_active ? 'Active' : 'Inactive',
      `"${p.created_at ? new Date(p.created_at).toLocaleDateString() : ''}"`,
    ])

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `AHMS_Patients_Directory_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    toast.success('Patient list exported as CSV successfully')
  }

  // Helper for assigned doctor (returns actual assigned practitioner or '—')
  const getAssignedDoctor = (p: Patient) => {
    const patId = String(p.id || '').toLowerCase().trim()
    const patUhid = String((p as any).uh_id || p.uhid || '').toLowerCase().trim()

    // 1. Look for active or upcoming scheduled appointment
    const appt = appointments.find((a) => {
      const aPatId = String(a.patient_id || '').toLowerCase().trim()
      const aPatUhid = String(a.patient_uhid || '').toLowerCase().trim()
      return (aPatId === patId || (patUhid && aPatUhid === patUhid)) && a.status !== 'CANCELLED'
    })
    if (appt) {
      const docId = String(appt.doctor_id || '').toLowerCase().trim()
      const doc = doctors.find((d) => String(d.id || '').toLowerCase().trim() === docId)
      const docName = doc?.full_name || appt.doctor_name || 'Ayurvedic Doctor'
      const rawDept = doc?.department_name || appt.department_name
      const deptPart = rawDept ? ` (${rawDept.toUpperCase()})` : ''
      return `${docName}${deptPart}`
    }

    // 2. Look for active or recent encounter
    const enc = encounters.find((e) => {
      const ePatId = String(e.patient_id || '').toLowerCase().trim()
      const ePatUhid = String(e.patient_uhid || '').toLowerCase().trim()
      return (ePatId === patId || (patUhid && ePatUhid === patUhid)) && e.status !== 'CANCELLED'
    })
    if (enc) {
      const docId = String(enc.doctor_id || '').toLowerCase().trim()
      const doc = doctors.find((d) => String(d.id || '').toLowerCase().trim() === docId)
      const docName = doc?.full_name || enc.doctor_name || 'Ayurvedic Doctor'
      const rawDept = doc?.department_name || enc.department_name
      const deptPart = rawDept ? ` (${rawDept.toUpperCase()})` : ''
      return `${docName}${deptPart}`
    }

    // 3. Check referral doctor
    if (p.referred_by && p.referred_by.toLowerCase().startsWith('dr.')) {
      return p.referred_by
    }

    // 4. Otherwise unassigned
    return '—'
  }

  // Helper for treatment / primary complaint
  const getTreatment = (p: Patient) => {
    const patId = String(p.id || '').toLowerCase().trim()
    const patUhid = String((p as any).uh_id || p.uhid || '').toLowerCase().trim()

    const appt = appointments.find((a) => {
      const aPatId = String(a.patient_id || '').toLowerCase().trim()
      const aPatUhid = String(a.patient_uhid || '').toLowerCase().trim()
      return (aPatId === patId || (patUhid && aPatUhid === patUhid)) && a.status !== 'CANCELLED'
    })
    if (appt?.reason) {
      const clean = appt.reason.replace(/^\[.*?\]\s*/, '').split(',')[0].trim()
      if (clean) return clean
    }

    if (p.chronic_diseases && p.chronic_diseases.trim().length > 1) {
      return p.chronic_diseases.split(',')[0].trim()
    }
    if (p.remarks && p.remarks.trim().length > 1) {
      return p.remarks.split('.')[0].trim()
    }
    return 'General OPD'
  }

  // Helper for real patient status
  const getPatientStatus = (p: Patient) => resolvePatientStatus(p, encounters, appointments, admissions)

  // Helper for avatar initials
  const getInitials = (name: string) => {
    if (!name) return 'PT'
    const parts = name.trim().split(' ')
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    return name.slice(0, 2).toUpperCase()
  }

  // Helper for formatted date
  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '-'
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return dateStr
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    const y = d.getFullYear()
    return `${m}/${day}/${y}`
  }

  // Tab switch handler
  const setTab = (tabName: string | null) => {
    if (tabName) searchParams.set('tab', tabName)
    else searchParams.delete('tab')
    searchParams.delete('mode')
    setSearchParams(searchParams)
  }

  return (
    <div className="space-y-6">
      {/* ─── Breadcrumb & Title Bar (Matching Image 2) ────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-800 dark:text-slate-100 tracking-tight">
            {currentTab === 'records'
              ? 'Patient Clinical Records'
              : currentTab === 'journey'
                ? 'Patient Ayurvedic Journey'
                : currentTab === 'profile'
                  ? 'Patient Profile Overview'
                  : 'All Patients'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Maitri Ayurvedic Hospital Patient Management & Directory
          </p>
        </div>

        {/* Breadcrumb pill matching Image 2 top right */}
        <div className="inline-flex items-center gap-2.5 rounded-xl bg-white dark:bg-[#1E293B] px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 shadow-2xs border border-slate-200/80 dark:border-slate-800">
          <Link to="/admin" className="hover:text-[#25388c] dark:hover:text-teal-400 transition-colors">
            <Home className="h-4 w-4 text-slate-500" />
          </Link>
          <span className="text-slate-400">&gt;</span>
          <button onClick={() => setTab(null)} className="hover:text-[#25388c] dark:hover:text-teal-400 transition-colors">
            Patients
          </button>
          <span className="text-slate-400">&gt;</span>
          <span className="text-[#25388c] dark:text-teal-400 font-bold">
            {currentTab === 'records' ? 'Records' : currentTab === 'journey' ? 'Journey' : currentTab === 'profile' ? 'Profile' : 'All Patients'}
          </span>
        </div>
      </div>

      {/* Quick Edit Mode Alert Banner if ?mode=edit */}
      {isEditModeParam && (
        <div className="flex items-center justify-between rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 p-4 text-sm text-blue-900 dark:text-blue-200">
          <div className="flex items-center gap-2.5">
            <Edit2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span>
              <strong>Quick Edit Mode Active:</strong> Click the pencil icon on any patient row to update their profile in-place immediately.
            </span>
          </div>
          <button
            onClick={() => {
              searchParams.delete('mode')
              setSearchParams(searchParams)
            }}
            className="text-xs font-semibold underline hover:text-blue-700"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ─── TAB: Patient Records View (?tab=records) ────────────────────── */}
      {currentTab === 'records' && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-6 shadow-xs space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-slate-800 dark:text-slate-100">Central Medical & Clinical Records</h2>
              <p className="text-xs text-slate-500 mt-0.5">Comprehensive diagnostic history, consultations, and test investigations.</p>
            </div>
            <button
              onClick={() => setTab(null)}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
            >
              ← Back to All Patients
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                  <FileText className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-xl font-semibold text-slate-800 dark:text-slate-100">{patients?.length || 0}</div>
                  <div className="text-xs text-slate-500">Registered Patient Charts</div>
                </div>
              </div>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-400">
                  <Activity className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-xl font-semibold text-slate-800 dark:text-slate-100">
                    {patients?.filter(p => getPatientStatus(p).label === 'Consulted').length || 0}
                  </div>
                  <div className="text-xs text-slate-500">Consulted Patients</div>
                </div>
              </div>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-400">
                  <HeartPulse className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-xl font-semibold text-slate-800 dark:text-slate-100">
                    {patients?.filter(p => ['In Queue', 'In Consultation'].includes(getPatientStatus(p).label)).length || 0}
                  </div>
                  <div className="text-xs text-slate-500">Active In Queue / OPD</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── TAB: Patient Journey Timeline (?tab=journey) ────────────────── */}
      {currentTab === 'journey' && (() => {
        const journeyPatient = selectedPatientForView || patients?.[0] || null
        const patEncounters = journeyPatient
          ? encounters
              .filter((e) => normalizeId(e.patient_id) === normalizeId(journeyPatient.id) && e.status !== 'CANCELLED')
              .sort((a, b) => encounterCreatedTs(b) - encounterCreatedTs(a))
          : []
        const patAdmissions = journeyPatient
          ? admissions.filter((a) => normalizeId(a.patient_id) === normalizeId(journeyPatient.id))
          : []
        const activeAdm = patAdmissions.find((a) => String(a.status || '').toUpperCase() === 'ADMITTED')
        const patStatus = journeyPatient ? getPatientStatus(journeyPatient) : null
        const patTreatment = journeyPatient ? getTreatment(journeyPatient) : 'General OPD'
        const patDoctor = patEncounters[0]?.doctor_name || activeAdm?.doctor_name || journeyPatient?.referred_by || 'Not assigned yet'
        const isAdmitted = patStatus?.label === 'Admitted'
        const isConsulted = patStatus?.label === 'Consulted'
        const hasTreatment = patTreatment !== 'General OPD'
        const currentStage = isAdmitted ? 3 : isConsulted ? (hasTreatment ? 4 : 2) : 1

        return (
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-4 sm:p-6 shadow-xs space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-base sm:text-lg font-semibold text-slate-800 dark:text-slate-100">
                  Ayurvedic Clinical Healing Journey
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select a patient to view their care stage, clinical summary, vitals, and visit timeline.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {patients && patients.length > 0 && (
                  <select
                    value={journeyPatient?.id || ''}
                    onChange={(e) => {
                      const match = patients.find((p) => p.id === e.target.value)
                      if (match) setSelectedPatientForView(match)
                    }}
                    className="text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-800 dark:text-slate-200 max-w-full"
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} ({p.uhid})
                      </option>
                    ))}
                  </select>
                )}
                {journeyPatient && (
                  <Link
                    to={`/admin/patients/${journeyPatient.id}`}
                    className="text-xs font-semibold px-3 py-2 rounded-xl bg-[#25388c] hover:bg-[#1d2d70] text-white inline-flex items-center gap-1.5"
                  >
                    <Eye className="h-3.5 w-3.5" /> Open Full Chart
                  </Link>
                )}
                <button
                  onClick={() => setTab(null)}
                  className="text-xs font-semibold px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300"
                >
                  ← All Patients
                </button>
              </div>
            </div>

            {!journeyPatient ? (
              <div className="py-12 text-center text-sm text-slate-500">No patients found.</div>
            ) : (
              <>
                {/* Patient Clinical Snapshot */}
                <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#25388c] to-teal-500 text-white font-bold text-sm">
                        {getInitials(journeyPatient.full_name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white text-sm sm:text-base">
                            {journeyPatient.full_name}
                          </span>
                          {patStatus && (
                            <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${patStatus.className}`}>
                              {patStatus.label}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono font-medium text-slate-700 dark:text-slate-300">UHID: {journeyPatient.uhid}</span>
                          <span>•</span>
                          <span>{journeyPatient.gender || 'N/A'}, {journeyPatient.age ? `${journeyPatient.age} yrs` : 'Age N/A'}</span>
                          {journeyPatient.blood_group && (
                            <>
                              <span>•</span>
                              <span>Blood: {journeyPatient.blood_group}</span>
                            </>
                          )}
                          {journeyPatient.mobile && (
                            <>
                              <span>•</span>
                              <span>Ph: {journeyPatient.mobile}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs shrink-0">
                      <div>
                        <span className="text-slate-400">Primary Care: </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{patTreatment}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Doctor: </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{patDoctor}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Total Visits: </span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200">{patEncounters.length}</span>
                      </div>
                    </div>
                  </div>

                  {(journeyPatient.chronic_diseases || journeyPatient.allergies || journeyPatient.blood_pressure || activeAdm) && (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-[11px]">
                      {activeAdm && (
                        <Link
                          to={`/admin/admissions/${activeAdm.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-100/80 dark:bg-purple-950/40 text-purple-800 dark:text-purple-300 font-medium hover:underline"
                        >
                          IPD Admission #{activeAdm.admission_number || activeAdm.id.slice(0, 6)} {activeAdm.ward_name ? `• ${activeAdm.ward_name}` : ''} →
                        </Link>
                      )}
                      {journeyPatient.blood_pressure && (
                        <span className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                          BP: {journeyPatient.blood_pressure}
                        </span>
                      )}
                      {journeyPatient.chronic_diseases && (
                        <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/40 text-amber-800 dark:text-amber-300">
                          Condition: {journeyPatient.chronic_diseases}
                        </span>
                      )}
                      {journeyPatient.allergies && (
                        <span className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-800/40 text-rose-700 dark:text-rose-300">
                          Allergies: {journeyPatient.allergies}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {/* 5-Stage Ayurvedic Healing Progress */}
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                    Care Stage Progress (Stage {currentStage} of 5)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {[
                      { step: 1, title: 'Prakriti Assessment', desc: 'Registration, Nadi & Astavidha Pariksha, Dosha check', icon: Sparkles },
                      { step: 2, title: 'Nidan Parivarjan', desc: 'Initial consultation, diet & lifestyle guidance', icon: Clock },
                      { step: 3, title: 'Shodhana / IPD Care', desc: 'Panchakarma detox, Snehana & inpatient care', icon: HeartPulse },
                      { step: 4, title: 'Shamana Chikitsa', desc: 'Targeted Kashayam, Vati & Churna treatment', icon: Activity },
                      { step: 5, title: 'Rasayana & Discharge', desc: 'Rejuvenation, recovery & follow-up check', icon: CheckCircle2 },
                    ].map((st) => {
                      const Icon = st.icon
                      const isDone = st.step < currentStage
                      const isActive = st.step === currentStage
                      return (
                        <div
                          key={st.step}
                          className={`p-4 rounded-xl border transition-all space-y-2 ${
                            isActive
                              ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/25 ring-1 ring-teal-500/40 shadow-xs'
                              : isDone
                                ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/10'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/30 opacity-75'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                isActive
                                  ? 'bg-teal-600 text-white'
                                  : isDone
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                    : 'bg-slate-200/70 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                              }`}
                            >
                              Stage {st.step} • {isActive ? 'Current' : isDone ? 'Completed' : 'Upcoming'}
                            </span>
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                isActive ? 'text-teal-600' : isDone ? 'text-emerald-600' : 'text-slate-400'
                              }`}
                            />
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">{st.title}</h4>
                          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{st.desc}</p>
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Actual Patient Visit & Encounter Timeline */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Visit &amp; Clinical Timeline ({patEncounters.length})
                    </h3>
                    <Link
                      to={`/admin/patients/${journeyPatient.id}`}
                      className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline"
                    >
                      View Prescriptions, Bills &amp; Labs →
                    </Link>
                  </div>

                  {patEncounters.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                      No OPD visits recorded for this patient yet.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {patEncounters.slice(0, 6).map((enc) => (
                        <div
                          key={enc.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3.5 text-xs"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                {enc.token_number ? `Token #${enc.token_number}` : 'OPD Visit'}
                              </span>
                              <span className="px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-[10px]">
                                {enc.status || 'RECORDED'}
                              </span>
                              <span className="text-slate-400">
                                {enc.created_at ? new Date(enc.created_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : ''}
                              </span>
                            </div>
                            <p className="text-slate-700 dark:text-slate-300 font-medium">
                              {enc.chief_complaint || enc.notes || 'General Ayurvedic Consultation'}
                            </p>
                            <p className="text-slate-500">
                              Doctor: {enc.doctor_name || 'Assigned Doctor'} {enc.department_name ? `• ${enc.department_name}` : ''}
                            </p>
                          </div>
                          <Can permission="consultation.view">
                            <Link
                              to={`/admin/encounters/${enc.id}/consultation`}
                              className="shrink-0 self-start sm:self-center px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 font-semibold text-slate-700 dark:text-slate-200"
                            >
                              View Consultation
                            </Link>
                          </Can>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )
      })()}

      {/* ─── TAB: Patient Profile Card (?tab=profile) ───────────────────── */}
      {currentTab === 'profile' && selectedPatientForView && (
        <PatientProfileOverview
          patient={selectedPatientForView}
          encounters={encounters}
          appointments={appointments}
          admissions={admissions}
          doctors={doctors}
          statusBadge={getPatientStatus(selectedPatientForView)}
          onBack={() => setSelectedPatientForView(null)}
          onEdit={handleOpenEdit}
        />
      )}

      {/* ─── MAIN CLINIVA-STYLE PATIENTS TABLE CONTAINER (Hidden on Journey view or when a Profile is selected) ──── */}
      {currentTab !== 'journey' && !(currentTab === 'profile' && selectedPatientForView) && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0B1120] shadow-xs overflow-hidden transition-all duration-200">
          {/* Table Toolbar Header matching Image 2 */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 sm:p-4 bg-slate-100/70 dark:bg-[#161F30] border-b border-slate-200/80 dark:border-slate-800">
            {/* Left: 'Patients' pill badge + Search Bar */}
            <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-[220px] sm:min-w-[280px] max-w-full sm:max-w-md">
              <span className="rounded-xl bg-white dark:bg-slate-800 px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 border border-slate-200/90 dark:border-slate-700 shadow-2xs tracking-wide shrink-0">
                Patients
              </span>
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 sm:h-4.5 sm:w-4.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search by name, UHID, mobile..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  className="w-full pl-9 sm:pl-10 pr-9 py-2 bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-700 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#25388c]/30 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 shadow-2xs"
                />
                {query && (
                  <button
                    onClick={() => setQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                    aria-label="Clear Search"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Right Action Icons matching Image 2 & 3 */}
            <div className="flex items-center gap-1.5 sm:gap-2.5">
              {/* Filter Toggle Button */}
              <button
                onClick={() => setShowFilter(!showFilter)}
                className={`p-2.5 rounded-xl transition-all cursor-pointer ${showFilter || genderFilter !== 'ALL' || bloodFilter !== 'ALL' || statusFilter !== 'ALL'
                  ? 'bg-indigo-50 dark:bg-indigo-950/60 text-[#25388c] dark:text-teal-400 border border-indigo-200/80 dark:border-indigo-800'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-white dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/80'
                  }`}
                title="Toggle Filters"
              >
                <Filter className="h-5 w-5" />
              </button>

              {/* Circular Green + Add Patient Button */}
              <Can permission="patient.create">
                <Link
                  to="/admin/patients/new"
                  className="p-2 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white shadow-xs transition-transform hover:scale-105 active:scale-95"
                  title="Add New Patient"
                >
                  <Plus className="h-5 w-5 stroke-[2.5]" />
                </Link>
              </Can>

              {/* Refresh Button */}
              <button
                onClick={fetchPatients}
                className="p-2.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-white dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/80 transition-all cursor-pointer"
                title="Refresh Patient List"
              >
                <RotateCw className={`h-5 w-5 ${loading ? 'animate-spin text-teal-600' : ''}`} />
              </button>

              {/* Download CSV Button */}
              <button
                onClick={handleExportCSV}
                className="p-2.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-white dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/80 transition-all cursor-pointer"
                title="Download Patients CSV"
              >
                <Download className="h-5 w-5" />
              </button>

              {/* Print Register Button */}
              <button
                onClick={() =>
                  printPatientsList(
                    filteredPatients.map((p) => {
                      const patEncs = encounters.filter((e) => e.patient_id === p.id && e.status !== 'CANCELLED')
                      const latestEnc = patEncs[0]
                      const isRepeat = patEncs.length > 1 || ['REPEAT', 'FOLLOW_UP'].includes((latestEnc?.visit_type || '').toUpperCase())
                      const isIpd = patEncs.some((e) => e.encounter_type === 'IPD') || getPatientStatus(p).label === 'Admitted'
                      return {
                        ...p,
                        treatment_summary: getTreatment(p),
                        doctor_assigned: getAssignedDoctor(p),
                        clinical_status: getPatientStatus(p).label,
                        encounter_type: latestEnc?.encounter_type || 'OPD',
                        visit_type: isRepeat ? 'REPEAT' : 'NEW',
                        referred_ipd: isIpd,
                        token_number: latestEnc?.token_number,
                      }
                    }),
                    query
                  )
                }
                className="p-2.5 rounded-xl text-teal-600 hover:text-teal-700 hover:bg-teal-50 dark:hover:bg-teal-950/50 transition-all cursor-pointer"
                title="Print Full Patients Directory Register"
              >
                <Printer className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Expandable Filter Panel */}
          <AnimatePresence>
            {showFilter && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 p-5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5 block">
                      Gender
                    </label>
                    <select
                      value={genderFilter}
                      onChange={(e) => {
                        setGenderFilter(e.target.value)
                        setPage(1)
                      }}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                    >
                      <option value="ALL">All Genders</option>
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                      <option value="OTHER">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5 block">
                      Blood Group
                    </label>
                    <select
                      value={bloodFilter}
                      onChange={(e) => {
                        setBloodFilter(e.target.value)
                        setPage(1)
                      }}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                    >
                      <option value="ALL">All Blood Groups</option>
                      {BLOOD_GROUPS.map((bg) => (
                        <option key={bg} value={bg}>{bg}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5 block">
                      Clinical Status
                    </label>
                    <select
                      value={statusFilter}
                      onChange={(e) => {
                        setStatusFilter(e.target.value)
                        setPage(1)
                      }}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                    >
                      <option value="ALL">All Statuses</option>
                      <option value="ACTIVE">Active</option>
                      <option value="INACTIVE">Inactive</option>
                    </select>
                  </div>

                  <div className="flex items-end">
                    <button
                      onClick={() => {
                        setGenderFilter('ALL')
                        setBloodFilter('ALL')
                        setStatusFilter('ALL')
                        setQuery('')
                        setPage(1)
                      }}
                      className="w-full text-sm font-semibold px-4 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Mobile Swipe Hint */}
          <div className="flex items-center justify-between px-4 py-2 bg-slate-50/90 dark:bg-slate-900/80 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-medium text-slate-500 sm:hidden">
            <span>← स्वाइप करके पूरा टेबल देखें (Swipe horizontally) →</span>
            <span className="font-semibold text-slate-700 dark:text-slate-300">{filteredPatients.length} Patients</span>
          </div>

          {/* Table Body — fits the container width on desktop, no horizontal scrollbar */}
          <div className="w-full overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
            <table className="w-full text-left text-xs sm:text-sm align-middle">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0B1120] text-slate-800 dark:text-slate-100 font-bold text-xs tracking-wide">
                  <th className="py-3.5 pl-3 pr-1.5 w-9 text-center whitespace-nowrap">No.</th>
                  <th className="py-3.5 px-2 whitespace-nowrap">Patient ID</th>
                  <th className="py-3.5 pl-2 pr-4 whitespace-nowrap">Name</th>
                  <th className="py-3.5 pl-3 pr-2 whitespace-nowrap">Treatment</th>
                  <th className="py-3.5 px-2 whitespace-nowrap">Gender</th>
                  <th className="py-3.5 px-2 whitespace-nowrap">Mobile</th>
                  <th className="py-3.5 px-2 whitespace-nowrap">Reg. Date</th>
                  <th className="py-3.5 px-2 whitespace-nowrap">Doctor Assigned</th>
                  <th className="py-3.5 px-2 hidden min-[1800px]:table-cell whitespace-nowrap">Address</th>
                  <th className="py-3.5 px-2 whitespace-nowrap">Blood</th>
                  <th className="py-3.5 px-2 whitespace-nowrap">Status</th>
                  <th className="py-3.5 pl-2 pr-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {loading ? (
                  <tr>
                    <td colSpan={12} className="py-20 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-3">
                        <div className="h-9 w-9 animate-spin rounded-full border-2 border-[#25388c] border-t-transparent" />
                        <span className="text-sm font-medium">Loading patients directory...</span>
                      </div>
                    </td>
                  </tr>
                ) : error ? (
                  <tr>
                    <td colSpan={12} className="py-14 text-center text-rose-500 text-sm">
                      {error}
                    </td>
                  </tr>
                ) : paginatedPatients.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-20 text-center">
                      <div className="flex flex-col items-center justify-center text-slate-400">
                        <User className="h-12 w-12 stroke-1 mb-2 opacity-50" />
                        <p className="text-base font-bold text-slate-700 dark:text-slate-300">No patient records found</p>
                        <p className="text-sm text-slate-400 mt-1">Try adjusting your search criteria or register a new patient.</p>
                        <button
                          onClick={() => {
                            setQuery('')
                            setGenderFilter('ALL')
                            setBloodFilter('ALL')
                            setStatusFilter('ALL')
                          }}
                          className="mt-3 text-sm font-semibold text-[#25388c] dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          Reset Search
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedPatients.map((p, idx) => {
                    const rowNumber = (page - 1) * pageSize + idx + 1
                    const isFemale = p.gender?.toUpperCase() === 'FEMALE'
                    const doctorAssigned = getAssignedDoctor(p)
                    const treatment = getTreatment(p)
                    const regDate = formatDate(p.created_at)
                    const statusInfo = getPatientStatus(p)

                    return (
                      <tr
                        key={p.id}
                        onClick={() => {
                          if (currentTab === 'profile') {
                            setSelectedPatientForView(p)
                          } else {
                            navigate(`/admin/patients/${p.id}`)
                          }
                        }}
                        className="group transition-colors cursor-pointer hover:bg-slate-50/90 dark:hover:bg-slate-800/50"
                      >
                        {/* Line-wise Serial Number */}
                        <td className="py-3 pl-3 pr-1.5 text-center font-mono text-xs font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {rowNumber}
                        </td>

                        {/* Dedicated Patient ID (UHID) Column without # */}
                        <td className="py-3 px-2 font-mono text-xs font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {p.uhid ? p.uhid.replace(/^#/, '') : '—'}
                        </td>

                        {/* Name Column with Avatar Thumbnail + full-length name */}
                        <td className="py-3 pl-2 pr-4 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            <Link
                              to={`/admin/patients/${p.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="shrink-0 hover:opacity-85 transition-opacity"
                              title="View Patient Chart"
                            >
                              {p.photo_url ? (
                                <img
                                  src={
                                    p.photo_url.startsWith('/uploads/patients/')
                                      ? `/api/v1/patients/${p.id}/photo`
                                      : p.photo_url
                                  }
                                  alt={p.full_name}
                                  onError={(e) => {
                                    // Hide broken image and show initials fallback if file is missing on disk
                                    const img = e.currentTarget
                                    img.style.display = 'none'
                                    const fallback = img.nextElementSibling as HTMLElement | null
                                    if (fallback) fallback.style.display = 'flex'
                                  }}
                                  className="h-8 w-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shadow-2xs"
                                />
                              ) : null}
                              <div
                                style={{ display: p.photo_url ? 'none' : 'flex' }}
                                className="h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#25388c]/10 to-teal-500/20 text-[#25388c] dark:text-teal-400 text-xs font-bold border border-indigo-100 dark:border-slate-700 shadow-2xs"
                              >
                                {getInitials(p.full_name)}
                              </div>
                            </Link>
                            <div className="flex flex-col min-w-0">
                              <Link
                                to={`/admin/patients/${p.id}`}
                                onClick={(e) => {
                                  if (currentTab === 'profile') {
                                    e.preventDefault()
                                    e.stopPropagation()
                                    setSelectedPatientForView(p)
                                  } else {
                                    e.stopPropagation()
                                  }
                                }}
                                className="font-semibold text-slate-900 dark:text-white text-sm hover:text-[#25388c] dark:hover:text-teal-400 hover:underline"
                                title={currentTab === 'profile' ? 'View Patient Profile Overview' : 'View Patient Chart'}
                              >
                                {p.full_name}
                              </Link>
                              <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                {p.registration_type === 'REFERRAL' ? (
                                  <span
                                    className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/60 font-semibold"
                                    title={p.referred_by ? `Referred by: ${p.referred_by}` : 'Referral Patient'}
                                  >
                                    Referral
                                  </span>
                                ) : (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 font-medium">
                                    Walk-in
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Treatment */}
                        <td className="py-3 pl-3 pr-2 text-slate-800 dark:text-slate-200 font-medium max-w-[165px]">
                          <span className="block truncate text-xs sm:text-sm" title={treatment}>
                            {treatment}
                          </span>
                        </td>

                        {/* Gender Pill Badge */}
                        <td className="py-3 px-2 whitespace-nowrap">
                          {isFemale ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/70 dark:border-purple-800/50">
                              female
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400 border border-emerald-200/70 dark:border-emerald-800/50">
                              male
                            </span>
                          )}
                        </td>

                        {/* Mobile with Phone Icon */}
                        <td className="py-3 px-2 whitespace-nowrap">
                          <Link
                            to={`/admin/patients/${p.id}`}
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-1.5 text-slate-800 dark:text-slate-200 hover:text-[#25388c] dark:hover:text-teal-400 transition-colors group/tel"
                            title="View Patient Chart"
                          >
                            <Phone className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span className="font-semibold tracking-tight text-xs sm:text-sm group-hover/tel:underline">{p.mobile}</span>
                          </Link>
                        </td>

                        {/* Registration Date */}
                        <td className="py-3 px-2 text-slate-700 dark:text-slate-300 font-mono text-xs font-medium whitespace-nowrap">
                          {regDate}
                        </td>

                        {/* Doctor Assigned */}
                        <td className="py-3 px-2 font-semibold text-slate-800 dark:text-slate-200 max-w-[165px]">
                          {doctorAssigned === '—' ? (
                            <span className="text-slate-400 dark:text-slate-500 font-normal text-xs">Unassigned (—)</span>
                          ) : (
                            <span className="block truncate text-xs sm:text-sm" title={doctorAssigned}>
                              {doctorAssigned}
                            </span>
                          )}
                        </td>

                        {/* Address with Location Pin Icon (only on very wide screens) */}
                        <td className="py-4 px-3 hidden min-[1800px]:table-cell">
                          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 max-w-[190px] truncate" title={p.address || p.city || 'Hospital Campus'}>
                            <MapPin className="h-4 w-4 text-sky-500 shrink-0" />
                            <span className="truncate text-sm">
                              {p.address ? p.address : p.city ? `${p.city}, ${p.state || 'India'}` : 'Hospital Campus'}
                            </span>
                          </div>
                        </td>

                        {/* Blood Group */}
                        <td className="py-3.5 px-2.5 font-extrabold text-slate-900 dark:text-white text-sm whitespace-nowrap">
                          {p.blood_group || '—'}
                        </td>

                        {/* Status */}
                        <td className="py-3.5 px-2.5 whitespace-nowrap">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold border ${statusInfo.className}`}>
                            {statusInfo.label}
                          </span>
                        </td>

                        {/* Actions: View Profile, Edit In-Place, Print Slip, Delete */}
                        <td className="py-3.5 pl-2.5 pr-4 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center justify-end gap-1">
                            {/* View Profile */}
                            <Link
                              to={`/admin/patients/${p.id}`}
                              className="p-1.5 rounded-lg text-blue-600 hover:text-blue-800 hover:bg-blue-50 dark:text-blue-400 dark:hover:text-blue-200 dark:hover:bg-blue-950/60 transition-colors"
                              title="View Patient Chart"
                            >
                              <Eye className="h-4 w-4" />
                            </Link>

                            {/* Edit In-Place ("bas edit ka usi page me jis patines ka page edit karna") */}
                            <Can permission="patient.update">
                              <button
                                onClick={() => handleOpenEdit(p)}
                                className="p-1.5 rounded-lg text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:text-indigo-200 dark:hover:bg-indigo-950/60 transition-colors cursor-pointer"
                                title="Edit Patient In-Place"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                            </Can>

                            {/* Print Registration Slip */}
                            <button
                              onClick={() => printPatientSlip(p)}
                              className="p-1.5 rounded-lg text-teal-600 hover:text-teal-800 hover:bg-teal-50 dark:text-teal-400 dark:hover:text-teal-200 dark:hover:bg-teal-950/60 transition-colors cursor-pointer"
                              title="Print OPD Registration Slip"
                            >
                              <Printer className="h-4 w-4" />
                            </button>

                            {/* Delete Patient */}
                            <Can permission="patient.delete">
                              <button
                                onClick={() => setDeletingPatient(p)}
                                className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:text-rose-200 dark:hover:bg-rose-950/60 transition-colors cursor-pointer"
                                title="Deactivate Patient"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </Can>
                          </div>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* ─── Bottom Pagination Bar matching Image 2 & 3 ───────────────────────── */}
          <div className="flex flex-wrap items-center justify-between gap-4 p-4.5 border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0B1120] text-sm text-slate-600 dark:text-slate-300">
            <div className="flex items-center gap-2.5">
              <span className="font-medium">Items per page:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value))
                  setPage(1)
                }}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#25388c]"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </div>

            <div className="flex items-center gap-4">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {totalCount === 0
                  ? '0 of 0'
                  : `${(page - 1) * pageSize + 1} - ${Math.min(page * pageSize, totalCount)} of ${totalCount}`}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                  aria-label="Previous Page"
                >
                  <ChevronLeft className="h-4.5 w-4.5" />
                </button>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                  aria-label="Next Page"
                >
                  <ChevronRight className="h-4.5 w-4.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── IN-PLACE EDIT PATIENT MODAL ("bas edit ka usi page me jis patient ka page edit karna") ─── */}
      <AnimatePresence>
        {isEditModalOpen && editingPatient && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80 px-6 py-4 bg-slate-50/50 dark:bg-slate-900/50">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 dark:bg-blue-950 text-blue-600 dark:text-blue-400">
                    <Edit2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">Edit Patient Record</h3>
                    <p className="text-xs text-slate-500 font-mono">
                      UHID: {editingPatient.uhid} • In-Place Profile Modification
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setIsEditModalOpen(false)
                    setEditingPatient(null)
                  }}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Modal Form */}
              <form onSubmit={handleSaveEdit} className="p-6 space-y-6">
                {/* Personal Information */}
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">1. Personal Details</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        Full Name <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.full_name}
                        onChange={(e) => setEditForm(f => ({ ...f, full_name: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                      />
                    </div>

                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        Gender <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={editForm.gender}
                        onChange={(e) => setEditForm(f => ({ ...f, gender: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                      >
                        <option value="MALE">MALE</option>
                        <option value="FEMALE">FEMALE</option>
                        <option value="OTHER">OTHER</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        Age (Years)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="130"
                        value={editForm.age}
                        onChange={(e) => setEditForm(f => ({ ...f, age: Number(e.target.value) }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                      />
                    </div>

                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        Date of Birth
                      </label>
                      <input
                        type="date"
                        value={editForm.dob}
                        onChange={(e) => setEditForm(f => ({ ...f, dob: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                      />
                    </div>

                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        Blood Group
                      </label>
                      <select
                        value={editForm.blood_group}
                        onChange={(e) => setEditForm(f => ({ ...f, blood_group: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                      >
                        {BLOOD_GROUPS.map((bg) => (
                          <option key={bg} value={bg}>{bg}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={editForm.email}
                        onChange={(e) => setEditForm(f => ({ ...f, email: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                        placeholder="patient@example.com"
                      />
                    </div>
                  </div>
                </div>

                {/* Contact & Address */}
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">2. Contact & Address</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        Mobile Phone <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="tel"
                        required
                        value={editForm.mobile}
                        onChange={(e) => setEditForm(f => ({ ...f, mobile: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                      />
                    </div>

                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        Alternate Mobile
                      </label>
                      <input
                        type="tel"
                        value={editForm.alternate_mobile}
                        onChange={(e) => setEditForm(f => ({ ...f, alternate_mobile: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                      />
                    </div>

                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        City / Village <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.city}
                        onChange={(e) => setEditForm(f => ({ ...f, city: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                        placeholder="e.g. Durg, Raipur"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        Residential Address <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.address}
                        onChange={(e) => setEditForm(f => ({ ...f, address: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                        placeholder="House no, street name, area..."
                      />
                    </div>

                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        State <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={editForm.state}
                        onChange={(e) => setEditForm(f => ({ ...f, state: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                        placeholder="e.g. Chhattisgarh"
                      />
                    </div>
                  </div>
                </div>

                {/* Emergency Contact & Medical Alerts */}
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">3. Emergency & Clinical Alerts</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        Emergency Contact Person
                      </label>
                      <input
                        type="text"
                        value={editForm.emergency_contact_name}
                        onChange={(e) => setEditForm(f => ({ ...f, emergency_contact_name: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                        placeholder="Relative / Guardian Name"
                      />
                    </div>

                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        Emergency Contact Phone
                      </label>
                      <input
                        type="tel"
                        value={editForm.emergency_contact}
                        onChange={(e) => setEditForm(f => ({ ...f, emergency_contact: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                        placeholder="Emergency Phone Number"
                      />
                    </div>

                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        Allergies (Herbal/Drug/Food)
                      </label>
                      <input
                        type="text"
                        value={editForm.allergies}
                        onChange={(e) => setEditForm(f => ({ ...f, allergies: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                        placeholder="e.g. Guggulu, Penicillin, Dust"
                      />
                    </div>

                    <div>
                      <label className="text-sm font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                        Chronic Diseases / Diagnosis
                      </label>
                      <input
                        type="text"
                        value={editForm.chronic_diseases}
                        onChange={(e) => setEditForm(f => ({ ...f, chronic_diseases: e.target.value }))}
                        className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#25388c]/20"
                        placeholder="e.g. Sandhivata, Hypertension, Diabetes"
                      />
                    </div>
                  </div>
                </div>

                {/* Modal Footer Actions */}
                <div className="flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditModalOpen(false)
                      setEditingPatient(null)
                    }}
                    className="px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingEdit}
                    className="px-6 py-2.5 rounded-xl text-sm font-bold text-white bg-[#25388c] hover:bg-[#1d2d70] disabled:opacity-50 shadow-md transition-all flex items-center gap-2 cursor-pointer"
                  >
                    {isSavingEdit ? (
                      <>
                        <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        <span>Saving Changes...</span>
                      </>
                    ) : (
                      <>
                        <Check className="h-4.5 w-4.5" />
                        <span>Save Patient Details</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ─── DELETE CONFIRMATION MODAL ────────────────────────────────────── */}
      <AnimatePresence>
        {deletingPatient && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4"
            >
              <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
                <div className="p-2.5 rounded-xl bg-rose-100 dark:bg-rose-950/60">
                  <AlertTriangle className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">Deactivate Patient Record?</h3>
                  <p className="text-xs text-slate-500">UHID: {deletingPatient.uhid}</p>
                </div>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Are you sure you want to deactivate the patient record for <strong className="text-slate-900 dark:text-white">{deletingPatient.full_name}</strong>? Their historical clinical charts will be safely archived according to hospital data policies.
              </p>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setDeletingPatient(null)}
                  disabled={isDeleting}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleDeleteConfirm}
                  disabled={isDeleting}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 shadow-md flex items-center gap-2 cursor-pointer"
                >
                  {isDeleting ? 'Deactivating...' : 'Confirm Deactivate'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  )
}
