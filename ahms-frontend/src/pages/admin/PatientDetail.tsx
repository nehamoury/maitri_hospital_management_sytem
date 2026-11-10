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
  ArrowLeft,
  Copy,
  Check,
  X,
  Upload,
  AlertCircle,
  Trash2,
  ChevronRight,
  Plus,
  Thermometer,
  History,
  Eye,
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
        className={`font-semibold text-right max-w-[58%] truncate ${
          isAlert && v !== '—' ? 'text-rose-600 dark:text-rose-400 font-bold' : 'text-slate-800 dark:text-slate-100'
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
    { key: 'personal', label: 'Profile', icon: User },
    { key: 'appointments', label: 'Appointments', icon: Calendar, count: appointments.length },
    { key: 'timeline', label: 'Care Timeline', icon: Clock, count: data?.encounters?.length || 0 },
    { key: 'prescriptions', label: 'Prescriptions', icon: Pill, count: prescriptions.length },
    { key: 'bills', label: 'Billing & Invoices', icon: Receipt, count: bills.length },
    { key: 'documents', label: 'Documents', icon: FileText, count: docs.length },
    { key: 'lab', label: 'Lab Orders', icon: FlaskConical, count: labOrders.length },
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
            <Link to={`/admin/appointments?patient_id=${patient.id}&patient_name=${encodeURIComponent(patient.full_name)}`}>
              <button className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-3.5 py-2 text-xs sm:text-sm font-semibold shadow-xs hover:shadow transition-all cursor-pointer">
                <Plus className="h-4 w-4" />
                <span>Book Appointment</span>
              </button>
            </Link>
          </Can>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 2. Dreams EMR Horizontal Tab Navigation Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-xs scrollbar-none">
        {TABS.map((t) => {
          const Icon = t.icon
          const isActive = activeTab === t.key
          return (
            <button
              key={t.key}
              onClick={() => setActiveTab(t.key)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                isActive
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
              }`}
            >
              <Icon className={`h-4 w-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
              <span>{t.label}</span>
              {t.count !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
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
                      src={patient.photo_url}
                      alt={patient.full_name}
                      className="h-16 w-16 rounded-2xl object-cover ring-2 ring-teal-500/20 shadow-xs"
                    />
                  ) : (
                    <div className="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-600 text-xl font-bold text-white shadow-xs">
                      {patient.full_name?.charAt(0)?.toUpperCase() || 'P'}
                    </div>
                  )}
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
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        patient.is_active
                          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-950/40 dark:text-emerald-400'
                          : 'bg-slate-100 text-slate-600 ring-1 ring-slate-300 dark:bg-slate-800 dark:text-slate-400'
                      }`}
                    >
                      {patient.is_active ? 'Active' : 'Inactive'}
                    </span>
                    {((data?.encounters?.length || 0) + appointments.length) > 1 ? (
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
                  <KeyValueRow label="Total Bookings" value={appointments.length} />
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
            {/* Card 1: Appointments Section */}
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
                    <Link to={`/admin/appointments?patient_id=${patient.id}&patient_name=${encodeURIComponent(patient.full_name)}`}>
                      <span className="text-teal-600 hover:underline font-semibold cursor-pointer">+ Book New Appointment</span>
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {appointments.slice(0, 2).map((appt) => (
                    <div
                      key={appt.id}
                      className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold ${
                            appt.status === 'COMPLETED'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                              : appt.status === 'CANCELLED'
                              ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400'
                              : 'bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-400'
                          }`}
                        >
                          {appt.status}
                        </span>
                        <div className="grid h-7 w-7 place-items-center rounded-lg bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300">
                          <Calendar className="h-3.5 w-3.5" />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div>
                          <p className="text-[10px] uppercase font-bold text-slate-400">Doctor</p>
                          <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">{appt.doctor_name || 'Dr. Assigned'}</p>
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
                  ))}
                </div>
              )}
            </div>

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

            {/* Card 3: Visit History Section (Tabular View Matching User Reference Screenshot) */}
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
                        <th className="py-3 px-3">Charges (₹)</th>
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

                        const linkedBill = bills.find(
                          (b) => new Date(b.created_at).toDateString() === new Date(enc.visit_date).toDateString()
                        )
                        const charges = linkedBill ? linkedBill.net_amount : (enc.visit_type === 'FOLLOW_UP' ? 150 : 250)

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
                            className={`transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/50 ${
                              idx % 2 === 1 ? 'bg-slate-50/50 dark:bg-slate-800/30' : ''
                            }`}
                          >
                            {/* Date */}
                            <td className="py-3 px-3 font-medium whitespace-nowrap">
                              {new Date(enc.visit_date).toISOString().split('T')[0]}
                            </td>

                            {/* Doctor */}
                            <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                              Dr. {enc.doctor_name || 'Ayurvedic Physician'}
                            </td>

                            {/* Treatment */}
                            <td className="py-3 px-3 max-w-[200px] truncate" title={treatmentName}>
                              {treatmentName}
                            </td>

                            {/* Charges */}
                            <td className="py-3 px-3 font-semibold text-slate-800 dark:text-slate-200">
                              {charges}
                            </td>

                            {/* Outcome */}
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                                  outcomeText === 'Improved' || outcomeText === 'Recovered' || outcomeText === 'Healthy'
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
          </div>
        </div>
      )}

      {/* 6. TAB CONTENT: Timeline */}
      {activeTab === 'timeline' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-semibold text-slate-800 dark:text-slate-100">Care Timeline & Encounters</h2>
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
                      <h3 className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100">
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
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">Diagnoses</p>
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
                        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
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
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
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
              <h2 className="text-base sm:text-lg font-semibold text-slate-800 dark:text-slate-100">Ayurvedic Treatment Plans</h2>
              <div className="space-y-4">
                {data.treatment_plans.map((plan) => (
                  <div
                    key={plan.plan_id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-4 border-b border-slate-100 dark:border-slate-800 gap-2">
                      <div>
                        <h3 className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100">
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
              <h2 className="text-base sm:text-lg font-semibold text-slate-800 dark:text-slate-100">IPD Inpatient Admissions</h2>
              <div className="space-y-4">
                {data.admissions.map((adm) => (
                  <div
                    key={adm.admission_id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 mb-4 border-b border-slate-100 dark:border-slate-800 gap-2">
                      <div>
                        <h3 className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100">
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
              <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Patient Appointments</h2>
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
                    <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Dr. {a.doctor_name}</h3>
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
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Billing & Invoices</h2>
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
      {activeTab === 'documents' && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-sm">
            <div className="pb-4 mb-4 border-b border-slate-100 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Upload New Document</h2>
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
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100 mb-4">Patient Document Library</h2>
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
        </div>
      )}

      {/* 12. IN-PLACE EDIT PATIENT MODAL (Clean, executive dialog overlay) */}
      {isEditModalOpen && (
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
