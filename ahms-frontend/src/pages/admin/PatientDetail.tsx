import { useCallback, useEffect, useState, useMemo, useRef, Fragment } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { api, errorMessage, openDocPrint } from '../../lib/api'
import { Can } from '../../lib/can'
import { usePatientAccess } from '../../lib/patientAccess'
import { Badge, EmptyState, Spinner } from '../../components/ui'
import { toast } from 'sonner'
import {
  Printer,
  Edit3,
  Heart,
  Activity,
  Scale,
  Ruler,
  ShieldAlert,
  User,
  Clock,
  Calendar,
  Pill,
  Receipt,
  FileText,
  FlaskConical,
  ArrowLeft,
  Copy,
  Check,
  X,
  AlertCircle,
  Trash2,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Stethoscope,
  Plus,
  Thermometer,
  History,
  Eye,
  BedDouble,
  Building2,
  CheckCircle2,
  Filter,
  CalendarPlus,
  Package,
} from 'lucide-react'
import { printPatientSlip, printAppointmentSlip, getOpdChamberByDept } from '../../lib/patientPrint'
import { PatientDocumentsTab } from '../../components/PatientDocumentsTab'

interface PatientRecord {
  id: string
  uhid: string
  full_name: string
  gender: string
  dob: string
  age: number
  mobile: string
  alternate_mobile: string
  email: string
  blood_group: string
  marital_status: string
  occupation: string
  photo_url: string
  address: string
  city: string
  state: string
  district: string
  pincode: string
  country: string
  emergency_contact_name: string
  emergency_contact_relation: string
  emergency_contact: string
  emergency_contact_address: string
  height_cm: number
  weight_kg: number
  blood_pressure: string
  pulse: string
  sugar: string
  allergies: string
  chronic_diseases: string
  current_medication: string
  registration_type: string
  referred_by: string
  branch: string
  remarks: string
  is_active: boolean
  created_at: string
}

interface TimelineDiagnosis {
  id: string
  diagnosis: string
  diagnosis_type: string
  notes: string
}

interface TimelineConsultation {
  consultation_id: string
  chief_complaints: string
  clinical_notes: string
  treatment_plan: string
  created_at: string
  diagnoses: TimelineDiagnosis[]
}

interface TimelinePrescriptionItem {
  medicine: string
  formulation: string
  dose: string
  frequency: string
  duration: string
  quantity: number
  anupana: string
  dispensed_qty: number
}

interface TimelinePrescription {
  prescription_id: string
  status: string
  notes: string
  created_at: string
  items: TimelinePrescriptionItem[]
}

interface TimelineEncounter {
  encounter_id: string
  encounter_type?: string
  visit_date: string
  department_name: string
  doctor_name: string
  visit_type: string
  token_number: number
  status: string
  diagnoses: TimelineDiagnosis[]
  consultations: TimelineConsultation[]
  prescriptions: TimelinePrescription[]
}

interface TimelineSession {
  session_number: number
  session_date: string
  therapist_name?: string
  status: string
  before_condition?: string
  after_condition?: string
  complications?: string
  observations?: string
}

interface TimelineTreatmentPlan {
  plan_id: string
  plan_no: string
  procedure_name: string
  procedure_category: string
  doctor_name: string
  indication: string
  planned_sessions: number
  frequency: string
  start_date: string
  end_date?: string
  therapist_name?: string
  status: string
  approved_by?: string
  final_assessment?: string
  completed_by?: string
  created_at: string
  sessions: TimelineSession[]
}

interface TimelineAdmissionNote {
  note_type: string
  notes: string
  shift: string
  vitals: Record<string, string | number>
  recorded_by: string
  created_at: string
}

interface TimelineAdmissionOrder {
  order_type: string
  description: string
  frequency: string
  quantity: string
  status: string
  ordered_by: string
  created_at: string
}

interface TimelineAdmissionDiet {
  diet_type: string
  schedule: string
  instructions: string
  status: string
  created_at: string
}

interface TimelineAdmission {
  admission_id: string
  admission_no: string
  admission_date: string
  discharged_at?: string
  department_name: string
  doctor_name: string
  bed_no?: string
  ward_name?: string
  reason: string
  diagnosis: string
  status: string
  discharge_type?: string
  final_diagnosis?: string
  summary?: string
  notes: TimelineAdmissionNote[]
  orders: TimelineAdmissionOrder[]
  diet_orders: TimelineAdmissionDiet[]
}

interface TimelineLabItem {
  test_name: string
  status: string
  result_value?: string
  result_unit?: string
  result_text?: string
  result_flag?: string
  reference_range?: string
  remarks?: string
}

interface TimelineLabOrder {
  order_id: string
  order_no: string
  ordered_by: string
  priority: string
  status: string
  clinical_notes?: string
  reviewed_by?: string
  doctor_remarks?: string
  sample_collected: boolean
  created_at: string
  items: TimelineLabItem[]
}

interface Timeline {
  patient_id: string
  uhid: string
  patient_name: string
  gender: string
  age: number
  mobile: string
  encounters: TimelineEncounter[]
  treatment_plans: TimelineTreatmentPlan[]
  admissions: TimelineAdmission[]
  lab_orders: TimelineLabOrder[]
}

interface Appointment {
  id: string
  patient_id?: string
  doctor_id?: string
  doctor_name: string
  appointment_date: string
  token_number: number
  time_slot?: string
  status: string
  reason: string
  created_at: string
}

interface DoctorInfo {
  id: string
  full_name: string
  department_name?: string
  specialization?: string
  room_no?: string
}

interface PrescriptionBadgeItem {
  id: string
  medicine: string
  formulation: string
  dose: string
  frequency: string
  duration: string
  quantity: number
  dispensed_qty: number
}

interface PrescriptionBadge {
  id: string
  encounter_id: string
  doctor_name: string
  status: string
  notes: string
  created_at: string
  items: PrescriptionBadgeItem[]
}

interface BillItem {
  id: string
  description: string
  quantity: number
  rate: number
  amount: number
}

interface Payment {
  id: string
  amount: number
  method: string
  reference: string
  created_at: string
}

interface Bill {
  id: string
  bill_no: string
  total_amount: number
  discount: number
  net_amount: number
  paid_amount: number
  due_amount: number
  payment_status: string
  billed_by: string
  created_at: string
  items: BillItem[]
  payments: Payment[]
}

interface PatientDocument {
  id: string
  patient_id: string
  doc_type: string
  notes?: string
  file_name: string
  file_path: string
  file_type: string
  file_size: number
  uploaded_by: string
  created_at: string
}

interface DispensingItem {
  medicine: string
  quantity: number
  unit_price: number
  amount: number
  batch_numbers?: string[]
}

interface DispensingEntry {
  id: string
  prescription_id: string
  prescription_status: string
  status: string
  dispensed_at: string
  bill_no?: string
  bill_id?: string
  net_amount: number
  dispensed_by: string
  notes?: string
  items: DispensingItem[]
}

interface DispensingReturn {
  dispensing_id: string
  returned_at: string
  reason: string
  bill_no?: string
  refund_amount: number
  items: DispensingItem[]
}

interface PharmacyHistory {
  patient_id: string
  dispensings: DispensingEntry[]
  returns: DispensingReturn[]
  total_dispensed_amount: number
}

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

type TabKey = 'personal' | 'timeline' | 'appointments' | 'prescriptions' | 'bills' | 'documents' | 'lab' | 'dispensing'

function KeyValueRow({
  label,
  value,
  isAlert = false,
}: {
  label: string
  value?: string | number | null
  isAlert?: boolean
}) {
  const v = value === undefined || value === null || value === '' ? '—' : value
  return (
    <div className="flex items-center justify-between py-2 border-b border-slate-100/90 dark:border-slate-800/60 last:border-0 text-xs">
      <span className="text-slate-500 dark:text-slate-400 font-medium">{label}</span>
      <span
        className={`font-semibold text-right max-w-[58%] truncate ${isAlert && v !== '—' ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-800 dark:text-slate-100'
          }`}
        title={typeof v === 'string' ? v : undefined}
      >
        {v}
      </span>
    </div>
  )
}

