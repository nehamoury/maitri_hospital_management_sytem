import { useCallback, useEffect, useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { Badge, EmptyState, Spinner } from '../../components/ui'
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
  Phone,
  Mail,
  MapPin,
  ArrowLeft,
  Copy,
  Check,
  X,
  Upload,
  AlertCircle
} from 'lucide-react'
import { printPatientSlip } from '../../lib/patientPrint'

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
}

interface Appointment {
  id: string
  doctor_name: string
  appointment_date: string
  token_number: number
  status: string
  reason: string
  created_at: string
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

const DOC_TYPES = ['REPORT', 'ID_PROOF', 'CONSENT', 'REFERRAL', 'DISCHARGE', 'OTHER']
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

type TabKey = 'personal' | 'timeline' | 'appointments' | 'prescriptions' | 'bills' | 'documents' | 'lab'

function InfoItem({
  label,
  value,
  className = '',
  isAlert = false,
}: {
  label: string
  value?: string | number | null
  className?: string
  isAlert?: boolean
}) {
  const v = value === undefined || value === null || value === '' ? '—' : value
  return (
    <div className={`flex flex-col ${className}`}>
      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">{label}</dt>
      <dd
        className={`mt-1 text-sm font-medium ${
          isAlert && v !== '—'
            ? 'text-rose-600 dark:text-rose-400 font-semibold'
            : 'text-slate-800 dark:text-slate-200'
        }`}
      >
        {v}
      </dd>
    </div>
  )
}

export default function PatientDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState<Timeline | null>(null)
  const [patient, setPatient] = useState<PatientRecord | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [activeTab, setActiveTab] = useState<TabKey>('personal')
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [prescriptions, setPrescriptions] = useState<PrescriptionBadge[]>([])
  const [bills, setBills] = useState<Bill[]>([])
  const [docs, setDocs] = useState<PatientDocument[]>([])
  const [labOrders, setLabOrders] = useState<any[]>([])
  const [docError, setDocError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [selFile, setSelFile] = useState<File | null>(null)
  const [docType, setDocType] = useState('REPORT')
  const [docNotes, setDocNotes] = useState('')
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

  const loadData = useCallback(() => {
    setLoading(true)
    setError('')
    Promise.all([
      api.get<{ data: Timeline }>(`/patients/${id}/timeline`).catch(() => ({
        data: {
          data: {
            patient_id: '',
            uhid: '',
            patient_name: '',
            gender: '',
            age: 0,
            mobile: '',
            encounters: [],
            treatment_plans: [],
            admissions: [],
          },
        },
      })),
      api.get<{ data: PatientRecord }>(`/patients/${id}`),
      api.get<{ data: Appointment[] }>(`/appointments?patient_id=${id}`).catch(() => ({ data: { data: [] } })),
      api.get<{ data: PrescriptionBadge[] }>(`/prescriptions?patient_id=${id}`).catch(() => ({ data: { data: [] } })),
      api.get<{ data: Bill[] }>(`/bills?patient_id=${id}`).catch(() => ({ data: { data: [] } })),
      api.get<{ data: PatientDocument[] }>(`/patients/${id}/documents`).catch(() => ({ data: { data: [] } })),
      api.get<{ data: any[] }>(`/patients/${id}/lab-orders`).catch(() => ({ data: { data: [] } })),
    ])
      .then(([tl, pat, appts, rx, bls, dcs, labs]) => {
        setData(tl.data.data)
        const p = pat.data.data
        setPatient(p)
        setAppointments(appts.data.data || [])
        setPrescriptions(rx.data.data || [])
        setBills(bls.data.data || [])
        setDocs(dcs.data.data || [])
        setLabOrders(labs.data.data || [])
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
      })
      .catch((err) => setError(errorMessage(err, 'Failed to load patient profile')))
      .finally(() => setLoading(false))
  }, [id])

  useEffect(() => {
    loadData()
  }, [loadData])

  const uploadDoc = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selFile) return
    setUploading(true)
    setDocError('')
    try {
      const fd = new FormData()
      fd.append('file', selFile)
      fd.append('doc_type', docType)
      if (docNotes.trim()) fd.append('notes', docNotes.trim())
      const res = await api.post<{ data: PatientDocument }>(`/patients/${id}/documents`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setDocs((d) => [res.data.data, ...d])
      setSelFile(null)
      setDocNotes('')
      setDocType('REPORT')
    } catch (err) {
      setDocError(errorMessage(err, 'Upload failed'))
    } finally {
      setUploading(false)
    }
  }