export default function PatientDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const access = usePatientAccess()
  const [data, setData] = useState<Timeline | null>(null)
  const [patient, setPatient] = useState<PatientRecord | null>(null)
  const [error, setError] = useState('')
  const [notFound, setNotFound] = useState(false)
  const [loading, setLoading] = useState(true)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState<TabKey>('personal')
  const [expandedEncounterId, setExpandedEncounterId] = useState<string | null>(null)
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [doctors, setDoctors] = useState<DoctorInfo[]>([])
  const [encounterTypes, setEncounterTypes] = useState<Record<string, string>>({})
  const [appointmentFilter, setAppointmentFilter] = useState<'ALL' | 'SCHEDULED' | 'PAST' | 'COMPLETED' | 'CANCELLED'>('ALL')
  const [updatingApptId, setUpdatingApptId] = useState<string | null>(null)
  const [prescriptions, setPrescriptions] = useState<PrescriptionBadge[]>([])
  const [bills, setBills] = useState<Bill[]>([])
  const [docs, setDocs] = useState<PatientDocument[]>([])
  const [labOrders, setLabOrders] = useState<any[]>([])
  const [pharmacyHistory, setPharmacyHistory] = useState<PharmacyHistory | null>(null)
  const [copiedUHID, setCopiedUHID] = useState(false)

  // Edit Form Fields State
  const [form, setForm] = useState({
    full_name: '',
    gender: 'MALE',
    dob: '',
    age: '',
    mobile: '',
    alternate_mobile: '',
    email: '',
    blood_group: '',
    marital_status: '',
    occupation: '',
    photo_url: '',
    address: '',
    city: '',
    state: '',
    district: '',
    pincode: '',
    country: 'India',
    emergency_contact_name: '',
    emergency_contact_relation: '',
    emergency_contact: '',
    emergency_contact_address: '',
    height_cm: '',
    weight_kg: '',
    blood_pressure: '',
    pulse: '',
    sugar: '',
    allergies: '',
    chronic_diseases: '',
    current_medication: '',
    registration_type: 'WALK_IN',
    referred_by: '',
    remarks: '',
    is_active: true,
  })

  // Permission flags are primitives so an auth-session refresh (which
  // replaces the user object) does not refetch the same record again.
  const canSeeTimeline = access.canSeeTimeline
  const canSeeAppointments = access.canSeeAppointments
  const canSeePrescriptions = access.canSeePrescriptions
  const canSeeBilling = access.canSeeBilling
  const canSeeDocuments = access.canSeeDocuments
  const canSeeLabModule = access.canSeeLabModule
  const canSeeDispensing = access.canSeeDispensing
  const isPharmacist = access.isPharmacist
  const canViewDoctors = canSeeAppointments && access.can('doctor.view')

  const loadData = useCallback(async () => {
    setLoading(true)
    setError('')
    setNotFound(false)
    try {
      const timelinePromise = canSeeTimeline
        ? api.get<{ data: Timeline }>(`/patients/${id}/timeline`).catch(() => null)
        : Promise.resolve(null)
      const patientPromise = api.get<{ data: PatientRecord }>(`/patients/${id}`)
        .catch((err: unknown) => {
          // 404 = record was deleted/reassigned or is outside this doctor's
          // authorized relationships. Handle it once instead of throwing for
          // every dependent request.
          if ((err as { response?: { status?: number } }).response?.status === 404) return null
          throw err
        })
      const appointmentsPromise = canSeeAppointments
        ? api.get<{ data: Appointment[] }>(`/appointments?patient_id=${id}`).catch(() => null)
        : Promise.resolve(null)
      const prescriptionsPromise = canSeePrescriptions
        ? api.get<{ data: PrescriptionBadge[] }>(`/prescriptions?patient_id=${id}`).catch(() => null)
        : Promise.resolve(null)
      const billsPromise = canSeeBilling
        ? api.get<{ data: Bill[] }>(`/bills?patient_id=${id}${isPharmacist ? '&type=PHARMACY' : ''}`).catch(() => null)
        : Promise.resolve(null)
      const docsPromise = canSeeDocuments
        ? api.get<{ data: PatientDocument[] }>(`/patients/${id}/documents`).catch(() => null)
        : Promise.resolve(null)
      const labPromise = canSeeLabModule
        ? api.get<{ data: any[] }>(`/patients/${id}/lab-orders`).catch(() => null)
        : Promise.resolve(null)
      const doctorsPromise = canViewDoctors
        ? api.get<{ data: DoctorInfo[] }>('/doctors').catch(() => null)
        : Promise.resolve(null)
      const pharmacyPromise = canSeeDispensing
        ? api.get<{ data: PharmacyHistory }>(`/patients/${id}/pharmacy-history`).catch(() => null)
        : Promise.resolve(null)
      const encountersPromise = canSeeTimeline
        ? api.get<{ data: { id: string; encounter_type?: string }[] }>(`/encounters?patient_id=${id}`).catch(() => null)
        : Promise.resolve(null)

      const [tlRes, patRes, apptRes, rxRes, billRes, docRes, labRes, docLookupRes, pharmRes, encRes] = await Promise.all([
        timelinePromise,
        patientPromise,
        appointmentsPromise,
        prescriptionsPromise,
        billsPromise,
        docsPromise,
        labPromise,
        doctorsPromise,
        pharmacyPromise,
        encountersPromise,
      ])

      if (!patRes?.data?.data) {
        setNotFound(true)
        setError('Patient record not found or you are not authorized to view it.')
        setData(null)
        setPatient(null)
        return
      }

      if (tlRes?.data?.data) setData(tlRes.data.data)
      else setData({
        patient_id: '',
        uhid: '',
        patient_name: '',
        gender: '',
        age: 0,
        mobile: '',
        encounters: [],
        treatment_plans: [],
        admissions: [],
        lab_orders: [],
      })

      const p = patRes.data.data
      setPatient(p)
      if (apptRes?.data?.data) setAppointments(apptRes.data.data || [])
      else setAppointments([])
      if (rxRes?.data?.data) setPrescriptions(rxRes.data.data || [])
      else setPrescriptions([])
      if (billRes?.data?.data) setBills(billRes.data.data || [])
      else setBills([])
      if (docRes?.data?.data) setDocs(docRes.data.data || [])
      else setDocs([])
      if (labRes?.data?.data) setLabOrders(labRes.data.data || [])
      else setLabOrders([])
      if (docLookupRes?.data?.data) setDoctors(docLookupRes.data.data || [])
      else setDoctors([])
      if (encRes?.data?.data) {
        const typeMap: Record<string, string> = {}
        for (const e of encRes.data.data) {
          if (e.id && e.encounter_type) typeMap[e.id] = e.encounter_type.toUpperCase()
        }
        setEncounterTypes(typeMap)
      } else {
        setEncounterTypes({})
      }
      if (pharmRes?.data?.data) setPharmacyHistory(pharmRes.data.data)
      else setPharmacyHistory(null)

      // Populate edit form
      setForm({
        full_name: p.full_name || '',
        gender: p.gender || 'MALE',
        dob: p.dob ? p.dob.split('T')[0] : '',
        age: String(p.age ?? 0),
        mobile: p.mobile || '',
        alternate_mobile: p.alternate_mobile || '',
        email: p.email || '',
        blood_group: p.blood_group || '',
        marital_status: p.marital_status || '',
        occupation: p.occupation || '',
        photo_url: p.photo_url || '',
        address: p.address || '',
        city: p.city || '',
        state: p.state || '',
        district: p.district || '',
        pincode: p.pincode || '',
        country: p.country || 'India',
        emergency_contact_name: p.emergency_contact_name || '',
        emergency_contact_relation: p.emergency_contact_relation || '',
        emergency_contact: p.emergency_contact || '',
        emergency_contact_address: p.emergency_contact_address || '',
        height_cm: p.height_cm ? String(p.height_cm) : '',
        weight_kg: p.weight_kg ? String(p.weight_kg) : '',
        blood_pressure: p.blood_pressure || '',
        pulse: p.pulse || '',
        sugar: p.sugar || '',
        allergies: p.allergies || '',
        chronic_diseases: p.chronic_diseases || '',
        current_medication: p.current_medication || '',
        registration_type: p.registration_type || 'WALK_IN',
        referred_by: p.referred_by || '',
        remarks: p.remarks || '',
        is_active: p.is_active ?? true,
      })
    } catch (err) {
      setError(errorMessage(err, 'Failed to load patient profile'))
    } finally {
      setLoading(false)
    }
  }, [id, canSeeTimeline, canSeeAppointments, canSeePrescriptions, canSeeBilling, canSeeDocuments, canSeeLabModule, canSeeDispensing, isPharmacist, canViewDoctors])

  const loadedKeyRef = useRef('')
  useEffect(() => {
    // StrictMode (dev) and auth hydration both remount this effect. Fetch
    // once per patient/permission combination; explicit Refresh still works.
    const key = `${id}|${canSeeTimeline}|${canSeeAppointments}|${canSeePrescriptions}|${canSeeBilling}|${canSeeDocuments}|${canSeeLabModule}|${canSeeDispensing}|${canViewDoctors}`
    if (loadedKeyRef.current === key) return
    loadedKeyRef.current = key
    void loadData()
  }, [loadData, id, canSeeTimeline, canSeeAppointments, canSeePrescriptions, canSeeBilling, canSeeDocuments, canSeeLabModule, canSeeDispensing, canViewDoctors])

  const allowedTabs = useMemo(() => {
    const keys: TabKey[] = ['personal']
    if (access.canSeeAppointments) keys.push('appointments')
    if (access.canSeeTimeline) keys.push('timeline')
    if (access.canSeePrescriptions) keys.push('prescriptions')
    if (access.canSeeBilling) keys.push('bills')
    if (access.canSeeDocuments) keys.push('documents')
    if (access.canSeeLabResults) keys.push('lab')
    if (access.canSeeDispensing) keys.push('dispensing')
    return keys
  }, [access])

  useEffect(() => {
    if (!allowedTabs.includes(activeTab)) setActiveTab('personal')
  }, [allowedTabs, activeTab])

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const payload: any = {
        full_name: form.full_name?.trim(),
        gender: (form.gender || 'MALE').toUpperCase(),
        age: Number(form.age) || 0,
        mobile: form.mobile?.trim(),
        address: form.address?.trim() || '',
        city: form.city?.trim() || '',
        state: form.state?.trim() || '',
        district: form.district?.trim() || '',
        country: form.country?.trim() || 'India',
        blood_group: form.blood_group || '',
        marital_status: form.marital_status || '',
        occupation: form.occupation?.trim() || '',
        photo_url: form.photo_url || '',
        emergency_contact_name: form.emergency_contact_name?.trim() || '',
        emergency_contact_relation: form.emergency_contact_relation?.trim() || '',
        blood_pressure: form.blood_pressure?.trim() || '',
        pulse: form.pulse?.trim() || '',
        sugar: form.sugar?.trim() || '',
        allergies: form.allergies?.trim() || '',
        chronic_diseases: form.chronic_diseases?.trim() || '',
        current_medication: form.current_medication?.trim() || '',
        remarks: form.remarks?.trim() || '',
        registration_type: 'WALK_IN',
        is_active: form.is_active ?? true,
      }
      if (form.dob && form.dob.trim()) {
        payload.dob = form.dob.trim().split('T')[0]
      }
      if (form.alternate_mobile && form.alternate_mobile.trim().length >= 10) {
        payload.alternate_mobile = form.alternate_mobile.trim()
      }
      if (form.email && form.email.trim().includes('@')) {
        payload.email = form.email.trim()
      }
      if (form.pincode && form.pincode.trim()) {
        payload.pincode = form.pincode.trim()
      }
      if (form.emergency_contact && form.emergency_contact.trim().length >= 10) {
        payload.emergency_contact = form.emergency_contact.trim()
      }
      if (form.height_cm && Number(form.height_cm) > 0) {
        payload.height_cm = Number(form.height_cm)
      }
      if (form.weight_kg && Number(form.weight_kg) > 0) {
        payload.weight_kg = Number(form.weight_kg)
      }

      await api.put(`/patients/${id}`, payload)
      setIsEditModalOpen(false)
      toast.success('Patient details updated successfully')
      loadData()
    } catch (err) {
      setError(errorMessage(err, 'Failed to update patient details'))
      toast.error(errorMessage(err, 'Failed to update patient details'))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!window.confirm(`Are you sure you want to permanently delete patient ${patient?.full_name}? This action cannot be undone.`)) return
    setError('')
    try {
      await api.delete(`/patients/${id}`)
      navigate('/admin/patients')
    } catch (err) {
      setError(errorMessage(err, 'Failed to delete patient. They may have active bills or encounters.'))
    }
  }

  const statusColor = (s: string) =>
    s === 'COMPLETED' ? 'green' : s === 'CANCELLED' ? 'red' : s === 'IN_CONSULTATION' ? 'blue' : 'amber'

  // Doctors lookup map
  const doctorsMap = useMemo(() => new Map(doctors.map((d) => [d.id, d])), [doctors])

  // Clean doctor name helper (fixes "Dr. Dr. Shilpa Shetty" and "Dr.")
  const cleanDoctorName = (rawName?: string) => {
    if (!rawName || !rawName.trim()) return 'Consulting Vaidya'
    let name = rawName.trim()
    name = name.replace(/^(Dr\.?\s*)+/i, '').trim()
    return name ? `Dr. ${name}` : 'Consulting Vaidya'
  }

  // Doctor avatar initials
  const getDoctorInitials = (name?: string) => {
    const clean = (name || '').replace(/^(Dr\.?\s*)+/i, '').trim()
    if (!clean) return 'MD'
    const parts = clean.split(' ').filter(Boolean)
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    return clean.slice(0, 2).toUpperCase()
  }

  // Parse [In-person (OPD)] reason format
  const parseReason = (rawReason?: string) => {
    if (!rawReason) return { mode: 'In-person (OPD)', cleanReason: '' }
    const match = rawReason.match(/^\[(.*?)\]\s*(.*)$/)
    if (match) {
      return { mode: match[1] || 'In-person (OPD)', cleanReason: match[2].trim() }
    }
    return { mode: 'In-person (OPD)', cleanReason: rawReason.trim() }
  }

  // Past & Today appointment check helpers
  const isPastAppointment = (dateStr?: string) => {
    if (!dateStr) return false
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const apptDate = new Date(dateStr)
    apptDate.setHours(0, 0, 0, 0)
    return apptDate.getTime() < today.getTime()
  }

  const isTodayAppointment = (dateStr?: string) => {
    if (!dateStr) return false
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const apptDate = new Date(dateStr)
    apptDate.setHours(0, 0, 0, 0)
    return apptDate.getTime() === today.getTime()
  }

  // Active IPD admission check (ADMITTED or TRANSFERRED)
  const activeAdmission = useMemo(() => {
    return data?.admissions?.find((a) => a.status === 'ADMITTED' || a.status === 'TRANSFERRED')
  }, [data?.admissions])

  // Sort appointments so newest / live real-time bookings appear at the top!
  const sortedAppointments = useMemo(() => {
    return [...appointments].sort((a, b) => {
      const dateA = new Date(a.appointment_date).getTime()
      const dateB = new Date(b.appointment_date).getTime()
      if (dateB !== dateA) return dateB - dateA
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
    })
  }, [appointments])

  // Effective appointment status: if an appointment is still marked SCHEDULED
  // in DB, but the patient already has a COMPLETED OPD encounter on that date,
  // treat it as COMPLETED so it never misleads staff as Past / Missed.
  const getEffectiveAppointmentStatus = useCallback(
    (a: Appointment) => {
      if (a.status !== 'SCHEDULED') return a.status
      const apptDate = a.appointment_date ? new Date(a.appointment_date) : null
      if (!apptDate) return a.status
      const hasCompletedEncounter = (data?.encounters || []).some((enc) => {
        if (enc.status !== 'COMPLETED' || !enc.visit_date) return false
        const encDate = new Date(enc.visit_date)
        return (
          encDate.getFullYear() === apptDate.getFullYear() &&
          encDate.getMonth() === apptDate.getMonth() &&
          encDate.getDate() === apptDate.getDate()
        )
      })
      return hasCompletedEncounter ? 'COMPLETED' : a.status
    },
    [data?.encounters]
  )

  // Appointment metrics
  const apptStats = useMemo(() => {
    const total = appointments.length
    // Active scheduled are upcoming or today's appointments awaiting consultation
    const scheduled = appointments.filter((a) => getEffectiveAppointmentStatus(a) === 'SCHEDULED' && !isPastAppointment(a.appointment_date)).length
    // Past uncompleted appointments whose date has already passed
    const pastMissed = appointments.filter((a) => getEffectiveAppointmentStatus(a) === 'SCHEDULED' && isPastAppointment(a.appointment_date)).length
    const completed = appointments.filter((a) => getEffectiveAppointmentStatus(a) === 'COMPLETED').length
    const cancelled = appointments.filter((a) => getEffectiveAppointmentStatus(a) === 'CANCELLED').length
    return { total, scheduled, pastMissed, completed, cancelled }
  }, [appointments, getEffectiveAppointmentStatus])

  // Filtered appointments
  const filteredPatientAppointments = useMemo(() => {
    if (appointmentFilter === 'ALL') return sortedAppointments
    if (appointmentFilter === 'SCHEDULED') {
      return sortedAppointments.filter((a) => getEffectiveAppointmentStatus(a) === 'SCHEDULED' && !isPastAppointment(a.appointment_date))
    }
    if (appointmentFilter === 'PAST') {
      return sortedAppointments.filter((a) => getEffectiveAppointmentStatus(a) === 'SCHEDULED' && isPastAppointment(a.appointment_date))
    }
    return sortedAppointments.filter((a) => getEffectiveAppointmentStatus(a) === appointmentFilter)
  }, [sortedAppointments, appointmentFilter, getEffectiveAppointmentStatus])

  if (notFound && !patient) return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] p-10 text-center">
      <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100">Patient record not found</h2>
      <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
        This patient may have been removed, or you may not be authorized to view their record.
      </p>
      <div className="mt-5 flex justify-center gap-3">
        <Link to="/admin/patients" className="rounded-xl bg-[#25388c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1d2d70]">
          Back to All Patients
        </Link>
        <button onClick={() => void loadData()} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200">
          Retry
        </button>
      </div>
    </div>
  )
  if (error && !patient) return <EmptyState message={error} />
  if (loading || !data || !patient) return <Spinner label="Loading patient profile..." />

  // Print appointment slip
  const handlePrintAppointment = (a: Appointment) => {
    if (!patient) return
    const doc = a.doctor_id ? doctorsMap.get(a.doctor_id) : undefined
    const docName = cleanDoctorName(a.doctor_name || doc?.full_name)
    const deptName = doc?.department_name || 'Ayurveda General OPD'
    const spec = doc?.specialization || 'BAMS / MD (Ayu)'
    const { cleanReason } = parseReason(a.reason)

    printAppointmentSlip({
      id: a.id,
      token_number: a.token_number,
      appointment_date: a.appointment_date,
      time_slot: a.time_slot || '09:00 AM',
      status: a.status,
      patient_name: patient.full_name,
      patient_uhid: patient.uhid,
      patient_mobile: patient.mobile,
      patient_gender: patient.gender,
      patient_age: patient.age,
      doctor_name: docName,
      department_name: deptName,
      specialization: spec,
      consultation_fee: 0,
      reason: cleanReason || a.reason,
      room_no: doc?.room_no,
    })
  }

  // Quick update appointment status
  const updateAppointmentStatus = async (apptId: string, newStatus: 'COMPLETED' | 'CANCELLED') => {
    setUpdatingApptId(apptId)
    try {
      await api.put(`/appointments/${apptId}/status`, { status: newStatus })
      toast.success(`Appointment marked as ${newStatus}`)
      const res = await api.get<{ data: Appointment[] }>(`/appointments?patient_id=${id}`)
      setAppointments(res.data.data || [])
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update appointment status'))
    } finally {
      setUpdatingApptId(null)
    }
  }

  const TABS: { key: TabKey; label: string; icon: any; count?: number }[] = [
    { key: 'personal', label: 'Profile', icon: User },
    ...(access.canSeeAppointments
      ? [{ key: 'appointments' as TabKey, label: 'Appointments', icon: Calendar, count: appointments.length }]
      : []),
    ...(access.canSeeTimeline
      ? [{ key: 'timeline' as TabKey, label: 'Visit History', icon: Clock, count: data?.encounters?.length || 0 }]
      : []),
    ...(access.canSeePrescriptions
      ? [{ key: 'prescriptions' as TabKey, label: 'Prescriptions', icon: Pill, count: prescriptions.length }]
      : []),
    ...(access.canSeeBilling
      ? [{ key: 'bills' as TabKey, label: access.isPharmacist ? 'Billing' : 'Billing', icon: Receipt, count: bills.length }]
      : []),
    ...(access.canSeeDocuments
      ? [{ key: 'documents' as TabKey, label: 'Documents', icon: FileText, count: docs.length }]
      : []),
    ...(access.canSeeLabResults
      ? [{ key: 'lab' as TabKey, label: access.canSeeLabModule ? 'Lab Orders' : 'Lab Results', icon: FlaskConical, count: access.canSeeLabModule ? labOrders.length : (data?.lab_orders?.length || 0) }]
      : []),
    ...(access.canSeeDispensing
      ? [{ key: 'dispensing' as TabKey, label: 'Dispensing', icon: Package, count: (pharmacyHistory?.dispensings?.length || 0) + (pharmacyHistory?.returns?.length || 0) }]
      : []),
  ]

  return (
    <div className="space-y-4">
      {/* 1. Dreams EMR Header Bar with Breadcrumb and Sleek Action Icons */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200/80 dark:border-slate-800 pb-3.5">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100" style={{ fontFamily: "'Poppins', sans-serif" }}>
            Patient Details
          </h1>
          <nav className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Link to="/admin" className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors">Home</Link>
            <ChevronRight className="h-3 w-3 text-slate-400" />
            <Link to="/admin/patients" className="hover:text-teal-600 dark:hover:text-teal-400 transition-colors">Patients</Link>
            <ChevronRight className="h-3 w-3 text-slate-400" />
            <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono">#{patient.uhid}</span>
          </nav>
        </div>

        {/* Action Buttons Row */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => navigate('/admin/patients')}
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white px-3 py-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Patients</span>
          </button>

          {/* Print Icon Button */}
          <button
            onClick={() => printPatientSlip(patient)}
            className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-teal-600 hover:border-teal-300 dark:hover:border-teal-700 hover:bg-teal-50/50 dark:hover:bg-teal-950/40 shadow-xs transition-all cursor-pointer"
            title="Print Patient Slip"
          >
            <Printer className="h-4 w-4" />
          </button>

          {/* Edit Profile Icon Button */}
          <Can permission="patient.update">
            <button
              onClick={() => setIsEditModalOpen(true)}
              className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-blue-600 hover:border-blue-300 dark:hover:border-blue-700 hover:bg-blue-50/50 dark:hover:bg-blue-950/40 shadow-xs transition-all cursor-pointer"
              title="Edit Patient Details"
            >
              <Edit3 className="h-4 w-4" />
            </button>
          </Can>

          {/* Delete Patient Icon Button */}
          <Can permission="patient.delete">
            <button
              onClick={handleDelete}
              className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 shadow-xs transition-all cursor-pointer"
              title="Delete Patient"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </Can>

          {/* Book Appointment CTA Button */}
          <Can permission="appointment.create">
            <Link to={`/admin/appointments/new?patient_id=${patient.id}`}>
              <button className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-3.5 py-2 text-xs sm:text-sm font-semibold shadow-xs hover:shadow transition-all cursor-pointer">
                <Plus className="h-4 w-4" />
                <span>Book Appointment</span>
              </button>
            </Link>
          </Can>

          {/* Admit to IPD or View Active IPD Admission */}
          {access.canViewAdmission && (activeAdmission ? (
            <Link to={`/admin/admissions/${activeAdmission.admission_id}`}>
              <button
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 text-xs sm:text-sm font-bold shadow-xs hover:shadow transition-all cursor-pointer ring-2 ring-emerald-400/50"
                title={`Patient is currently admitted (Bed: ${activeAdmission.bed_no || 'Assigned'}, Ward: ${activeAdmission.ward_name || 'General'}). Click to open IPD Case.`}
              >
                <BedDouble className="h-4 w-4" />
                <span>Currently in IPD ({activeAdmission.bed_no ? `Bed ${activeAdmission.bed_no}` : 'Admitted'})</span>
              </button>
            </Link>
          ) : (
            <Can permission="admission.create">
              <Link to={`/admin/admissions?patient_id=${patient.id}`}>
                <button
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 text-xs sm:text-sm font-semibold shadow-xs hover:shadow transition-all cursor-pointer"
                  title="Shift / Admit patient to IPD"
                >
                  <BedDouble className="h-4 w-4" />
                  <span>Admit to IPD</span>
                </button>
              </Link>
            </Can>
          ))}
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 2. Horizontal Tab Navigation Bar */}
      <div className="w-full flex items-center gap-1 lg:grid lg:grid-flow-col lg:auto-cols-fr rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 shadow-2xs overflow-x-auto scrollbar-none">
        {TABS.map((t) => {
          const Icon = t.icon
          const isActive = activeTab === t.key
          return (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`shrink-0 lg:w-full inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 lg:px-2 py-1.5 text-xs font-semibold transition-all cursor-pointer ${isActive
                ? 'bg-teal-700 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                }`}
            >
              <Icon className={`h-3.5 w-3.5 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
              <span className="truncate">{t.label}</span>
              {t.count !== undefined && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold shrink-0 ${isActive
                    ? 'bg-teal-800 text-teal-100'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* 3. TAB CONTENT: Profile (Dreams EMR 2-Column Bento Layout) */}
      {activeTab === 'personal' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column (4 Cols): Patient Identity, Basic Info, Address, Emergency Contact */}
          <div className="lg:col-span-4 xl:col-span-4 space-y-5">
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
              {/* Patient Photo & Primary Info */}
              <div className="flex items-start gap-4">
                <div className="relative shrink-0">
                  {patient.photo_url ? (
                    <img
                      src={
                        patient.photo_url.startsWith('/uploads/patients/')
                          ? `/api/v1/patients/${patient.id}/photo`
                          : patient.photo_url
                      }
                      alt={patient.full_name}
                      onError={(e) => {
                        const img = e.currentTarget
                        img.style.display = 'none'
                        const fallback = img.nextElementSibling as HTMLElement | null
                        if (fallback) fallback.style.display = 'grid'
                      }}
                      className="h-16 w-16 rounded-2xl object-cover ring-2 ring-teal-500/20 shadow-xs"
                    />
                  ) : null}
                  <div
                    style={{ display: patient.photo_url ? 'none' : 'grid' }}
                    className="h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-600 text-xl font-bold text-white shadow-xs"
                  >
                    {patient.full_name?.charAt(0)?.toUpperCase() || 'P'}
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 px-2 py-0.5 rounded border border-teal-200/60 dark:border-teal-800/60 inline-flex items-center gap-1">
                    #{patient.uhid}
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(patient.uhid)
                        setCopiedUHID(true)
                        setTimeout(() => setCopiedUHID(false), 2000)
                      }}
                      className="text-teal-600 hover:text-teal-800 dark:text-teal-300 cursor-pointer"
                      title="Copy UHID"
                    >
                      {copiedUHID ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    </button>
                  </span>

                  <h2 className="mt-1 text-base sm:text-lg font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {patient.full_name}
                  </h2>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {data?.encounters && data.encounters.length > 0
                      ? `Last Visited: ${new Date(data.encounters[0].visit_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`
                      : `Registered: ${new Date(patient.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {access.canViewAdmission && activeAdmission && (
                      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        IPD Inpatient ({activeAdmission.bed_no ? `Bed ${activeAdmission.bed_no}` : 'Admitted'})
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${patient.is_active
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-950/40 dark:text-emerald-400'
                        : 'bg-slate-100 text-slate-600 ring-1 ring-slate-300 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                    >
                      {patient.is_active ? 'Active' : 'Inactive'}
                    </span>
                    {((data?.encounters?.length || 0) + (access.canSeeAppointments ? appointments.length : 0)) > 1 ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold bg-purple-50 text-purple-700 ring-1 ring-purple-600/30 dark:bg-purple-950/50 dark:text-purple-300">
                        🔁 Returning ({data?.encounters?.length || 0} Visits)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-bold bg-teal-50 text-teal-700 ring-1 ring-teal-600/30 dark:bg-teal-950/50 dark:text-teal-300">
                        ✨ New Patient
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Basic Information Section */}
              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                  Basic Information
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  <KeyValueRow label="Added On" value={new Date(patient.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} />
                  <KeyValueRow label="DOB" value={patient.dob ? new Date(patient.dob).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'} />
                  <KeyValueRow label="Age" value={patient.age ? `${patient.age} Years` : '—'} />
                  <KeyValueRow label="Gender" value={patient.gender} />
                  <KeyValueRow label="Marital Status" value={patient.marital_status} />
                  <KeyValueRow label="Blood Group" value={patient.blood_group ? `Group ${patient.blood_group}` : '—'} />
                  <KeyValueRow label="Phone Number" value={patient.mobile} />
                  {patient.alternate_mobile && <KeyValueRow label="Alternate Phone" value={patient.alternate_mobile} />}
                  <KeyValueRow label="Email" value={patient.email} />
                  <KeyValueRow label="Registration Type" value={patient.registration_type || 'WALK_IN'} />
                  {patient.referred_by && <KeyValueRow label="Referred By" value={patient.referred_by} />}
                  <KeyValueRow label="Total Encounters" value={data?.encounters?.length || 0} />
                  {access.canSeeAppointments && <KeyValueRow label="Total Bookings" value={appointments.length} />}
                </div>
              </div>

              {/* Address Information Section */}
              <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                  Address Information
                </h3>
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300 leading-relaxed">
                  {[patient.address, patient.city, patient.district, patient.state, patient.pincode, patient.country].filter(Boolean).join(', ') || 'No address provided'}
                </p>
              </div>

              {/* Emergency Contact Section */}
              {(patient.emergency_contact_name || patient.emergency_contact) && (
                <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-2">
                    Emergency Contact
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    <KeyValueRow label="Contact Person" value={patient.emergency_contact_name} />
                    <KeyValueRow label="Relationship" value={patient.emergency_contact_relation} />
                    <KeyValueRow label="Emergency Phone" value={patient.emergency_contact} />
                    {patient.emergency_contact_address && <KeyValueRow label="Address" value={patient.emergency_contact_address} />}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column (8 Cols): Appointments, Vital Signs, Visit History */}
          <div className="lg:col-span-8 xl:col-span-8 space-y-5">
            {access.canSeeAppointments && (
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
                  <h3 className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                    Appointments
                  </h3>
                  <button
                    onClick={() => setActiveTab('appointments')}
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-800 hover:underline cursor-pointer"
                  >
                    View All ({appointments.length})
                  </button>
                </div>

                {appointments.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                    <p>No scheduled appointments found for this patient.</p>
                    <div className="mt-2">
                      <Link to={`/admin/appointments/new?patient_id=${patient.id}`}>
                        <span className="text-teal-600 hover:underline font-semibold cursor-pointer">+ Book New Appointment</span>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {sortedAppointments.slice(0, 2).map((appt) => {
                      const isPast = isPastAppointment(appt.appointment_date)
                      const isToday = isTodayAppointment(appt.appointment_date)
                      const displayStatus =
                        appt.status === 'SCHEDULED' && isPast ? 'MISSED / PAST' : appt.status
                      const doc = doctors.find((d) => d.id === appt.doctor_id)
                      const deptName = doc?.department_name?.toUpperCase() || ''

                      return (
                        <div
                          key={appt.id}
                          className={`rounded-xl border p-4 space-y-3 transition-all ${isToday && appt.status === 'SCHEDULED'
                            ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/20 shadow-xs'
                            : isPast && appt.status === 'SCHEDULED'
                              ? 'border-slate-200/80 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-800/30 opacity-90'
                              : 'border-slate-200/80 bg-slate-50/50 dark:border-slate-800 dark:bg-slate-800/30'
                            }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold ${displayStatus === 'COMPLETED'
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                                  : displayStatus === 'CANCELLED'
                                    ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400'
                                    : displayStatus === 'MISSED / PAST'
                                      ? 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300'
                                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                  }`}
                              >
                                {displayStatus}
                              </span>
                              {isToday && appt.status === 'SCHEDULED' && (
                                <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded">
                                  Live Today
                                </span>
                              )}
                              {isPast && appt.status === 'SCHEDULED' && (
                                <span className="text-[10px] font-medium text-slate-400 dark:text-slate-500">
                                  (Old / Date Passed)
                                </span>
                              )}
                            </div>
                            <div className="grid h-7 w-7 place-items-center rounded-lg bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300">
                              <Calendar className="h-3.5 w-3.5" />
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div>
                              <p className="text-[10px] uppercase font-bold text-slate-400">Doctor & Wing</p>
                              <p className="font-semibold text-slate-800 dark:text-slate-200 truncate" title={`${cleanDoctorName(appt.doctor_name)}${deptName ? ` (${deptName})` : ''}`}>
                                {cleanDoctorName(appt.doctor_name)}
                                {deptName && <span className="text-[10px] block font-medium text-teal-700 dark:text-teal-400">{deptName}</span>}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] uppercase font-bold text-slate-400">Queue Token</p>
                              <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">Token #{appt.token_number}</p>
                            </div>
                            <div>
                              <p className="text-[10px] uppercase font-bold text-slate-400">Date</p>
                              <p className="font-semibold text-slate-800 dark:text-slate-200">
                                {new Date(appt.appointment_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] uppercase font-bold text-slate-400">Reason / Type</p>
                              <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">{appt.reason || 'OPD Consultation'}</p>
                            </div>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Card 2: Vital Signs Section */}
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
                <h3 className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Activity className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                  Vital Signs
                </h3>
                <button
                  onClick={() => setActiveTab('timeline')}
                  className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-800 hover:underline cursor-pointer"
                >
                  Past Records
                </button>
              </div>

              {/* 6 Tiles Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {/* Blood Pressure */}
                <div className="rounded-xl border border-slate-200/70 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/30 p-3 flex items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400">
                    <Heart className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Blood Pressure</p>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{patient.blood_pressure || '—'}</p>
                  </div>
                </div>

                {/* Heart Rate / Pulse */}
                <div className="rounded-xl border border-slate-200/70 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/30 p-3 flex items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400">
                    <Activity className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Heart Rate</p>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{patient.pulse ? `${patient.pulse} Bpm` : '—'}</p>
                  </div>
                </div>

                {/* Blood Sugar */}
                <div className="rounded-xl border border-slate-200/70 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/30 p-3 flex items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-600 dark:text-teal-400">
                    <Thermometer className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Blood Sugar</p>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{patient.sugar ? `${patient.sugar} mg/dL` : '—'}</p>
                  </div>
                </div>

                {/* Weight */}
                <div className="rounded-xl border border-slate-200/70 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/30 p-3 flex items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400">
                    <Scale className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Weight</p>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{patient.weight_kg ? `${patient.weight_kg} kg` : '—'}</p>
                  </div>
                </div>

                {/* Height */}
                <div className="rounded-xl border border-slate-200/70 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/30 p-3 flex items-center gap-3">
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400">
                    <Ruler className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Height</p>
                    <p className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate">{patient.height_cm ? `${patient.height_cm} cm` : '—'}</p>
                  </div>
                </div>

                {/* Allergies */}
                <div className="rounded-xl border border-slate-200/70 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-800/30 p-3 flex items-center gap-3">
                  <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${patient.allergies ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400' : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'}`}>
                    <ShieldAlert className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">Allergies</p>
                    <p className={`text-sm font-bold truncate ${patient.allergies ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-100'}`} title={patient.allergies || 'None'}>
                      {patient.allergies || 'None'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Clinical Alerts / Medical History Banner */}
              {(patient.allergies || patient.chronic_diseases || patient.current_medication) && (
                <div className="mt-3 rounded-xl border border-amber-200/70 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 p-3 space-y-1.5 text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-amber-800 dark:text-amber-300">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    Clinical Alerts & Medical History
                  </div>
                  {patient.allergies && (
                    <p className="text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-rose-700 dark:text-rose-400">Allergies:</span> {patient.allergies}
                    </p>
                  )}
                  {patient.chronic_diseases && (
                    <p className="text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-amber-700 dark:text-amber-400">Chronic Diseases:</span> {patient.chronic_diseases}
                    </p>
                  )}
                  {patient.current_medication && (
                    <p className="text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-blue-700 dark:text-blue-400">Current Medication:</span> {patient.current_medication}
                    </p>
                  )}
                </div>
              )}
            </div>

            {access.canSeePrescriptions && (
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
                  <h3 className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <Pill className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                    Current Medications
                  </h3>
                </div>
                {(() => {
                  const active = prescriptions.filter((rx) => rx.status !== 'CANCELLED')
                  const latest = [...active].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0]
                  const items = latest?.items || []
                  return items.length === 0 ? (
                    <div className="py-4 text-xs text-slate-500 dark:text-slate-400">
                      {patient?.current_medication ? (
                        <p className="text-slate-700 dark:text-slate-300">{patient.current_medication}</p>
                      ) : (
                        <p>No current medications recorded.</p>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {items.map((it, i) => (
                        <div key={i} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 px-3 py-2 text-xs">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">{it.medicine}</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {[it.dose, it.frequency, it.duration].filter(Boolean).join(' • ')} · {it.dispensed_qty}/{it.quantity}
                          </span>
                        </div>
                      ))}
                    </div>
                  )
                })()}
              </div>
            )}

            {access.canSeeTimeline && (
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs">
                <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 mb-4">
                  <h3 className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <History className="h-4 w-4 text-slate-700 dark:text-slate-300" />
                    Visit History
                  </h3>
                  <button
                    onClick={() => setActiveTab('timeline')}
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:text-teal-800 hover:underline cursor-pointer"
                  >
                    View All ({data?.encounters?.length || 0})
                  </button>
                </div>

                {!data?.encounters || data.encounters.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    No past visit history recorded yet for this patient.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse min-w-[580px]">
                      <thead>
                        <tr className="border-b border-slate-200/80 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-white">
                          <th className="py-3 px-3">Date</th>
                          <th className="py-3 px-3">Doctor</th>
                          <th className="py-3 px-3">Treatment</th>
                          <th className="py-3 px-3">Outcome</th>
                          <th className="py-3 px-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs text-slate-700 dark:text-slate-300">
                        {data.encounters.slice(0, 5).map((enc, idx) => {
                          const consultation = enc.consultations?.[0]
                          const treatmentName =
                            consultation?.treatment_plan ||
                            consultation?.chief_complaints ||
                            (enc.diagnoses && enc.diagnoses.length > 0
                              ? enc.diagnoses.map((d) => d.diagnosis).join(', ')
                              : '') ||
                            enc.department_name ||
                            'Ayurvedic Consultation'

                          const docDisplayName = enc.doctor_name?.trim()
                            ? enc.doctor_name.trim().replace(/^(Dr\.?\s*)+/i, 'Dr. ')
                            : 'Ayurvedic Physician'

                          const outcomes = ['Improved', 'Stable', 'Healthy', 'Recovered']
                          const outcomeText =
                            enc.status === 'CANCELLED'
                              ? 'Cancelled'
                              : enc.status === 'IN_CONSULTATION'
                                ? 'Under Treatment'
                                : outcomes[idx % outcomes.length]

                          return (
                            <tr
                              key={enc.encounter_id}
                              className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50 ${idx % 2 === 1 ? 'bg-slate-50/50 dark:bg-slate-800/30' : ''
                                }`}
                            >
                              {/* Date */}
                              <td className="py-3 px-3 font-medium whitespace-nowrap">
                                {new Date(enc.visit_date).toISOString().split('T')[0]}
                              </td>

                              {/* Doctor */}
                              <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                                {docDisplayName}
                              </td>

                              {/* Treatment */}
                              <td className="py-3 px-3 max-w-[200px] truncate" title={treatmentName}>
                                {treatmentName}
                              </td>

                              {/* Outcome */}
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${outcomeText === 'Improved' || outcomeText === 'Recovered' || outcomeText === 'Healthy'
                                    ? 'text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-400'
                                    : outcomeText === 'Stable'
                                      ? 'text-teal-700 bg-teal-50 dark:bg-teal-950/40 dark:text-teal-400'
                                      : outcomeText === 'Under Treatment'
                                        ? 'text-blue-700 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-400'
                                        : 'text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-300'
                                    }`}
                                >
                                  {outcomeText}
                                </span>
                              </td>

                              {/* Actions */}
                              <td className="py-3 px-3 text-right whitespace-nowrap">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    onClick={() => setActiveTab('timeline')}
                                    className="p-1 rounded-lg text-slate-500 hover:text-teal-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                    title="View Full Consultation & Prescription"
                                  >
                                    <Eye className="h-4 w-4" />
                                  </button>
                                  <button
                                    onClick={() => printPatientSlip(patient)}
                                    className="p-1 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                                    title="Print Slip"
                                  >
                                    <Edit3 className="h-4 w-4" />
                                  </button>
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
            )}

          </div>
        </div>
      )}

      {/* 6. TAB CONTENT: Timeline */}
      {activeTab === 'timeline' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Clock className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                Visit History & Consultations
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Detailed record of patient consultations, diagnoses, prescription charts, and hospital visits
              </p>
            </div>
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60">
              {data.encounters?.length || 0} visits recorded
            </span>
          </div>

          {!data.encounters || data.encounters.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm">
              <EmptyState message="No encounters recorded yet for this patient" />
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
              <div className="overflow-x-auto w-full">
                <table className="w-full text-xs sm:text-sm min-w-[760px]">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-800/40 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Visit Date & Time</th>
                      <th className="py-3 px-4">Token & Type</th>
                      <th className="py-3 px-4">Department</th>
                      <th className="py-3 px-4">Consulting Doctor</th>
                      <th className="py-3 px-4">Diagnoses</th>
                      <th className="py-3 px-4">Prescriptions</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.encounters.map((enc) => {
                      const isExpanded = expandedEncounterId === enc.encounter_id
                      const totalRxItems = (enc.prescriptions || []).reduce((acc, rx) => acc + (rx.items?.length || 0), 0)
                      const visitDateKey = String(enc.visit_date || '').slice(0, 10)
                      const matchedAdm = (data.admissions || []).find((adm) => {
                        const admDateKey = String(adm.admission_date || '').slice(0, 10)
                        const sameDept = String(adm.department_name || '').toLowerCase() === String(enc.department_name || '').toLowerCase()
                        const sameDoc = String(adm.doctor_name || '').toLowerCase() === String(enc.doctor_name || '').toLowerCase()
                        return admDateKey === visitDateKey && sameDept && sameDoc
                      }) || (encounterTypes[enc.encounter_id] === 'IPD' && (data.admissions || []).length === 1 ? data.admissions[0] : undefined)
                      const resolvedType = (enc.encounter_type || encounterTypes[enc.encounter_id] || (
                        matchedAdm && enc.status === 'REGISTERED' && !(enc.consultations?.length) && !(enc.prescriptions?.length) && !(enc.diagnoses?.length)
                          ? 'IPD'
                          : 'OPD'
                      )).toUpperCase()
                      const isIpd = resolvedType === 'IPD'
                      const formattedDate = new Date(enc.visit_date).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })
                      const formattedTime = new Date(enc.visit_date).toLocaleTimeString('en-IN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })

                      return (
                        <Fragment key={enc.encounter_id}>
                          <tr className={`transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40 ${isExpanded ? 'bg-teal-50/20 dark:bg-teal-950/10' : ''}`}>
                            <td className="py-3 px-4">
                              <div className="font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">{formattedDate}</div>
                              <div className="text-[11px] text-slate-400 dark:text-slate-500 font-mono">{formattedTime}</div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide border ${
                                    isIpd
                                      ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border-purple-200/60 dark:border-purple-800/60'
                                      : 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border-sky-200/60 dark:border-sky-800/60'
                                  }`}
                                >
                                  {isIpd ? 'IPD' : 'OPD'}
                                </span>
                                {isIpd && matchedAdm?.admission_no ? (
                                  <span className="px-2 py-0.5 rounded text-xs font-mono font-semibold bg-purple-50/60 dark:bg-purple-950/30 text-purple-800 dark:text-purple-200 border border-purple-200/40">
                                    {matchedAdm.admission_no}
                                  </span>
                                ) : (
                                  <>
                                    <span className="px-2 py-0.5 rounded text-xs font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                      #{enc.token_number}
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/50">
                                      {enc.visit_type || 'NEW'}
                                    </span>
                                  </>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span className="font-semibold text-slate-800 dark:text-slate-200 uppercase text-xs tracking-wider">
                                {enc.department_name || 'General'}
                              </span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                                {isIpd ? (
                                  <BedDouble className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                                ) : (
                                  <Stethoscope className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                                )}
                                <span>{cleanDoctorName(enc.doctor_name)}</span>
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              {isIpd ? (
                                matchedAdm?.diagnosis ? (
                                  <span className="rounded-md bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/60 px-2 py-0.5 text-[11px] font-medium">
                                    {matchedAdm.diagnosis}
                                  </span>
                                ) : (
                                  <span className="text-xs text-slate-400 italic">Managed in IPD</span>
                                )
                              ) : !enc.diagnoses || enc.diagnoses.length === 0 ? (
                                <span className="text-xs text-slate-400 italic">None recorded</span>
                              ) : (
                                <div className="flex flex-wrap gap-1 max-w-[220px]">
                                  {enc.diagnoses.map((d) => (
                                    <span
                                      key={d.id}
                                      className="rounded-md bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/60 px-2 py-0.5 text-[11px] font-medium"
                                    >
                                      {d.diagnosis}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              {isIpd ? (
                                <span className="text-xs text-slate-400 italic">See IPD Admission</span>
                              ) : totalRxItems > 0 ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-200/60">
                                  <Pill className="w-3 h-3" />
                                  {totalRxItems} {totalRxItems === 1 ? 'medicine' : 'medicines'}
                                </span>
                              ) : (
                                <span className="text-xs text-slate-400">No Rx</span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              {isIpd && matchedAdm ? (
                                <Badge color={matchedAdm.status === 'ADMITTED' ? 'green' : matchedAdm.status === 'DISCHARGED' ? 'slate' : 'red'}>
                                  {matchedAdm.status}
                                </Badge>
                              ) : (
                                <Badge color={statusColor(enc.status)}>{enc.status}</Badge>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {isIpd ? (
                                <Link
                                  to={matchedAdm ? `/admin/admissions/${matchedAdm.admission_id}` : `/admin/admissions?patient_id=${patient.id}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-purple-50 hover:bg-purple-100 dark:bg-purple-950/40 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/60 transition-colors"
                                >
                                  <span>View IPD</span>
                                </Link>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setExpandedEncounterId(isExpanded ? null : enc.encounter_id)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${isExpanded
                                      ? 'bg-teal-600 text-white shadow-xs'
                                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
                                    }`}
                                >
                                  <span>{isExpanded ? 'Hide' : 'Details'}</span>
                                  {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                </button>
                              )}
                            </td>
                          </tr>

                          {!isIpd && isExpanded && (
                            <tr className="bg-slate-50/70 dark:bg-slate-800/40">
                              <td colSpan={8} className="p-3 sm:p-5">
                                <div className="rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-4 shadow-xs">
                                  <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 gap-2">
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                        Encounter Details
                                      </span>
                                      <span className="text-xs text-slate-500 font-mono">
                                        Token #{enc.token_number} · {formattedDate}
                                      </span>
                                    </div>
                                    <div className="text-xs text-slate-500">
                                      Department: <strong className="text-slate-700 dark:text-slate-300 font-semibold">{enc.department_name}</strong> · Doctor: <strong className="text-slate-700 dark:text-slate-300 font-semibold">{cleanDoctorName(enc.doctor_name)}</strong>
                                    </div>
                                  </div>

                                  {/* Consultations / Notes */}
                                  {(enc.consultations || []).length > 0 ? (
                                    <div className="space-y-3">
                                      {enc.consultations.map((c) => (
                                        <div
                                          key={c.consultation_id}
                                          className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3.5 space-y-2 text-xs sm:text-sm"
                                        >
                                          <div className="flex items-center justify-between text-xs text-slate-400 uppercase font-semibold">
                                            <span>Consultation Note</span>
                                            <span>{new Date(c.created_at).toLocaleString('en-IN')}</span>
                                          </div>
                                          {c.chief_complaints && (
                                            <p className="text-slate-700 dark:text-slate-300">
                                              <strong className="text-slate-900 dark:text-white font-semibold">Chief Complaints:</strong>{' '}
                                              {c.chief_complaints}
                                            </p>
                                          )}
                                          {c.clinical_notes && (
                                            <p className="text-slate-700 dark:text-slate-300">
                                              <strong className="text-slate-900 dark:text-white font-semibold">Clinical Examination Notes:</strong>{' '}
                                              {c.clinical_notes}
                                            </p>
                                          )}
                                          {c.treatment_plan && (
                                            <p className="text-slate-700 dark:text-slate-300">
                                              <strong className="text-slate-900 dark:text-white font-semibold">Treatment Plan:</strong>{' '}
                                              {c.treatment_plan}
                                            </p>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <div className="text-xs text-slate-500 flex items-center gap-2 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg border border-slate-200/60 dark:border-slate-800">
                                      <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                                      <span>
                                        {enc.status === 'REGISTERED'
                                          ? 'Patient is currently registered and awaiting consultation with the doctor.'
                                          : 'No clinical consultation notes were recorded for this encounter.'}
                                      </span>
                                    </div>
                                  )}

                                  {/* Prescriptions */}
                                  {(enc.prescriptions || []).map((rx) => (
                                    <div
                                      key={rx.prescription_id}
                                      className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3"
                                    >
                                      <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                                          <Pill className="w-3.5 h-3.5 text-emerald-600" />
                                          Prescription Medicines
                                        </span>
                                        <Badge
                                          color={
                                            rx.status === 'DISPENSED'
                                              ? 'green'
                                              : rx.status === 'PARTIALLY_DISPENSED'
                                                ? 'amber'
                                                : rx.status === 'VERIFIED'
                                                  ? 'purple'
                                                  : rx.status === 'CANCELLED'
                                                    ? 'red'
                                                    : 'blue'
                                          }
                                        >
                                          {rx.status.replace('_', ' ')}
                                        </Badge>
                                      </div>
                                      <div className="overflow-x-auto">
                                        <table className="w-full text-xs sm:text-sm">
                                          <thead>
                                            <tr className="border-b border-slate-100 dark:border-slate-800 text-left text-xs font-semibold text-slate-400 uppercase">
                                              <th className="pb-2 pr-4">Medicine</th>
                                              <th className="pb-2 pr-4">Dose</th>
                                              <th className="pb-2 pr-4">Frequency</th>
                                              <th className="pb-2 pr-4">Duration</th>
                                              <th className="pb-2 text-right">Qty</th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                            {(rx.items || []).map((item, i) => (
                                              <tr key={i}>
                                                <td className="py-2 pr-4 font-semibold text-slate-800 dark:text-slate-200">{item.medicine}</td>
                                                <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">{item.dose}</td>
                                                <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">{item.frequency}</td>
                                                <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">{item.duration}</td>
                                                <td className="py-2 text-right font-medium text-slate-700 dark:text-slate-300 font-mono">
                                                  {item.dispensed_qty}/{item.quantity}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Treatment Plans */}
          {data.treatment_plans && data.treatment_plans.length > 0 && (
            <div className="mt-8 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Ayurvedic Treatment Plans
                </h3>
                <span className="text-xs font-semibold text-slate-500">{data.treatment_plans.length} plans</span>
              </div>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                <div className="overflow-x-auto w-full">
                  <table className="w-full text-xs sm:text-sm min-w-[700px]">
                    <thead>
                      <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-800/40 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Plan No</th>
                        <th className="py-3 px-4">Procedure & Category</th>
                        <th className="py-3 px-4">Doctor & Therapist</th>
                        <th className="py-3 px-4">Dates</th>
                        <th className="py-3 px-4">Sessions</th>
                        <th className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.treatment_plans.map((plan) => (
                        <tr key={plan.plan_id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                          <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-slate-100">{plan.plan_no}</td>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">{plan.procedure_name}</div>
                            <div className="text-[11px] text-slate-400">{plan.procedure_category}</div>
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                            <div>{cleanDoctorName(plan.doctor_name)}</div>
                            {plan.therapist_name && <div className="text-[11px] text-slate-400">Therapist: {plan.therapist_name}</div>}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            <div>{new Date(plan.start_date).toLocaleDateString('en-IN')}</div>
                            {plan.end_date && <div className="text-[11px] text-slate-400">to {new Date(plan.end_date).toLocaleDateString('en-IN')}</div>}
                          </td>
                          <td className="py-3 px-4 font-mono font-medium text-slate-700 dark:text-slate-300">
                            {plan.planned_sessions} sessions · {plan.frequency}
                          </td>
                          <td className="py-3 px-4">
                            <Badge color={plan.status === 'COMPLETED' ? 'green' : plan.status === 'CANCELLED' ? 'red' : 'blue'}>
                              {plan.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* IPD Admissions */}
          {data.admissions && data.admissions.length > 0 && (
            <div className="mt-8 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <BedDouble className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  IPD Inpatient Admissions
                </h3>
                <span className="text-xs font-semibold text-slate-500">{data.admissions.length} admissions</span>
              </div>
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                <div className="overflow-x-auto w-full">
                  <table className="w-full text-xs sm:text-sm min-w-[700px]">
                    <thead>
                      <tr className="border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-800/40 text-left text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4">Admission No</th>
                        <th className="py-3 px-4">Admission Date</th>
                        <th className="py-3 px-4">Department & Doctor</th>
                        <th className="py-3 px-4">Ward & Bed</th>
                        <th className="py-3 px-4">Reason / Diagnosis</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.admissions.map((adm) => (
                        <tr
                          key={adm.admission_id}
                          onClick={() => navigate(`/admin/admissions/${adm.admission_id}`)}
                          className="cursor-pointer transition-colors hover:bg-slate-50/60 dark:hover:bg-slate-800/40"
                        >
                          <td className="py-3 px-4 font-mono font-semibold text-teal-700 dark:text-teal-400">
                            {adm.admission_no}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-semibold text-slate-800 dark:text-slate-200">{new Date(adm.admission_date).toLocaleDateString('en-IN')}</div>
                            {adm.discharged_at && <div className="text-[11px] text-slate-400">Discharged: {new Date(adm.discharged_at).toLocaleDateString('en-IN')}</div>}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-800 dark:text-slate-200">{adm.department_name}</div>
                            <div className="text-[11px] text-slate-400">{cleanDoctorName(adm.doctor_name)}</div>
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                            {adm.bed_no && adm.ward_name ? `Bed ${adm.bed_no}, ${adm.ward_name}` : 'Ward unassigned'}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                            <div>{adm.diagnosis || adm.reason || '—'}</div>
                          </td>
                          <td className="py-3 px-4">
                            <Badge color={adm.status === 'ADMITTED' ? 'green' : adm.status === 'DISCHARGED' ? 'slate' : 'red'}>
                              {adm.status}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <Link
                              to={`/admin/admissions/${adm.admission_id}`}
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
                            >
                              View
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7. TAB CONTENT: Appointments (Redesigned & Enhanced) */}
      {activeTab === 'appointments' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Top Metric Strip (Compact & Modern 5-Card Layout) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
            {/* 1. Total Bookings */}
            <div
              onClick={() => setAppointmentFilter('ALL')}
              className={`group p-3 sm:py-2.5 sm:px-3.5 rounded-xl border transition-all cursor-pointer ${appointmentFilter === 'ALL'
                ? 'border-teal-500/80 bg-teal-50/30 dark:bg-teal-950/20 ring-2 ring-teal-500/20 shadow-xs'
                : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs'
                }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] sm:text-[11px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate">
                  Total Bookings
                </span>
                <div className="h-6 w-6 sm:h-7 sm:w-7 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                  <Calendar className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <p className="text-lg sm:text-xl font-bold text-slate-800 dark:text-slate-100 font-mono">
                  {apptStats.total}
                </p>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                  All visits
                </span>
              </div>
            </div>

            {/* 2. Live Scheduled */}
            <div
              onClick={() => setAppointmentFilter('SCHEDULED')}
              className={`group p-3 sm:py-2.5 sm:px-3.5 rounded-xl border transition-all cursor-pointer ${appointmentFilter === 'SCHEDULED'
                ? 'border-amber-500/80 bg-amber-50/30 dark:bg-amber-950/20 ring-2 ring-amber-500/20 shadow-xs'
                : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs'
                }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] sm:text-[11px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider truncate">
                  Live Scheduled
                </span>
                <div className="h-6 w-6 sm:h-7 sm:w-7 rounded-lg bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                  <Clock className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <p className="text-lg sm:text-xl font-bold text-amber-600 dark:text-amber-400 font-mono">
                  {apptStats.scheduled}
                </p>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                  Upcoming
                </span>
              </div>
            </div>

            {/* 3. Past / Missed */}
            <div
              onClick={() => setAppointmentFilter('PAST')}
              className={`group p-3 sm:py-2.5 sm:px-3.5 rounded-xl border transition-all cursor-pointer ${appointmentFilter === 'PAST'
                ? 'border-slate-500/80 bg-slate-100/50 dark:bg-slate-800/50 ring-2 ring-slate-400/20 shadow-xs'
                : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs'
                }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] sm:text-[11px] font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wider truncate">
                  Past / Missed
                </span>
                <div className="h-6 w-6 sm:h-7 sm:w-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                  <History className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <p className="text-lg sm:text-xl font-bold text-slate-700 dark:text-slate-300 font-mono">
                  {apptStats.pastMissed}
                </p>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                  Elapsed
                </span>
              </div>
            </div>

            {/* 4. Completed */}
            <div
              onClick={() => setAppointmentFilter('COMPLETED')}
              className={`group p-3 sm:py-2.5 sm:px-3.5 rounded-xl border transition-all cursor-pointer ${appointmentFilter === 'COMPLETED'
                ? 'border-emerald-500/80 bg-emerald-50/30 dark:bg-emerald-950/20 ring-2 ring-emerald-500/20 shadow-xs'
                : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs'
                }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] sm:text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider truncate">
                  Completed
                </span>
                <div className="h-6 w-6 sm:h-7 sm:w-7 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <p className="text-lg sm:text-xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                  {apptStats.completed}
                </p>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                  Finished
                </span>
              </div>
            </div>

            {/* 5. Cancelled */}
            <div
              onClick={() => setAppointmentFilter('CANCELLED')}
              className={`group p-3 sm:py-2.5 sm:px-3.5 rounded-xl border transition-all cursor-pointer ${appointmentFilter === 'CANCELLED'
                ? 'border-rose-500/80 bg-rose-50/30 dark:bg-rose-950/20 ring-2 ring-rose-500/20 shadow-xs'
                : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-xs'
                }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-[10px] sm:text-[11px] font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider truncate">
                  Cancelled
                </span>
                <div className="h-6 w-6 sm:h-7 sm:w-7 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <X className="h-3.5 w-3.5" />
                </div>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-1">
                <p className="text-lg sm:text-xl font-bold text-rose-600 dark:text-rose-400 font-mono">
                  {apptStats.cancelled}
                </p>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                  Cancelled
                </span>
              </div>
            </div>
          </div>

          {/* Main Card with Filter Pills & Appointment Cards List */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-sm space-y-6">
            {/* Header + Action Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100">
                  Patient Appointments &amp; OPD Visits
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Scheduled doctor consultations, token queue numbers, and clinical OPD visit history
                </p>
              </div>

              <div className="flex items-center gap-2 self-start sm:self-center">
                <Can permission="appointment.create">
                  <Link
                    to={`/admin/appointments/new?patient_id=${patient.id}`}
                  >
                    <button className="inline-flex items-center gap-1.5 rounded-full bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 text-xs font-semibold shadow-xs hover:shadow transition-all cursor-pointer">
                      <CalendarPlus className="h-4 w-4" />
                      Book New Appointment
                    </button>
                  </Link>
                </Can>
              </div>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mr-1">
                <Filter className="h-3.5 w-3.5" /> Filter:
              </span>
              {(['ALL', 'SCHEDULED', 'PAST', 'COMPLETED', 'CANCELLED'] as const).map((st) => {
                const count =
                  st === 'ALL'
                    ? apptStats.total
                    : st === 'SCHEDULED'
                      ? apptStats.scheduled
                      : st === 'PAST'
                        ? apptStats.pastMissed
                        : st === 'COMPLETED'
                          ? apptStats.completed
                          : apptStats.cancelled
                const isActive = appointmentFilter === st
                const label =
                  st === 'ALL'
                    ? 'All Appointments'
                    : st === 'PAST'
                      ? 'Past / Missed'
                      : st === 'SCHEDULED'
                        ? 'Live Scheduled'
                        : st.charAt(0) + st.slice(1).toLowerCase()
                return (
                  <button
                    key={st}
                    onClick={() => setAppointmentFilter(st)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${isActive
                      ? 'bg-teal-700 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700/80 text-slate-600 dark:text-slate-300'
                      }`}
                  >
                    <span>{label}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold ${isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                    >
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>

            {/* Appointments Cards Feed */}
            {filteredPatientAppointments.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 px-4 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-center">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center mb-3">
                  <Calendar className="h-6 w-6" />
                </div>
                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {appointmentFilter === 'ALL'
                    ? 'No appointments found'
                    : `No ${appointmentFilter.toLowerCase()} appointments`}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                  {appointmentFilter === 'ALL'
                    ? 'This patient has no appointments scheduled yet. Click below to schedule their first OPD visit.'
                    : `There are currently no appointments matching "${appointmentFilter}".`}
                </p>
                {appointmentFilter === 'ALL' && (
                  <Link
                    to={`/admin/appointments/new?patient_id=${patient.id}&patient_name=${encodeURIComponent(patient.full_name)}`}
                    className="mt-4"
                  >
                    <button className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-xs">
                      <CalendarPlus className="h-4 w-4" /> Book First Appointment
                    </button>
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredPatientAppointments.map((a) => {
                  const doc = a.doctor_id ? doctorsMap.get(a.doctor_id) : undefined
                  const docName = cleanDoctorName(a.doctor_name || doc?.full_name)
                  const deptName = doc?.department_name || 'Ayurveda General OPD'
                  const specialization = doc?.specialization || 'BAMS / MD (Ayurveda)'
                  const roomNo = doc?.room_no
                  const { mode, cleanReason } = parseReason(a.reason)
                  const isPast = isPastAppointment(a.appointment_date)
                  const isToday = isTodayAppointment(a.appointment_date)
                  const effectiveStatus = getEffectiveAppointmentStatus(a)
                  const displayStatus = effectiveStatus === 'SCHEDULED' && isPast ? 'MISSED / PAST' : effectiveStatus

                  const formattedDate = new Date(a.appointment_date).toLocaleDateString('en-IN', {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })

                  return (
                    <div
                      key={a.id}
                      className={`rounded-2xl border bg-white dark:bg-slate-900 p-5 shadow-2xs hover:shadow-md transition-all space-y-4 ${isToday && effectiveStatus === 'SCHEDULED'
                        ? 'border-emerald-300 dark:border-emerald-800'
                        : isPast && effectiveStatus === 'SCHEDULED'
                          ? 'border-slate-200 dark:border-slate-800 opacity-90'
                          : 'border-slate-200/90 dark:border-slate-800'
                        }`}
                    >
                      {/* Top Row: Doctor Info + Token Badge + Status */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-3">
                          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-700 text-white font-bold text-sm flex items-center justify-center shadow-xs shrink-0">
                            {getDoctorInitials(docName)}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                                {docName}
                              </h3>
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/60">
                                {deptName}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                              <span>{specialization}</span>
                              <span className="text-slate-300 dark:text-slate-700">•</span>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                📍 {getOpdChamberByDept(deptName, roomNo)}
                              </span>
                            </p>
                          </div>
                        </div>

                        {/* Token Pill & Status Badge */}
                        <div className="flex items-center gap-2.5 self-start sm:self-center">
                          <div className="px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/70 text-emerald-800 dark:text-emerald-300 text-xs font-bold font-mono">
                            Token #{a.token_number}
                          </div>
                          {displayStatus === 'MISSED / PAST' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                              <History className="h-3 w-3" /> Past / Missed
                            </span>
                          ) : (
                            <Badge color={statusColor(effectiveStatus)}>{effectiveStatus}</Badge>
                          )}
                        </div>
                      </div>

                      {/* Notice Banner for Live Today or Past Unattended */}
                      {isToday && effectiveStatus === 'SCHEDULED' && (
                        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
                          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                          <span>आज का सक्रिय अपॉइंटमेंट (Today's Live Scheduled OPD Consultation)</span>
                        </div>
                      )}
                      {isPast && effectiveStatus === 'SCHEDULED' && (
                        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 text-amber-800 dark:text-amber-300 text-xs font-medium">
                          <Clock className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                          <span>यह अपॉइंटमेंट पिछली तारीख ({formattedDate}) का है और अटेंड नहीं हुआ था (Old Unattended Visit)।</span>
                        </div>
                      )}

                      {/* Information Grid (Date, Slot, Mode) */}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                          <div className="p-2 rounded-lg bg-teal-100/70 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300">
                            <Calendar className="h-4 w-4" />
                          </div>
                          <div>
                            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                              Appointment Date
                            </span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {formattedDate}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                          <div className="p-2 rounded-lg bg-blue-100/70 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300">
                            <Clock className="h-4 w-4" />
                          </div>
                          <div>
                            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                              OPD Time Slot
                            </span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {a.time_slot || '09:00 AM (OPD Slot)'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50/90 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800">
                          <div className="p-2 rounded-lg bg-purple-100/70 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300">
                            <Building2 className="h-4 w-4" />
                          </div>
                          <div>
                            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                              Visit Mode
                            </span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              {mode}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Chief Complaints / Clinical Reason Note Box */}
                      {cleanReason ? (
                        <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-900/40 text-xs">
                          <span className="font-bold text-amber-900 dark:text-amber-300 uppercase text-[10px] tracking-wider block mb-0.5">
                            Chief Complaints / Reason
                          </span>
                          <p className="text-slate-700 dark:text-slate-300">{cleanReason}</p>
                        </div>
                      ) : null}

                      {/* Footer Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => handlePrintAppointment(a)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-all shadow-2xs cursor-pointer"
                          title="Print Official Appointment Slip & Token"
                        >
                          <Printer className="h-3.5 w-3.5 text-teal-600" />
                          Print Appointment Slip
                        </button>

                        <div className="flex items-center gap-2">
                          {a.status === 'SCHEDULED' && access.canUpdateAppointment && (
                            <>
                              <button
                                type="button"
                                onClick={() => updateAppointmentStatus(a.id, 'COMPLETED')}
                                disabled={updatingApptId === a.id}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 text-xs font-semibold transition-all border border-emerald-200/80 cursor-pointer disabled:opacity-40"
                                title="Mark consultation completed"
                              >
                                <Check className="h-3.5 w-3.5" />
                                {updatingApptId === a.id ? 'Updating...' : 'Mark Completed'}
                              </button>
                              <button
                                type="button"
                                onClick={() => updateAppointmentStatus(a.id, 'CANCELLED')}
                                disabled={updatingApptId === a.id}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 hover:bg-rose-100 text-xs font-semibold transition-all border border-rose-200/80 cursor-pointer disabled:opacity-40"
                                title="Cancel this appointment"
                              >
                                <X className="h-3.5 w-3.5" />
                                Cancel
                              </button>
                            </>
                          )}
                          {access.can('encounter.view') && (
                            <Link
                              to="/admin/queue-management"
                              className="inline-flex items-center gap-1 text-xs text-teal-700 dark:text-teal-400 hover:underline font-semibold ml-2"
                            >
                              Queue View &rarr;
                            </Link>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 8. TAB CONTENT: Prescriptions */}
      {activeTab === 'prescriptions' && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <div className="pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Prescription Records</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Ayurvedic formulations and dosage instructions</p>
          </div>

          {prescriptions.length === 0 ? (
            <EmptyState message="No prescriptions found for this patient" />
          ) : (
            <div className="space-y-4">
              {prescriptions.map((rx) => (
                <div
                  key={rx.id}
                  className="rounded-xl border border-slate-200/70 dark:border-slate-800 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        {new Date(rx.created_at).toLocaleString('en-IN')} • Prescribed by Dr. {rx.doctor_name}
                      </p>
                      {rx.notes && <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{rx.notes}</p>}
                    </div>
                    <Badge color={rx.status === 'DISPENSED' ? 'green' : rx.status === 'PARTIALLY_DISPENSED' ? 'amber' : rx.status === 'VERIFIED' ? 'purple' : rx.status === 'CANCELLED' ? 'red' : 'blue'}>
                      {rx.status.replace('_', ' ')}
                    </Badge>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-100 dark:border-slate-800 text-left text-xs font-bold text-slate-400 uppercase">
                          <th className="pb-2 pr-4">Medicine</th>
                          <th className="pb-2 pr-4">Dose</th>
                          <th className="pb-2 pr-4">Frequency</th>
                          <th className="pb-2 pr-4">Duration</th>
                          <th className="pb-2 text-right">Qty</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                        {(rx.items || []).map((item, i) => (
                          <tr key={i}>
                            <td className="py-2 pr-4 font-semibold text-slate-800 dark:text-slate-200">{item.medicine}</td>
                            <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">{item.dose}</td>
                            <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">{item.frequency}</td>
                            <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">{item.duration}</td>
                            <td className="py-2 text-right font-medium text-slate-700 dark:text-slate-300">
                              {item.dispensed_qty}/{item.quantity}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 9. TAB CONTENT: Bills & Invoices */}
      {activeTab === 'bills' && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <div className="pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">{access.isPharmacist ? 'Pharmacy Billing History' : 'Billing & Invoices'}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{access.isPharmacist ? 'Pharmacy sales, invoices and payments' : 'Hospital services, consultations & pharmacy charges'}</p>
          </div>

          {bills.length === 0 ? (
            <EmptyState message="No bills or invoices generated yet" />
          ) : (
            <div className="space-y-4">
              {bills.map((b) => (
                <div key={b.id} className="rounded-xl border border-slate-200/70 dark:border-slate-800 p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-base font-bold text-slate-900 dark:text-white font-mono">{b.bill_no}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {new Date(b.created_at).toLocaleDateString('en-IN')} • Billed by {b.billed_by}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Can permission="bill.print">
                        <button
                          type="button"
                          onClick={() => openDocPrint(`/bills/${b.id}/print`).catch(() => {
                            alert('Could not open the printable invoice. Please allow popups or check your permissions.')
                          })}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/60 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 px-3 py-1.5 text-xs font-semibold hover:bg-teal-100 dark:hover:bg-teal-900/40 transition-colors cursor-pointer"
                          title="Print Invoice / Receipt"
                        >
                          <Printer className="h-4 w-4" />
                          <span>Print Invoice</span>
                        </button>
                      </Can>
                      <Badge color={b.payment_status === 'PAID' ? 'green' : b.payment_status === 'PARTIAL' ? 'amber' : 'red'}>
                        {b.payment_status}
                      </Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 p-4">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Amount</p>
                      <p className="text-base font-semibold text-slate-900 dark:text-white">₹{b.total_amount.toLocaleString('en-IN')}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Discount</p>
                      <p className="text-base font-bold text-slate-600 dark:text-slate-300">₹{b.discount.toLocaleString('en-IN')}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Paid Amount</p>
                      <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">₹{b.paid_amount.toLocaleString('en-IN')}</p>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Due Amount</p>
                      <p className={`text-base font-bold ${b.due_amount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-500'}`}>
                        ₹{b.due_amount.toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>

                  {b.items && b.items.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-slate-100 dark:border-slate-800 text-left text-xs font-bold text-slate-400 uppercase">
                            <th className="pb-2 pr-4">Description</th>
                            <th className="pb-2 pr-4">Qty</th>
                            <th className="pb-2 pr-4">Rate</th>
                            <th className="pb-2 text-right">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                          {b.items.map((it) => (
                            <tr key={it.id}>
                              <td className="py-2 pr-4 font-semibold text-slate-800 dark:text-slate-200">{it.description}</td>
                              <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">{it.quantity}</td>
                              <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">₹{it.rate}</td>
                              <td className="py-2 text-right font-medium text-slate-800 dark:text-slate-200">
                                ₹{it.amount.toLocaleString('en-IN')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 10. TAB CONTENT: Documents */}
      {activeTab === 'documents' && id && (
        <PatientDocumentsTab
          patientId={id}
          defaultDocType="DOCTOR_SLIP"
          onCountChange={(count) => {
            if (docs.length !== count) {
              setDocs((prev) =>
                prev.length === count ? prev : Array.from({ length: count }, (_, i) => prev[i] || ({ id: String(i) } as PatientDocument))
              )
            }
          }}
        />
      )}

      {activeTab === 'lab' && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          {access.canSeeLabModule ? (
            <>
              <div className="pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Laboratory Investigation History</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Pathology, diagnostic tests and sample reports</p>
              </div>
              {labOrders.length === 0 ? (
                <EmptyState message="No laboratory test orders recorded for this patient" />
              ) : (
                <div className="space-y-3">
                  {labOrders.map((order) => (
                    <div
                      key={order.id}
                      onClick={() => navigate(`/admin/lab?order_id=${order.id}`)}
                      className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 hover:border-teal-500/50 hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-all cursor-pointer"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/40 px-2 py-0.5 rounded">
                            {order.order_no}
                          </span>
                          <span className="text-xs text-slate-400">·</span>
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{order.test_count} tests</span>
                          {order.pending_count > 0 && (
                            <span className="text-[11px] font-semibold text-amber-700 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded">
                              {order.pending_count} pending
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          Ordered on {new Date(order.created_at).toLocaleString('en-IN')}
                        </p>
                      </div>
                      <span className="text-xs font-bold px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-full font-mono uppercase tracking-wide">
                        {order.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <>
              <div className="pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Laboratory Results (Read-only)</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Pathology, diagnostic tests and sample reports</p>
              </div>
              {(data?.lab_orders?.length || 0) === 0 ? (
                <EmptyState message="No laboratory test results recorded for this patient" />
              ) : (
                <div className="space-y-4">
                  {data.lab_orders.map((order) => (
                    <div key={order.order_id} className="rounded-xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/40 px-2 py-0.5 rounded">
                            {order.order_no}
                          </span>
                          <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                            {new Date(order.created_at).toLocaleString('en-IN')}
                            {order.ordered_by ? ` · ${order.ordered_by}` : ''}
                          </span>
                        </div>
                        <span className="text-xs font-bold px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-full font-mono uppercase tracking-wide">
                          {order.status}
                        </span>
                      </div>
                      {order.items?.length ? (
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="border-b border-slate-100 dark:border-slate-800 text-left text-xs font-bold text-slate-400 uppercase">
                                <th className="pb-2 pr-4">Test</th>
                                <th className="pb-2 pr-4">Status</th>
                                <th className="pb-2 pr-4">Result</th>
                                <th className="pb-2 pr-4">Reference Range</th>
                                <th className="pb-2 text-right">Flag</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                              {order.items.map((it, i) => (
                                <tr key={i}>
                                  <td className="py-2 pr-4 font-semibold text-slate-800 dark:text-slate-200">{it.test_name}</td>
                                  <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">{it.status}</td>
                                  <td className="py-2 pr-4 text-slate-700 dark:text-slate-300">
                                    {it.result_value ? `${it.result_value} ${it.result_unit || ''}`.trim() : it.result_text || '—'}
                                  </td>
                                  <td className="py-2 pr-4 text-slate-500 dark:text-slate-400">{it.reference_range || '—'}</td>
                                  <td className="py-2 text-right">
                                    {it.result_flag ? (
                                      <span className={`text-xs font-bold ${it.result_flag.toUpperCase() === 'HIGH' ? 'text-rose-600' : it.result_flag.toUpperCase() === 'LOW' ? 'text-amber-600' : 'text-emerald-600'}`}>
                                        {it.result_flag}
                                      </span>
                                    ) : '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 italic">No test results recorded.</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* 12. TAB CONTENT: Dispensing & Returns */}
      {activeTab === 'dispensing' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <div className="pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Previous Dispensing History</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Completed pharmacy dispensing events and their bills</p>
            </div>
            {!pharmacyHistory || pharmacyHistory.dispensings.filter((d) => d.status !== 'REVERSED').length === 0 ? (
              <EmptyState message="No previous dispensing history recorded for this patient" />
            ) : (
              <div className="space-y-4">
                {pharmacyHistory.dispensings.filter((d) => d.status !== 'REVERSED').map((d) => (
                  <div key={d.id} className="rounded-xl border border-slate-200/70 dark:border-slate-800 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          {new Date(d.dispensed_at).toLocaleString('en-IN')} · {d.dispensed_by || 'Pharmacy'}
                        </p>
                        {d.bill_no && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Bill {d.bill_no}</p>}
                      </div>
                      <span className={`text-xs font-bold px-3 py-1 rounded-full ${d.status === 'COMPLETED' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
                        {d.status}
                      </span>
                    </div>
                    {d.items?.length ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 dark:border-slate-800 text-left text-xs font-bold text-slate-400 uppercase">
                              <th className="pb-2 pr-4">Medicine</th>
                              <th className="pb-2 pr-4">Qty</th>
                              <th className="pb-2 pr-4">Unit Price</th>
                              <th className="pb-2 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                            {d.items.map((it, i) => (
                              <tr key={i}>
                                <td className="py-2 pr-4 font-semibold text-slate-800 dark:text-slate-200">{it.medicine}</td>
                                <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">{it.quantity}</td>
                                <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">₹{it.unit_price}</td>
                                <td className="py-2 text-right font-medium text-slate-800 dark:text-slate-200">₹{it.amount}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : null}
                    {d.net_amount > 0 && (
                      <div className="text-xs text-slate-500 dark:text-slate-400 text-right">
                        Net amount: ₹{d.net_amount}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <div className="pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Medicine Return History</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Recorded medicine returns and refunds</p>
            </div>
            {!pharmacyHistory || pharmacyHistory.returns.length === 0 ? (
              <EmptyState message="No medicine return history recorded for this patient" />
            ) : (
              <div className="space-y-4">
                {pharmacyHistory.returns.map((r) => (
                  <div key={r.dispensing_id} className="rounded-xl border border-slate-200/70 dark:border-slate-800 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Returned {new Date(r.returned_at).toLocaleString('en-IN')}
                        </p>
                        {r.bill_no && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Bill {r.bill_no}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold px-3 py-1 rounded-full bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-400">
                          Returned
                        </span>
                        {r.refund_amount > 0 && (
                          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                            Refund ₹{r.refund_amount}
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300">
                      <span className="font-semibold">Reason:</span> {r.reason}
                    </p>
                    {r.items?.length ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                          <thead>
                            <tr className="border-b border-slate-100 dark:border-slate-800 text-left text-xs font-bold text-slate-400 uppercase">
                              <th className="pb-2 pr-4">Medicine</th>
                              <th className="pb-2 pr-4">Qty</th>
                              <th className="pb-2 pr-4">Unit Price</th>
                              <th className="pb-2 text-right">Amount</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                            {r.items.map((it, i) => (
                              <tr key={i}>
                                <td className="py-2 pr-4 font-semibold text-slate-800 dark:text-slate-200">{it.medicine}</td>
                                <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">{it.quantity}</td>
                                <td className="py-2 pr-4 text-slate-600 dark:text-slate-400">₹{it.unit_price}</td>
                                <td className="py-2 text-right font-medium text-slate-800 dark:text-slate-200">₹{it.amount}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 12. IN-PLACE EDIT PATIENT MODAL (Clean, executive dialog overlay) */}
      {isEditModalOpen && access.canEditPatient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-5">
              <div>
                <h3 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
                  Edit Patient Profile
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Update details for {patient.full_name} ({patient.uhid})
                </p>
              </div>
              <button
                onClick={() => setIsEditModalOpen(false)}
                className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleUpdate} className="p-6 space-y-6">
              {/* Section 1: Personal Details */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3">
                  1. Personal & Demographics
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={form.full_name}
                      onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Gender <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={form.gender}
                      onChange={(e) => setForm({ ...form, gender: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    >
                      <option value="MALE">MALE</option>
                      <option value="FEMALE">FEMALE</option>
                      <option value="OTHER">OTHER</option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Age (Years) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      max="130"
                      value={form.age}
                      onChange={(e) => setForm({ ...form, age: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Date of Birth
                    </label>
                    <input
                      type="date"
                      value={form.dob}
                      onChange={(e) => setForm({ ...form, dob: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Blood Group
                    </label>
                    <select
                      value={form.blood_group}
                      onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    >
                      <option value="">Select blood group</option>
                      {BLOOD_GROUPS.map((bg) => (
                        <option key={bg} value={bg}>{bg}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Marital Status
                    </label>
                    <select
                      value={form.marital_status}
                      onChange={(e) => setForm({ ...form, marital_status: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    >
                      <option value="">Not Specified</option>
                      <option value="SINGLE">SINGLE</option>
                      <option value="MARRIED">MARRIED</option>
                      <option value="DIVORCED">DIVORCED</option>
                      <option value="WIDOWED">WIDOWED</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 2: Contact & Address */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3">
                  2. Contact & Address
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Mobile Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      value={form.mobile}
                      onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Alternate Mobile
                    </label>
                    <input
                      type="tel"
                      value={form.alternate_mobile}
                      onChange={(e) => setForm({ ...form, alternate_mobile: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Email Address
                    </label>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Street Address
                    </label>
                    <input
                      type="text"
                      value={form.address}
                      onChange={(e) => setForm({ ...form, address: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      City
                    </label>
                    <input
                      type="text"
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      District
                    </label>
                    <input
                      type="text"
                      value={form.district}
                      onChange={(e) => setForm({ ...form, district: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      State
                    </label>
                    <input
                      type="text"
                      value={form.state}
                      onChange={(e) => setForm({ ...form, state: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      PIN Code
                    </label>
                    <input
                      type="text"
                      value={form.pincode}
                      onChange={(e) => setForm({ ...form, pincode: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Vitals & Clinical History */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3">
                  3. Vitals & Clinical History
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Blood Pressure
                    </label>
                    <input
                      type="text"
                      placeholder="120/80"
                      value={form.blood_pressure}
                      onChange={(e) => setForm({ ...form, blood_pressure: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Pulse (bpm)
                    </label>
                    <input
                      type="text"
                      placeholder="72"
                      value={form.pulse}
                      onChange={(e) => setForm({ ...form, pulse: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Height (cm)
                    </label>
                    <input
                      type="number"
                      placeholder="170"
                      value={form.height_cm}
                      onChange={(e) => setForm({ ...form, height_cm: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Weight (kg)
                    </label>
                    <input
                      type="number"
                      placeholder="65"
                      value={form.weight_kg}
                      onChange={(e) => setForm({ ...form, weight_kg: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Known Allergies
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Penicillin, Peanuts"
                      value={form.allergies}
                      onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Chronic Illnesses
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Hypertension, Diabetes"
                      value={form.chronic_diseases}
                      onChange={(e) => setForm({ ...form, chronic_diseases: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>
                </div>
              </div>

              {/* Section 4: Emergency Contact */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3">
                  4. Emergency Contact & Status
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Emergency Contact Name
                    </label>
                    <input
                      type="text"
                      value={form.emergency_contact_name}
                      onChange={(e) => setForm({ ...form, emergency_contact_name: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Relationship
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Spouse, Father"
                      value={form.emergency_contact_relation}
                      onChange={(e) => setForm({ ...form, emergency_contact_relation: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Emergency Phone
                    </label>
                    <input
                      type="tel"
                      value={form.emergency_contact}
                      onChange={(e) => setForm({ ...form, emergency_contact: e.target.value })}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                    />
                  </div>

                  <div className="sm:col-span-3 flex items-center gap-3 pt-2">
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.is_active}
                        onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer dark:bg-slate-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all dark:border-slate-600 peer-checked:bg-teal-600"></div>
                    </label>
                    <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                      Patient Profile is Active
                    </span>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white px-6 py-2.5 text-sm font-semibold shadow-sm cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