  const downloadDoc = async (doc: PatientDocument) => {
    setDocError('')
    try {
      const res = await api.get(`/patients/${id}/documents/${doc.id}`, { responseType: 'blob' })
      const url = URL.createObjectURL(res.data as Blob)
      const a = document.createElement('a')
      a.href = url
      a.download = doc.file_name
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      setDocError(errorMessage(err, 'Download failed'))
    }
  }

  const deleteDoc = async (doc: PatientDocument) => {
    if (!window.confirm(`Delete "${doc.file_name}"?`)) return
    setDocError('')
    try {
      await api.delete(`/patients/${id}/documents/${doc.id}`)
      setDocs((d) => d.filter((x) => x.id !== doc.id))
    } catch (err) {
      setDocError(errorMessage(err, 'Delete failed'))
    }
  }

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.put(`/patients/${id}`, {
        ...form,
        age: Number(form.age) || 0,
        height_cm: form.height_cm ? Number(form.height_cm) : undefined,
        weight_kg: form.weight_kg ? Number(form.weight_kg) : undefined,
      })
      setIsEditModalOpen(false)
      loadData()
    } catch (err) {
      setError(errorMessage(err, 'Failed to update patient details'))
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

  if (error && !patient) return <EmptyState message={error} />
  if (loading || !data || !patient) return <Spinner label="Loading patient profile..." />

  const statusColor = (s: string) =>
    s === 'COMPLETED' ? 'green' : s === 'CANCELLED' ? 'red' : s === 'IN_CONSULTATION' ? 'blue' : 'amber'

  const TABS: { key: TabKey; label: string; icon: any; count?: number }[] = [
    { key: 'personal', label: 'Personal Profile', icon: User },
    { key: 'timeline', label: 'Care Timeline', icon: Clock, count: data?.encounters?.length || 0 },
    { key: 'appointments', label: 'Appointments', icon: Calendar, count: appointments.length },
    { key: 'prescriptions', label: 'Prescriptions', icon: Pill, count: prescriptions.length },
    { key: 'bills', label: 'Billing & Invoices', icon: Receipt, count: bills.length },
    { key: 'documents', label: 'Documents', icon: FileText, count: docs.length },
    { key: 'lab', label: 'Lab Orders', icon: FlaskConical, count: labOrders.length },
  ]

  return (
    <div className="space-y-4">
      {/* 1. Header Bar (Matched exactly to User Screenshot) */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200/80 dark:border-slate-800 pb-3.5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>
            {patient.full_name}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
            <span className="font-mono font-medium text-slate-700 dark:text-slate-300">{patient.uhid}</span>
            <span>•</span>
            <span className="uppercase font-medium">{patient.gender || 'OTHER'}</span>
            <span>•</span>
            <span>Age {patient.age || 0}</span>
            {patient.blood_group && (
              <>
                <span>•</span>
                <span className="font-semibold text-rose-600 dark:text-rose-400">Blood {patient.blood_group}</span>
              </>
            )}
            <span
              className={`ml-1 inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${
                patient.is_active
                  ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-950/40 dark:text-emerald-400'
                  : 'bg-slate-100 text-slate-600 ring-1 ring-slate-300 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              {patient.is_active ? 'Active' : 'Inactive'}
            </span>
          </div>
        </div>

        {/* Action Buttons Row */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          <button
            onClick={() => navigate('/admin/patients')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white px-3 py-1.5 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to List
          </button>

          <button
            onClick={() => printPatientSlip(patient)}
            className="inline-flex items-center gap-2 rounded-full border border-teal-200 dark:border-teal-800 bg-white dark:bg-slate-800 px-3.5 py-1.5 text-sm font-semibold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 shadow-xs transition-all cursor-pointer"
            title="Print Official Patient OPD Slip"
          >
            <Printer className="h-4 w-4" />
            Print Slip
          </button>

          <Can permission="patient.update">
            <button
              onClick={() => setIsEditModalOpen(true)}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-1.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60 shadow-xs transition-all cursor-pointer"
            >
              <Edit3 className="h-4 w-4 text-slate-500" />
              Edit Profile
            </button>
          </Can>

          <Can permission="patient.delete">
            <button
              onClick={handleDelete}
              className="inline-flex items-center gap-2 rounded-full bg-red-600 hover:bg-red-700 text-white px-4 py-1.5 text-sm font-semibold shadow-xs hover:shadow transition-all cursor-pointer"
            >
              Delete Patient
            </button>
          </Can>

          <Can permission="appointment.create">
            <Link to={`/admin/appointments?patient_id=${patient.id}&patient_name=${encodeURIComponent(patient.full_name)}`}>
              <button className="inline-flex items-center gap-2 rounded-full bg-teal-700 hover:bg-teal-800 text-white px-4 py-1.5 text-sm font-semibold shadow-xs hover:shadow transition-all cursor-pointer">
                + Book Appointment
              </button>
            </Link>
          </Can>
        </div>
      </div>

      {/* 2. Patient Identity / Overview Bento Bar (Ultra-Compact) */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="relative shrink-0">
              {patient.photo_url ? (
                <img
                  src={patient.photo_url}
                  alt={patient.full_name}
                  className="h-12 w-12 rounded-xl object-cover ring-2 ring-teal-500/20"
                />
              ) : (
                <div className="grid h-12 w-12 place-items-center rounded-xl bg-gradient-to-br from-teal-600 to-emerald-600 text-lg font-bold text-white shadow-xs">
                  {patient.full_name?.charAt(0)?.toUpperCase() || 'P'}
                </div>
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50 px-2 py-0.5 rounded-md border border-teal-200/60 dark:border-teal-800/60 inline-flex items-center gap-1">
                  {patient.uhid}
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(patient.uhid)
                      setCopiedUHID(true)
                      setTimeout(() => setCopiedUHID(false), 2000)
                    }}
                    className="text-teal-600 hover:text-teal-800 dark:text-teal-400 cursor-pointer"
                    title="Copy UHID"
                  >
                    {copiedUHID ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  </button>
                </span>
                <span className="text-xs text-slate-400">
                  Reg: {new Date(patient.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </span>
                <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-semibold uppercase text-slate-600 dark:text-slate-300">
                  {patient.registration_type}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-y-1 gap-x-4 text-xs font-medium text-slate-600 dark:text-slate-400">
                {patient.mobile && (
                  <span className="flex items-center gap-1">
                    <Phone className="h-3 w-3 text-teal-600 dark:text-teal-400" />
                    {patient.mobile}
                  </span>
                )}
                {patient.email && (
                  <span className="flex items-center gap-1">
                    <Mail className="h-3 w-3 text-blue-600 dark:text-blue-400" />
                    {patient.email}
                  </span>
                )}
                {(patient.city || patient.state) && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-amber-600 dark:text-amber-400" />
                    {[patient.city, patient.district, patient.state].filter(Boolean).join(', ')}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-6 border-t lg:border-t-0 lg:border-l border-slate-100 dark:border-slate-800 pt-2 lg:pt-0 lg:pl-6">
            <div className="text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Encounters</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">{data?.encounters?.length || 0}</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Appointments</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">{appointments.length}</p>
            </div>
            <div className="text-center">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Bills</p>
              <p className="text-sm font-bold text-slate-900 dark:text-white">{bills.length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Compact Cliniva Vitals KPI Cards (Low-profile, space-saving tiles) */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {/* Blood Pressure */}
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
            <Heart className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block leading-tight">
              Blood Pressure
            </span>
            <span className="mt-0.5 text-sm font-bold text-slate-800 dark:text-slate-100 block truncate">
              {patient.blood_pressure || '—'}
            </span>
          </div>
        </div>

        {/* Pulse */}
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
            <Activity className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block leading-tight">
              Pulse
            </span>
            <span className="mt-0.5 text-sm font-bold text-slate-800 dark:text-slate-100 block truncate">
              {patient.pulse ? `${patient.pulse} bpm` : '—'}
            </span>
          </div>
        </div>

        {/* Weight */}
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
            <Scale className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block leading-tight">
              Weight
            </span>
            <span className="mt-0.5 text-sm font-bold text-slate-800 dark:text-slate-100 block truncate">
              {patient.weight_kg ? `${patient.weight_kg} kg` : '—'}
            </span>
          </div>
        </div>

        {/* Height */}
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-600 dark:text-purple-400">
            <Ruler className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block leading-tight">
              Height
            </span>
            <span className="mt-0.5 text-sm font-bold text-slate-800 dark:text-slate-100 block truncate">
              {patient.height_cm ? `${patient.height_cm} cm` : '—'}
            </span>
          </div>
        </div>

        {/* Allergies */}
        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-all col-span-2 sm:col-span-1">
          <div
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${
              patient.allergies
                ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400'
                : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
            }`}
          >
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 block leading-tight">
              Allergies
            </span>
            <span
              className={`mt-0.5 text-sm font-bold block truncate ${
                patient.allergies ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-100'
              }`}
              title={patient.allergies || 'None'}
            >
              {patient.allergies || 'None'}
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 4. Tab Navigation Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-sm scrollbar-none">
        {TABS.map((t) => {
          const Icon = t.icon
          const isActive = activeTab === t.key
          return (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'bg-teal-700 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
              <span>{t.label}</span>
              {t.count !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    isActive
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

      {/* 5. TAB CONTENT: Personal Profile (BENTO GRID - Eliminating redundant duplicate cards) */}
      {activeTab === 'personal' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1: Personal & Demographic Information */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-400">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Personal & Demographics</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Core identification & background</p>
                </div>
              </div>
              <Badge color="slate">{patient.uhid}</Badge>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-4">
              <InfoItem label="Full Name" value={patient.full_name} />
              <InfoItem label="Gender" value={patient.gender} />
              <InfoItem label="Age" value={patient.age ? `${patient.age} Years` : '—'} />
              <InfoItem
                label="Date of Birth"
                value={
                  patient.dob
                    ? new Date(patient.dob).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })
                    : '—'
                }
              />
              <InfoItem label="Blood Group" value={patient.blood_group ? `Group ${patient.blood_group}` : '—'} />
              <InfoItem label="Marital Status" value={patient.marital_status} />
              <InfoItem label="Occupation" value={patient.occupation} />
              <InfoItem label="Registration Type" value={patient.registration_type} />
            </dl>
          </div>

          {/* Card 2: Contact & Residential Details */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Contact & Address</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Communication lines & location</p>
                </div>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-4">
              <InfoItem label="Primary Mobile" value={patient.mobile} />
              <InfoItem label="Alternate Mobile" value={patient.alternate_mobile} />
              <InfoItem label="Email Address" value={patient.email} className="sm:col-span-2" />
              <InfoItem label="Street Address" value={patient.address} className="sm:col-span-2" />
              <InfoItem label="City" value={patient.city} />
              <InfoItem label="District" value={patient.district} />
              <InfoItem label="State" value={patient.state} />
              <InfoItem label="PIN Code" value={patient.pincode} />
            </dl>
          </div>

          {/* Card 3: Emergency Contact Details */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400">
                  <Phone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Emergency Contact</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Next of kin or guardian</p>
                </div>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-y-5 gap-x-4">
              <InfoItem label="Contact Person Name" value={patient.emergency_contact_name} />
              <InfoItem label="Relationship" value={patient.emergency_contact_relation} />
              <InfoItem label="Emergency Phone" value={patient.emergency_contact} />
              <InfoItem label="Contact Address" value={patient.emergency_contact_address} />
            </dl>
          </div>

          {/* Card 4: Clinical History & Ayurvedic Notes */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-400">
                  <ShieldAlert className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Ayurvedic History & Alerts</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Allergies & clinical observations</p>
                </div>
              </div>
            </div>

            <dl className="space-y-4">
              <InfoItem label="Known Allergies" value={patient.allergies} isAlert={!!patient.allergies} />
              <InfoItem label="Chronic Diseases / Medical History" value={patient.chronic_diseases} />
              <InfoItem label="Current Medication" value={patient.current_medication} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <InfoItem label="Referred By" value={patient.referred_by} />
                <InfoItem label="Remarks / Registration Notes" value={patient.remarks} />
              </div>
            </dl>
          </div>
        </div>
      )}

      {/* 6. TAB CONTENT: Timeline */}
      {activeTab === 'timeline' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Care Timeline & Encounters</h2>
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {data.encounters?.length || 0} visits recorded
            </span>
          </div>

          {!data.encounters || data.encounters.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-8">
              <EmptyState message="No encounters recorded yet for this patient" />
            </div>
          ) : (
            <div className="space-y-5">
              {data.encounters.map((enc) => (
                <div
                  key={enc.encounter_id}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-4 border-b border-slate-100 dark:border-slate-800 gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">
                        {enc.department_name} • Dr. {enc.doctor_name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {new Date(enc.visit_date).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}{' '}
                        • Token #{enc.token_number} • {enc.visit_type}
                      </p>
                    </div>
                    <Badge color={statusColor(enc.status)}>{enc.status}</Badge>
                  </div>

                  <div className="space-y-4">
                    {/* Diagnoses */}
                    <div>
                      <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Diagnoses</p>
                      {!enc.diagnoses || enc.diagnoses.length === 0 ? (
                        <p className="text-sm text-slate-500 italic">None recorded</p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {enc.diagnoses.map((d) => (
                            <span
                              key={d.id}
                              className="rounded-lg bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/60 px-3 py-1 text-xs font-semibold"
                            >
                              {d.diagnosis_type}: {d.diagnosis}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Consultations */}
                    {(enc.consultations || []).map((c) => (
                      <div
                        key={c.consultation_id}
                        className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-4 space-y-2"
                      >
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Consultation Note • {new Date(c.created_at).toLocaleString('en-IN')}
                        </p>
                        {c.chief_complaints && (
                          <p className="text-sm text-slate-700 dark:text-slate-300">
                            <span className="font-semibold text-slate-900 dark:text-white">Complaints:</span>{' '}
                            {c.chief_complaints}
                          </p>
                        )}
                        {c.treatment_plan && (
                          <p className="text-sm text-slate-700 dark:text-slate-300">
                            <span className="font-semibold text-slate-900 dark:text-white">Plan:</span> {c.treatment_plan}
                          </p>
                        )}
                        {c.clinical_notes && (
                          <p className="text-sm text-slate-700 dark:text-slate-300">
                            <span className="font-semibold text-slate-900 dark:text-white">Notes:</span> {c.clinical_notes}
                          </p>
                        )}
                      </div>
                    ))}

                    {/* Prescriptions */}
                    {(enc.prescriptions || []).map((rx) => (
                      <div
                        key={rx.prescription_id}
                        className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
                      >
                        <div className="flex items-center justify-between mb-3">
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Prescription • {new Date(rx.created_at).toLocaleString('en-IN')}
                          </p>
                          <Badge
                            color={
                              rx.status === 'DISPENSED'
                                ? 'green'
                                : rx.status === 'PARTIALLY_DISPENSED'
                                ? 'amber'
                                : 'blue'
                            }
                          >
                            {rx.status}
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
                </div>
              ))}
            </div>
          )}

          {/* Treatment Plans */}
          {data.treatment_plans && data.treatment_plans.length > 0 && (
            <div className="mt-8 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Ayurvedic Treatment Plans</h2>
              <div className="space-y-4">
                {data.treatment_plans.map((plan) => (
                  <div
                    key={plan.plan_id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-4 border-b border-slate-100 dark:border-slate-800 gap-2">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {plan.procedure_name} ({plan.procedure_category})
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {plan.plan_no} • Dr. {plan.doctor_name} •{' '}
                          {new Date(plan.start_date).toLocaleDateString('en-IN')}
                          {plan.end_date ? ` → ${new Date(plan.end_date).toLocaleDateString('en-IN')}` : ''}
                        </p>
                      </div>
                      <Badge color={plan.status === 'COMPLETED' ? 'green' : plan.status === 'CANCELLED' ? 'red' : 'blue'}>
                        {plan.status}
                      </Badge>
                    </div>

                    <div className="space-y-3">
                      {plan.indication && (
                        <p className="text-sm text-slate-700 dark:text-slate-300">
                          <span className="font-semibold text-slate-900 dark:text-white">Indication:</span> {plan.indication}
                        </p>
                      )}
                      <p className="text-sm text-slate-600 dark:text-slate-400">
                        {plan.planned_sessions} sessions • {plan.frequency}{' '}
                        {plan.therapist_name && <>• Therapist: {plan.therapist_name}</>}
                        {plan.approved_by && <>• Approved by: {plan.approved_by}</>}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* IPD Admissions */}
          {data.admissions && data.admissions.length > 0 && (
            <div className="mt-8 space-y-4">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">IPD Inpatient Admissions</h2>
              <div className="space-y-4">
                {data.admissions.map((adm) => (
                  <div
                    key={adm.admission_id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-4 border-b border-slate-100 dark:border-slate-800 gap-2">
                      <div>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {adm.admission_no} • {adm.department_name} • Dr. {adm.doctor_name}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Admitted {new Date(adm.admission_date).toLocaleDateString('en-IN')}
                          {adm.discharged_at ? ` → Discharged ${new Date(adm.discharged_at).toLocaleDateString('en-IN')}` : ''}
                          {adm.bed_no && adm.ward_name ? ` • Bed ${adm.bed_no}, ${adm.ward_name}` : ''}
                        </p>
                      </div>
                      <Badge
                        color={
                          adm.status === 'ADMITTED'
                            ? 'green'
                            : adm.status === 'DISCHARGED'
                            ? 'slate'
                            : 'red'
                        }
                      >
                        {adm.status}
                      </Badge>
                    </div>

                    <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                      {adm.reason && (
                        <p>
                          <span className="font-semibold text-slate-900 dark:text-white">Reason:</span> {adm.reason}
                        </p>
                      )}
                      {adm.diagnosis && (
                        <p>
                          <span className="font-semibold text-slate-900 dark:text-white">Admission Diagnosis:</span>{' '}
                          {adm.diagnosis}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7. TAB CONTENT: Appointments */}
      {activeTab === 'appointments' && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <div className="flex items-center justify-between pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Patient Appointments</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Scheduled OPD consultations and visits</p>
            </div>
            <Can permission="appointment.create">
              <Link to={`/admin/appointments?patient_id=${patient.id}&patient_name=${encodeURIComponent(patient.full_name)}`}>
                <button className="rounded-full bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 text-xs font-semibold shadow-sm cursor-pointer">
                  + New Appointment
                </button>
              </Link>
            </Can>
          </div>

          {appointments.length === 0 ? (
            <EmptyState message="No appointments scheduled for this patient" />
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {appointments.map((a) => (
                <div key={a.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Dr. {a.doctor_name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {new Date(a.appointment_date).toLocaleDateString('en-IN', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}{' '}
                      • Token #{a.token_number}
                    </p>
                    {a.reason && <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{a.reason}</p>}
                  </div>
                  <Badge color={statusColor(a.status)}>{a.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 8. TAB CONTENT: Prescriptions */}
      {activeTab === 'prescriptions' && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <div className="pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Prescription Records</h2>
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
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        {new Date(rx.created_at).toLocaleString('en-IN')} • Prescribed by Dr. {rx.doctor_name}
                      </p>
                      {rx.notes && <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{rx.notes}</p>}
                    </div>
                    <Badge color={rx.status === 'DISPENSED' ? 'green' : rx.status === 'PARTIALLY_DISPENSED' ? 'amber' : 'blue'}>
                      {rx.status}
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
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Billing & Invoices</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">Hospital services, consultations & pharmacy charges</p>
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
                    <Badge color={b.payment_status === 'PAID' ? 'green' : b.payment_status === 'PARTIAL' ? 'amber' : 'red'}>
                      {b.payment_status}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 p-4">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Total Amount</p>
                      <p className="text-base font-bold text-slate-900 dark:text-white">₹{b.total_amount.toLocaleString('en-IN')}</p>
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
      {activeTab === 'documents' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <div className="pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">Upload New Document</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Reports, ID cards, diagnostic scans and consent forms</p>
            </div>

            {docError && (
              <div className="mb-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 p-3 text-sm text-rose-700">
                {docError}
              </div>
            )}

            <Can permission="patient.update">
              <form onSubmit={uploadDoc} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      File (JPG, PNG, PDF max 10MB) *
                    </label>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={(e) => setSelFile(e.target.files?.[0] ?? null)}
                      required
                      className="w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 cursor-pointer"
                    />
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Document Type
                    </label>
                    <select
                      value={docType}
                      onChange={(e) => setDocType(e.target.value)}
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-slate-900 dark:text-white"
                    >
                      {DOC_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                      Notes (Optional)
                    </label>
                    <input
                      type="text"
                      value={docNotes}
                      onChange={(e) => setDocNotes(e.target.value)}
                      placeholder="e.g. Chest X-Ray report"
                      className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={uploading || !selFile}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white px-5 py-2 text-sm font-semibold shadow-sm cursor-pointer"
                >
                  <Upload className="h-4 w-4" />
                  {uploading ? 'Uploading...' : 'Upload Document'}
                </button>
              </form>
            </Can>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 dark:text-white mb-4">Patient Document Library</h2>
            {docs.length === 0 ? (
              <EmptyState message="No documents uploaded yet for this patient" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 text-left text-xs font-bold text-slate-400 uppercase">
                      <th className="pb-3 pr-4">File Name</th>
                      <th className="pb-3 pr-4">Type</th>
                      <th className="pb-3 pr-4">Size</th>
                      <th className="pb-3 pr-4">Uploaded By</th>
                      <th className="pb-3 pr-4">Date</th>
                      <th className="pb-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                    {docs.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                        <td className="py-3 pr-4">
                          <button
                            onClick={() => downloadDoc(d)}
                            className="font-semibold text-teal-700 dark:text-teal-400 hover:underline text-left cursor-pointer"
                          >
                            {d.file_name}
                          </button>
                          {d.notes && <div className="text-xs text-slate-400 mt-0.5">{d.notes}</div>}
                        </td>
                        <td className="py-3 pr-4">
                          <Badge color={d.doc_type === 'REPORT' ? 'blue' : d.doc_type === 'ID_PROOF' ? 'amber' : 'slate'}>
                            {d.doc_type}
                          </Badge>
                        </td>
                        <td className="py-3 pr-4 text-slate-500">{(d.file_size / 1024).toFixed(1)} KB</td>
                        <td className="py-3 pr-4 text-slate-500">{d.uploaded_by}</td>
                        <td className="py-3 pr-4 text-slate-500">{new Date(d.created_at).toLocaleDateString('en-IN')}</td>
                        <td className="py-3 text-right">
                          <Can permission="patient.update">
                            <button
                              onClick={() => deleteDoc(d)}
                              className="text-xs font-semibold text-red-500 hover:text-red-700 hover:underline cursor-pointer"
                            >
                              Delete
                            </button>
                          </Can>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 11. TAB CONTENT: Lab Orders */}
      {activeTab === 'lab' && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <div className="pb-4 mb-5 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Laboratory Investigation History</h2>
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
        </div>
      )}

      {/* 12. IN-PLACE EDIT PATIENT MODAL (Clean, executive dialog overlay) */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="relative max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-6 py-5">
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>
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
                <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3">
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
                <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3">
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
                <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3">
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
                <h4 className="text-xs font-bold uppercase tracking-wider text-teal-800 dark:text-teal-400 mb-3">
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
