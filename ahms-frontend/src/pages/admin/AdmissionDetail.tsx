import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { api, errorMessage, dietApi, openDocPrint } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, CardHeader, Badge, EmptyState, Spinner, Button, Input, Select, Field, Textarea } from '../../components/ui'
import { toast } from 'sonner'
import {
  X,
  User,
  Bed,
  BedDouble,
  Activity,
  Pill,
  UtensilsCrossed,
  ArrowRightLeft,
  LogOut,
  Printer,
  AlertCircle,
  Heart,
  Stethoscope,
  ArrowLeft,
  Building2,
  Plus,
  Clock,
  Calendar,
  FileSpreadsheet,
} from 'lucide-react'
import { PrescribeDietModal } from './diet/components/PrescribeDietModal'
import { DietChart } from './diet/components/DietChart'
import { printAdmissionSlip, printDischargeSlip } from '../../lib/patientPrint'

interface BedInfo {
  id: string
  ward_id: string
  ward_name?: string
  bed_no: string
  bed_type: string
  status: string
}

interface Note {
  id: string
  note_type: string
  notes: string
  shift: string
  treatment?: string
  advice?: string
  vitals: Record<string, string | number>
  recorded_by: string
  recorded_at?: string
  created_at: string
}

interface VitalsFormState {
  bp_systolic: string
  bp_diastolic: string
  pulse: string
  temp: string
  respiratory_rate: string
  spo2: string
  blood_sugar: string
  urine: string
  stool: string
  weight: string
  height: string
}

interface Order {
  id: string
  order_type: string
  description: string
  frequency: string
  quantity: string
  notes: string
  status: string
  ordered_by: string
  created_at: string
}

interface DietOrder {
  id: string
  diet_type: string
  schedule: string
  instructions: string
  status: string
  ordered_by: string
  created_at: string
}

interface BedHistory {
  id: string
  bed_no: string
  ward_name: string
  from_date: string
  to_date?: string
  reason: string
  changed_by: string
}

interface Discharge {
  discharge_type: string
  discharge_time?: string
  final_diagnosis: string
  treatment_given: string
  procedures_done: string
  medicines_at_discharge: string
  follow_up_instructions: string
  follow_up_date?: string
  summary: string
  discharge_notes: string
}

interface Admission {
  id: string
  admission_no: string
  patient_id: string
  uhid: string
  patient_name: string
  gender: string
  age: string
  department_name: string
  doctor_name: string
  bed_id?: string
  bed_no?: string
  bed_type?: string
  ward_name?: string
  admission_type: string
  admission_date: string
  admission_time: string
  reason: string
  diagnosis: string
  notes: string
  expected_discharge_date?: string
  status: string
  admitted_by: string
  discharged_at?: string
  discharged_by?: string
  progress_notes: Note[]
  orders: Order[]
  diet_orders: DietOrder[]
  bed_history: BedHistory[]
  discharge?: Discharge
  created_at: string
}

const NOTE_TYPES = ['ADMISSION_ASSESSMENT', 'DOCTOR_ROUND', 'NURSE_NOTE', 'VITAL', 'PROGRESS']
const ORDER_TYPES = ['MEDICINE', 'TREATMENT', 'INVESTIGATION', 'OTHER']
const ORDER_STATUSES = ['ORDERED', 'IN_PROGRESS', 'COMPLETED', 'HELD', 'CANCELLED']
const SHIFTS = ['MORNING', 'EVENING', 'NIGHT']
const DISCHARGE_TYPES = ['CURED', 'IMPROVED', 'REFERRED', 'DISCHARGED', 'LAMA', 'ABSCOND', 'EXPIRED']

const statusColor = (s: string) =>
  s === 'ADMITTED' ? 'green' : s === 'DISCHARGED' ? 'slate' : s === 'TRANSFERRED' ? 'blue' : s === 'CANCELLED' ? 'red' : 'amber'

const noteColor = (t: string) =>
  t === 'DOCTOR_ROUND' ? 'blue' : t === 'ADMISSION_ASSESSMENT' ? 'purple' : t === 'VITAL' ? 'amber' : 'slate'

const orderStatusColor = (s: string) =>
  s === 'COMPLETED' ? 'green' : s === 'CANCELLED' ? 'red' : s === 'HELD' ? 'amber' : 'blue'

export default function AdmissionDetail() {
  const { id } = useParams()
  const [adm, setAdm] = useState<Admission | null>(null)
  const [beds, setBeds] = useState<BedInfo[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [activeTab, setActiveTab] = useState<'chart' | 'orders' | 'diet' | 'bed' | 'discharge'>('chart')

  const [showNoteForm, setShowNoteForm] = useState(false)
  const [showOrderForm, setShowOrderForm] = useState(false)
  const [showDietForm, setShowDietForm] = useState(false)

  const emptyVitals: VitalsFormState = {
    bp_systolic: '',
    bp_diastolic: '',
    pulse: '',
    temp: '',
    respiratory_rate: '',
    spo2: '',
    blood_sugar: '',
    urine: '',
    stool: '',
    weight: '',
    height: '',
  }

  const [noteForm, setNoteForm] = useState({
    note_type: 'PROGRESS',
    notes: '',
    shift: 'MORNING',
    treatment: '',
    advice: '',
    recorded_at: '',
    vitals: { ...emptyVitals },
  })

  const [orderForm, setOrderForm] = useState({
    order_type: 'MEDICINE',
    description: '',
    frequency: '',
    quantity: '',
    notes: '',
  })

  const [dietForm, setDietForm] = useState({
    diet_type: '',
    schedule: '',
    instructions: '',
    status: 'ORDERED',
  })

  const [transferForm, setTransferForm] = useState({ bed_id: '', reason: '' })

  const [dischargeForm, setDischargeForm] = useState({
    discharge_type: 'CURED',
    discharge_date: new Date().toISOString().slice(0, 10),
    discharge_time: '',
    final_diagnosis: '',
    treatment_given: '',
    procedures_done: '',
    medicines_at_discharge: '',
    follow_up_instructions: '',
    follow_up_date: '',
    summary: '',
    discharge_notes: '',
  })

  const [dietPlans, setDietPlans] = useState<any[]>([])
  const [showPrescribe, setShowPrescribe] = useState(false)
  const [editPlan, setEditPlan] = useState<any>(null)
  const [renewPlan, setRenewPlan] = useState<any>(null)
  const [renewEndDate, setRenewEndDate] = useState('')
  const [cancelPlan, setCancelPlan] = useState<any>(null)
  const [cancelPlanReason, setCancelPlanReason] = useState('')
  const [renewing, setRenewing] = useState(false)
  const [cancellingPlan, setCancellingPlan] = useState(false)

  const load = useCallback(() => {
    if (!id) return
    api
      .get<{ data: Admission }>(`/admissions/${id}`)
      .then((res) => {
        setAdm(res.data.data)
        dietApi
          .listDietPlans(id)
          .then((r) => {
            if (r.data.success) setDietPlans(r.data.data)
          })
          .catch(() => { })
      })
      .catch((err) => setError(errorMessage(err, 'Failed to load admission')))
  }, [id])

  useEffect(() => {
    load()
    api
      .get<{ data: BedInfo[] }>('/beds')
      .then((res) => setBeds(res.data.data))
      .catch(() => { })
  }, [load])

  const availableBeds = beds.filter((b) => b.status === 'AVAILABLE' && b.id !== adm?.bed_id)

  const collectVitals = (): Record<string, string> => {
    const out: Record<string, string> = {}
    const src = noteForm.vitals as VitalsFormState
    for (const key of Object.keys(emptyVitals) as (keyof VitalsFormState)[]) {
      const value = (src[key] ?? '').toString().trim()
      if (value !== '') out[key] = value
    }
    return out
  }

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const recordedAt = noteForm.recorded_at ? noteForm.recorded_at.replace(/T(\d{2}):(\d{2})$/, '$1:$2:00Z') : undefined
      await api.post(`/admissions/${id}/notes`, {
        note_type: noteForm.note_type,
        notes: noteForm.notes,
        shift: noteForm.shift,
        treatment: noteForm.treatment,
        advice: noteForm.advice,
        recorded_at: recordedAt,
        vitals: collectVitals(),
      })
      setShowNoteForm(false)
      setNoteForm({
        note_type: 'PROGRESS',
        notes: '',
        shift: 'MORNING',
        treatment: '',
        advice: '',
        recorded_at: '',
        vitals: { ...emptyVitals },
      })
      toast.success('Clinical note added')
      load()
    } catch (err) {
      setError(err instanceof Error ? err.message : errorMessage(err, 'Failed to add note'))
    } finally {
      setLoading(false)
    }
  }

  const addOrder = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      await api.post(`/admissions/${id}/orders`, orderForm)
      setShowOrderForm(false)
      setOrderForm({ order_type: 'MEDICINE', description: '', frequency: '', quantity: '', notes: '' })
      toast.success('Order added')
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to add order'))
    } finally {
      setLoading(false)
    }
  }

  const updateOrderStatus = async (oid: string, status: string) => {
    setError('')
    try {
      await api.put(`/admissions/${id}/orders/${oid}/status`, { status })
      toast.success(`Order marked as ${status}`)
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to update order'))
    }
  }

  const addDiet = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      await api.post(`/admissions/${id}/diet`, dietForm)
      setShowDietForm(false)
      setDietForm({ diet_type: '', schedule: '', instructions: '', status: 'ORDERED' })
      toast.success('Diet instruction added')
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to add diet order'))
    } finally {
      setLoading(false)
    }
  }

  const openRenew = (plan: any) => {
    setRenewPlan(plan)
    setRenewEndDate(plan.end_date?.slice(0, 10) ?? new Date().toISOString().split('T')[0])
  }

  const handleRenew = async () => {
    if (!renewPlan) return
    if (!renewEndDate) {
      setError('End date is required')
      return
    }
    setRenewing(true)
    setError('')
    try {
      await dietApi.renewDietPlan(renewPlan.id, renewEndDate)
      setRenewPlan(null)
      toast.success('Diet plan renewed')
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to renew diet plan'))
    } finally {
      setRenewing(false)
    }
  }

  const openCancelPlan = (plan: any) => {
    setCancelPlan(plan)
    setCancelPlanReason('')
  }

  const handleCancelPlan = async () => {
    if (!cancelPlan) return
    setCancellingPlan(true)
    setError('')
    try {
      await dietApi.cancelDietPlan(cancelPlan.id, cancelPlanReason.trim() || undefined)
      setCancelPlan(null)
      toast.success('Diet plan cancelled')
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to cancel diet plan'))
    } finally {
      setCancellingPlan(false)
    }
  }

  const transferBed = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      await api.post(`/admissions/${id}/transfer`, transferForm)
      setTransferForm({ bed_id: '', reason: '' })
      toast.success('Bed transferred successfully')
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to transfer bed'))
    } finally {
      setLoading(false)
    }
  }

  const discharge = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      await api.post(`/admissions/${id}/discharge`, {
        ...dischargeForm,
        discharge_time: dischargeForm.discharge_time || undefined,
        follow_up_date: dischargeForm.follow_up_date || undefined,
      })
      toast.success('Patient discharged successfully')
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to discharge patient'))
    } finally {
      setLoading(false)
    }
  }

  const cancelAdmission = async () => {
    if (!window.confirm('Cancel this admission? The bed will be released.')) return
    setError('')
    try {
      await api.put(`/admissions/${id}`, { status: 'CANCELLED' })
      toast.success('Admission cancelled')
      load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to cancel admission'))
    }
  }

  // Derive latest vitals snapshot
  const latestVitalNote = useMemo(() => {
    if (!adm?.progress_notes) return null
    const withVitals = adm.progress_notes.filter((n) => n.vitals && Object.keys(n.vitals).length > 0)
    if (withVitals.length === 0) return null
    return withVitals.sort(
      (a, b) => new Date(b.recorded_at || b.created_at).getTime() - new Date(a.recorded_at || a.created_at).getTime()
    )[0]
  }, [adm])

  const latestVitals = (latestVitalNote?.vitals || {}) as Record<string, string | number>

  if (!adm) {
    return <Spinner label="Loading admission..." />
  }

  const isActive = adm.status === 'ADMITTED' || adm.status === 'TRANSFERRED'
  const initials = (adm.patient_name || 'PT')
    .split(' ')
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()

  const cleanDoctorName = (name?: string) => {
    if (!name) return ''
    const trimmed = name.replace(/^(Dr\.?\s*)+/i, '').trim()
    return trimmed ? `Dr. ${trimmed}` : 'Medical Officer'
  }

  return (
    <div className="space-y-6">
      {/* ── TOP HERO BANNER: Clean, unified, single-glance patient & admission profile ── */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {/* Navigation & Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/admin/admissions"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <ArrowLeft size={13} className="text-slate-500" /> Back to Admissions
            </Link>
            <span className="font-mono text-xs font-bold text-slate-600 bg-slate-200/70 dark:bg-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-md">
              {adm.admission_no}
            </span>
            <Badge color={statusColor(adm.status)}>{adm.status}</Badge>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/admin/patients/${adm.patient_id}`}>
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/90 px-3 py-1.5 text-xs font-semibold text-blue-700 shadow-2xs transition hover:bg-blue-100 hover:border-blue-300 active:scale-95 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300"
              >
                <User size={13} className="text-blue-600 dark:text-blue-400" /> View Patient
              </button>
            </Link>
            {isActive && (
              <>
                <Can permission="admission.update">
                  <button
                    type="button"
                    onClick={() => setActiveTab('bed')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 bg-purple-50/90 px-3 py-1.5 text-xs font-semibold text-purple-700 shadow-2xs transition hover:bg-purple-100 hover:border-purple-300 active:scale-95 dark:border-purple-800/80 dark:bg-purple-950/60 dark:text-purple-300"
                  >
                    <Bed size={13} className="text-purple-600 dark:text-purple-400" /> Transfer Bed
                  </button>
                </Can>
                <Can permission="diet.order">
                  <button
                    type="button"
                    onClick={() => setShowPrescribe(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-1.5 text-xs font-semibold text-amber-800 shadow-2xs transition hover:bg-amber-100 hover:border-amber-300 active:scale-95 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300"
                  >
                    <UtensilsCrossed size={13} className="text-amber-600 dark:text-amber-400" /> + Diet Plan
                  </button>
                </Can>
                <Can permission="admission.discharge">
                  <button
                    type="button"
                    onClick={() => setActiveTab('discharge')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-2xs transition active:scale-95 dark:bg-rose-600 dark:hover:bg-rose-500"
                  >
                    <LogOut size={13} /> Discharge
                  </button>
                </Can>
                <Can permission="admission.update">
                  <button
                    type="button"
                    onClick={cancelAdmission}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-500 shadow-2xs transition hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-rose-400"
                  >
                    Cancel
                  </button>
                </Can>
              </>
            )}

            {/* Quick Print Color-Coded Slip Buttons */}
            <div className="flex items-center gap-1.5 border-l border-slate-200 pl-2.5 dark:border-slate-700">
              <button
                type="button"
                title="Print Admission Confirmation Slip"
                onClick={() => openDocPrint(`/admissions/${id}/admission-slip`).catch(() => { })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/90 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 shadow-2xs transition hover:bg-amber-100 hover:border-amber-400 active:scale-95 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-200"
              >
                <Printer size={13} className="text-amber-600 dark:text-amber-400" /> Admission Slip
              </button>
              <button
                type="button"
                title="Print Indoor Case File"
                onClick={() => printAdmissionSlip(adm)}
                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-teal-500/80 bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-900 shadow-2xs transition hover:bg-teal-100 hover:border-teal-600 active:scale-95 dark:border-teal-500 dark:bg-teal-950/70 dark:text-teal-200"
              >
                <Printer size={13} className="text-teal-700 dark:text-teal-300" /> Case File
              </button>
              <button
                type="button"
                title="Print Vital Chart"
                onClick={() => openDocPrint(`/admissions/${id}/vital-chart`).catch(() => { })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-800 shadow-2xs transition hover:bg-sky-100 hover:border-sky-400 active:scale-95 dark:border-sky-800 dark:bg-sky-950/50 dark:text-sky-300"
              >
                <Activity size={13} className="text-sky-600 dark:text-sky-400" /> Vitals
              </button>
              {adm.discharge && (
                <button
                  type="button"
                  title="Print Discharge Slip"
                  onClick={() => printDischargeSlip(adm)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800 shadow-2xs transition hover:bg-emerald-100 hover:border-emerald-400 active:scale-95 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200"
                >
                  <Printer size={13} className="text-emerald-600 dark:text-emerald-400" /> Discharge Slip
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Patient Core Identity & Current Bed Header */}
        <div className="p-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-start gap-4">
              <div
                className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl font-bold text-xl shadow-sm ${adm.gender?.toUpperCase() === 'FEMALE'
                    ? 'bg-rose-50 text-rose-700 ring-2 ring-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:ring-rose-800'
                    : 'bg-teal-50 text-teal-700 ring-2 ring-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:ring-teal-800'
                  }`}
              >
                {initials}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl md:text-2xl font-semibold text-slate-800 dark:text-slate-100">
                    {adm.patient_name}
                  </h1>
                  <span className="rounded-full bg-slate-100 px-3 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {adm.gender} {adm.age ? `• ${adm.age} yrs` : ''}
                  </span>
                  <span className="rounded-full bg-teal-50 px-3 py-0.5 text-xs font-mono font-semibold text-teal-800 border border-teal-200/60 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800">
                    UHID: {adm.uhid}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                    <Building2 size={14} className="text-slate-400" />
                    {adm.department_name || 'General Inpatient'}
                  </span>
                  {adm.doctor_name && (
                    <span className="inline-flex items-center gap-1 font-medium text-slate-700 dark:text-slate-300">
                      <Stethoscope size={14} className="text-teal-600" />
                      {cleanDoctorName(adm.doctor_name)}
                    </span>
                  )}
                  {adm.admitted_by && (
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <User size={13} className="text-slate-400" />
                      Admitted by: {adm.admitted_by}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Current / Released Bed Highlight Box */}
            <div
              className={
                isActive
                  ? 'rounded-xl border border-teal-200/80 bg-gradient-to-br from-teal-50/80 to-emerald-50/40 p-4 shadow-sm dark:border-teal-800/50 dark:from-teal-950/30 dark:to-emerald-950/20'
                  : 'rounded-xl border border-slate-200 bg-slate-50/80 p-4 shadow-xs dark:border-slate-700 dark:bg-slate-800/60'
              }
            >
              <div className="flex items-center gap-3.5">
                <div
                  className={
                    isActive
                      ? 'rounded-xl bg-teal-600 p-2.5 text-white shadow-sm'
                      : 'rounded-xl bg-slate-500 p-2.5 text-white shadow-xs'
                  }
                >
                  <BedDouble size={22} />
                </div>
                <div>
                  <p
                    className={
                      isActive
                        ? 'text-[10px] font-bold uppercase tracking-wider text-teal-800 dark:text-teal-300'
                        : 'text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400'
                    }
                  >
                    {isActive ? 'Allocated Inpatient Bed' : 'Last Bed (Released)'}
                  </p>
                  <p className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {adm.bed_no ? `Bed ${adm.bed_no}` : 'No Bed Assigned'}
                    {adm.ward_name ? ` • ${adm.ward_name}` : ''}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {isActive
                      ? `${adm.bed_type ? `${adm.bed_type} Bed` : 'Standard Ward'}${adm.status === 'TRANSFERRED' ? ' • Transferred' : ''}`
                      : adm.status === 'DISCHARGED'
                        ? 'Bed released upon discharge'
                        : 'Bed released (admission closed)'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Integrated 4-Column Key Metrics Bar (Replaces 4 bloated separate cards) */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="rounded-xl bg-slate-50/80 p-3 border border-slate-100 dark:bg-slate-800/50 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Admission Date & Time</p>
              <p className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Calendar size={13} className="text-teal-600" />
                {new Date(adm.admission_date).toLocaleDateString()}
                {adm.admission_time ? ` (${adm.admission_time})` : ''}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50/80 p-3 border border-slate-100 dark:bg-slate-800/50 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Admission Type</p>
              <div className="mt-1">
                <span
                  className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-bold ${adm.admission_type === 'EMERGENCY'
                      ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                      : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                    }`}
                >
                  {adm.admission_type || 'NORMAL'}
                </span>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50/80 p-3 border border-slate-100 dark:bg-slate-800/50 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Primary Diagnosis</p>
              <p className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-200 truncate" title={adm.diagnosis || '—'}>
                {adm.diagnosis || 'Under Evaluation'}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50/80 p-3 border border-slate-100 dark:bg-slate-800/50 dark:border-slate-800">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {adm.status === 'DISCHARGED' ? 'Discharged On' : adm.status === 'CANCELLED' ? 'Closed Status' : 'Expected Discharge'}
              </p>
              <p className="mt-1 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Clock size={13} className="text-slate-400" />
                {adm.status === 'DISCHARGED'
                  ? (adm.discharged_at ? new Date(adm.discharged_at).toLocaleDateString() : 'Discharged')
                  : adm.status === 'CANCELLED'
                    ? 'Admission Cancelled'
                    : (adm.expected_discharge_date ? new Date(adm.expected_discharge_date).toLocaleDateString() : 'To be planned')}
              </p>
            </div>
          </div>

          {!isActive && (
            <div className="mt-3.5 flex items-center gap-2 rounded-xl bg-slate-100 px-4 py-2.5 text-xs font-medium text-slate-700 border border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700">
              <AlertCircle size={15} className="shrink-0 text-slate-500" />
              <span>
                This IPD admission is closed (<strong>{adm.status}</strong>). Patient chart, orders, diet regimens, and bed history are read-only.
              </span>
            </div>
          )}

          {/* Integrated Admission Reason & Clinical Notes Banner */}
          {(adm.reason || adm.notes) && (
            <div className="mt-3.5 flex flex-wrap items-center gap-3 rounded-xl bg-amber-50/80 px-4 py-2.5 text-xs text-amber-900 border border-amber-200/60 dark:bg-amber-950/20 dark:text-amber-300 dark:border-amber-900/40">
              <AlertCircle size={15} className="shrink-0 text-amber-600" />
              {adm.reason && (
                <span>
                  <strong>Reason for Admission:</strong> {adm.reason}
                </span>
              )}
              {adm.reason && adm.notes && <span className="text-amber-400">•</span>}
              {adm.notes && (
                <span>
                  <strong>Notes:</strong> {adm.notes}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {error && <div className="rounded-xl bg-red-50 p-4 text-sm font-medium text-red-700 border border-red-200">{error}</div>}

      {/* ── CLEAN TABBED NAVIGATION: Organizes all modules cleanly without horizontal overflow ── */}
      <div className="flex items-center gap-1 sm:gap-1.5 overflow-x-auto rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5 shadow-2xs scrollbar-none">
        <button
          onClick={() => setActiveTab('chart')}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'chart'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
            }`}
        >
          <Activity size={15} />
          <span>Chart &amp; Vitals</span>
          <span
            className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
              activeTab === 'chart'
                ? 'bg-teal-800 text-teal-100'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {adm.progress_notes.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('orders')}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'orders'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
            }`}
        >
          <Pill size={15} />
          <span>Orders</span>
          <span
            className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
              activeTab === 'orders'
                ? 'bg-teal-800 text-teal-100'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            {adm.orders.length}
          </span>
        </button>

        <button
          onClick={() => setActiveTab('diet')}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'diet'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
            }`}
        >
          <UtensilsCrossed size={15} />
          <span>Diet &amp; Pathya</span>
          {isActive && dietPlans.some((p) => p.is_active) && (
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" title="Active Diet Plan Prescribed" />
          )}
        </button>

        <button
          onClick={() => setActiveTab('bed')}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'bed'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
            }`}
        >
          <Bed size={15} />
          <span>Bed &amp; Ward</span>
          {adm.bed_history.length > 0 && (
            <span
              className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                activeTab === 'bed'
                  ? 'bg-teal-800 text-teal-100'
                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              {adm.bed_history.length}
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab('discharge')}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-xs font-semibold transition-all cursor-pointer ${
            activeTab === 'discharge'
              ? 'bg-teal-700 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
            }`}
        >
          <LogOut size={15} />
          <span>Discharge</span>
          {adm.status === 'DISCHARGED' && (
            <span
              className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                activeTab === 'discharge'
                  ? 'bg-emerald-800 text-emerald-100'
                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
              }`}
            >
              Done
            </span>
          )}
        </button>
      </div>

      {/* ── TAB CONTENT 1: CLINICAL CHART & VITALS ── */}
      {activeTab === 'chart' && (
        <div className="space-y-6">
          {/* Latest Vitals At-a-Glance Snapshot Strip */}
          {Object.keys(latestVitals).length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex items-center justify-between">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Heart size={14} className="text-red-500" /> Latest Recorded Vitals Snapshot
                </p>
                {latestVitalNote?.recorded_at && (
                  <span className="text-[11px] text-slate-400">
                    Recorded {new Date(latestVitalNote.recorded_at).toLocaleString()}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
                <div className="rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Blood Pressure</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {latestVitals.bp_systolic && latestVitals.bp_diastolic
                      ? `${latestVitals.bp_systolic}/${latestVitals.bp_diastolic} mmHg`
                      : latestVitals.bp || '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Pulse</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {latestVitals.pulse ? `${latestVitals.pulse} bpm` : '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Temp</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {latestVitals.temp || latestVitals.temperature ? `${latestVitals.temp || latestVitals.temperature} °F` : '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-400">SpO₂</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {latestVitals.spo2 ? `${latestVitals.spo2} %` : '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Blood Sugar</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {latestVitals.blood_sugar ? `${latestVitals.blood_sugar} mg/dL` : '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <p className="text-[10px] font-bold uppercase text-slate-400">Weight</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {latestVitals.weight ? `${latestVitals.weight} kg` : '—'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Clinical Chart Card */}
          <Card>
            <CardHeader
              title="Clinical Chart & Progress Notes"
              subtitle="Progress notes, doctor rounds, nursing observations and daily vitals"
              action={
                <div className="flex flex-wrap items-center gap-2">
                  {isActive && (
                    <Can permission="note.create">
                      <Button variant="primary" onClick={() => setShowNoteForm((v) => !v)}>
                        <Plus size={14} className="mr-1" /> {showNoteForm ? 'Close Form' : 'Add Note / Round'}
                      </Button>
                    </Can>
                  )}
                  {adm.status === 'ADMITTED' && (
                    <Can permission="admission.view">
                      <Button variant="secondary" onClick={() => printAdmissionSlip(adm)}>
                        Print Case File
                      </Button>
                      <Button variant="secondary" onClick={() => openDocPrint(`/admissions/${id}/vital-chart`).catch(() => { })}>
                        Print Vital Chart
                      </Button>
                      <Button variant="secondary" onClick={() => openDocPrint(`/admissions/${id}/progress-slip`).catch(() => { })}>
                        Print Progress
                      </Button>
                    </Can>
                  )}
                </div>
              }
            />

            {showNoteForm && (
              <form onSubmit={addNote} className="grid gap-4 border-b border-border bg-slate-50/40 p-5 sm:grid-cols-2 dark:bg-slate-800/30">
                <Field label="Note Type *">
                  <Select value={noteForm.note_type} onChange={(e) => setNoteForm({ ...noteForm, note_type: e.target.value })}>
                    {NOTE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Shift">
                  <Select value={noteForm.shift} onChange={(e) => setNoteForm({ ...noteForm, shift: e.target.value })}>
                    {SHIFTS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Notes / Clinical Observations">
                    <Textarea
                      value={noteForm.notes}
                      onChange={(e) => setNoteForm({ ...noteForm, notes: e.target.value })}
                      rows={3}
                      placeholder="Clinical findings, treatment response, observations, symptoms..."
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label="Treatment Given">
                    <Input
                      value={noteForm.treatment}
                      onChange={(e) => setNoteForm({ ...noteForm, treatment: e.target.value })}
                      placeholder="e.g. Kati Basti 45 min, Panchakarma internal decoctions..."
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label="Doctor Advice / Instructions">
                    <Input
                      value={noteForm.advice}
                      onChange={(e) => setNoteForm({ ...noteForm, advice: e.target.value })}
                      placeholder="e.g. Complete bed rest, light warm diet, monitor BP 4-hourly..."
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label="Recorded Date & Time">
                    <Input
                      type="datetime-local"
                      value={noteForm.recorded_at}
                      onChange={(e) => setNoteForm({ ...noteForm, recorded_at: e.target.value })}
                    />
                  </Field>
                </div>

                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-800">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Vitals Recorded During This Round (Optional)
                  </p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <Field label="BP Systolic">
                      <Input
                        value={noteForm.vitals.bp_systolic}
                        onChange={(e) => setNoteForm({ ...noteForm, vitals: { ...noteForm.vitals, bp_systolic: e.target.value } })}
                        placeholder="120"
                      />
                    </Field>
                    <Field label="BP Diastolic">
                      <Input
                        value={noteForm.vitals.bp_diastolic}
                        onChange={(e) => setNoteForm({ ...noteForm, vitals: { ...noteForm.vitals, bp_diastolic: e.target.value } })}
                        placeholder="80"
                      />
                    </Field>
                    <Field label="Pulse (bpm)">
                      <Input
                        value={noteForm.vitals.pulse}
                        onChange={(e) => setNoteForm({ ...noteForm, vitals: { ...noteForm.vitals, pulse: e.target.value } })}
                        placeholder="72"
                      />
                    </Field>
                    <Field label="Temp (°F)">
                      <Input
                        value={noteForm.vitals.temp}
                        onChange={(e) => setNoteForm({ ...noteForm, vitals: { ...noteForm.vitals, temp: e.target.value } })}
                        placeholder="98.6"
                      />
                    </Field>
                    <Field label="Respiratory Rate">
                      <Input
                        value={noteForm.vitals.respiratory_rate}
                        onChange={(e) =>
                          setNoteForm({ ...noteForm, vitals: { ...noteForm.vitals, respiratory_rate: e.target.value } })
                        }
                        placeholder="18"
                      />
                    </Field>
                    <Field label="SpO₂ (%)">
                      <Input
                        value={noteForm.vitals.spo2}
                        onChange={(e) => setNoteForm({ ...noteForm, vitals: { ...noteForm.vitals, spo2: e.target.value } })}
                        placeholder="98"
                      />
                    </Field>
                    <Field label="Blood Sugar (mg/dL)">
                      <Input
                        value={noteForm.vitals.blood_sugar}
                        onChange={(e) =>
                          setNoteForm({ ...noteForm, vitals: { ...noteForm.vitals, blood_sugar: e.target.value } })
                        }
                        placeholder="94"
                      />
                    </Field>
                    <Field label="Urine">
                      <Input
                        value={noteForm.vitals.urine}
                        onChange={(e) => setNoteForm({ ...noteForm, vitals: { ...noteForm.vitals, urine: e.target.value } })}
                        placeholder="Normal / Adequate"
                      />
                    </Field>
                    <Field label="Stool">
                      <Input
                        value={noteForm.vitals.stool}
                        onChange={(e) => setNoteForm({ ...noteForm, vitals: { ...noteForm.vitals, stool: e.target.value } })}
                        placeholder="Normal"
                      />
                    </Field>
                    <Field label="Weight (kg)">
                      <Input
                        value={noteForm.vitals.weight}
                        onChange={(e) => setNoteForm({ ...noteForm, vitals: { ...noteForm.vitals, weight: e.target.value } })}
                        placeholder="68"
                      />
                    </Field>
                    <Field label="Height (cm)">
                      <Input
                        value={noteForm.vitals.height}
                        onChange={(e) => setNoteForm({ ...noteForm, vitals: { ...noteForm.vitals, height: e.target.value } })}
                        placeholder="172"
                      />
                    </Field>
                  </div>
                </div>

                <div className="sm:col-span-2 flex gap-3 pt-2">
                  <Button type="submit" disabled={loading}>
                    {loading ? 'Saving Note...' : 'Save Clinical Note'}
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setShowNoteForm(false)}>
                    Cancel
                  </Button>
                </div>
              </form>
            )}

            {/* Vitals History Table if any vital notes exist */}
            {adm.progress_notes.some((n) => n.note_type === 'VITAL' || (n.vitals && Object.keys(n.vitals).length > 0)) && (
              <div className="border-b border-border p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <FileSpreadsheet size={15} className="text-teal-600" /> Vitals History Chart
                  </h3>
                  <Button
                    variant="secondary"
                    className="px-2.5 py-1 text-xs"
                    onClick={() => openDocPrint(`/admissions/${id}/vital-chart`).catch(() => { })}
                  >
                    <Printer size={13} className="mr-1" /> Print Vital Chart
                  </Button>
                </div>
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                      <tr>
                        <th className="px-3.5 py-2.5 font-bold">Date & Time</th>
                        <th className="px-3.5 py-2.5 font-bold">B.P. (mmHg)</th>
                        <th className="px-3.5 py-2.5 font-bold">Pulse</th>
                        <th className="px-3.5 py-2.5 font-bold">Temp (°F)</th>
                        <th className="px-3.5 py-2.5 font-bold">SpO₂</th>
                        <th className="px-3.5 py-2.5 font-bold">Sugar</th>
                        <th className="px-3.5 py-2.5 font-bold">Urine / Stool</th>
                        <th className="px-3.5 py-2.5 font-bold">Recorded By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {[...adm.progress_notes]
                        .filter((n) => n.vitals && Object.keys(n.vitals).length > 0)
                        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                        .map((n) => (
                          <tr key={n.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40">
                            <td className="px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300 font-medium">
                              {new Date(n.recorded_at || n.created_at).toLocaleDateString()}{' '}
                              <span className="text-slate-400">
                                {new Date(n.recorded_at || n.created_at).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </td>
                            <td className="px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                              {n.vitals?.bp_systolic && n.vitals?.bp_diastolic
                                ? `${n.vitals.bp_systolic}/${n.vitals.bp_diastolic}`
                                : n.vitals?.bp ?? '—'}
                            </td>
                            <td className="px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {n.vitals?.pulse ?? '—'}
                            </td>
                            <td className="px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {n.vitals?.temp ?? n.vitals?.temperature ?? '—'}
                            </td>
                            <td className="px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                              {n.vitals?.spo2 ? `${n.vitals.spo2}%` : '—'}
                            </td>
                            <td className="px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                              {n.vitals?.blood_sugar ?? '—'}
                            </td>
                            <td className="px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                              {[n.vitals?.urine, n.vitals?.stool].filter(Boolean).join(' / ') || '—'}
                            </td>
                            <td className="px-3.5 py-2.5 text-xs text-slate-500">
                              {n.recorded_by || 'Staff'}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Progress Notes Timeline */}
            <div className="p-5">
              <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                Doctor Rounds & Clinical Notes ({adm.progress_notes.length})
              </h3>
              {adm.progress_notes.length === 0 ? (
                <EmptyState message="No clinical notes recorded yet. Click '+ Add Note / Round' to enter progress notes." />
              ) : (
                <div className="space-y-3.5">
                  {[...adm.progress_notes]
                    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
                    .map((n) => (
                      <div
                        key={n.id}
                        className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-xs transition-shadow hover:shadow-sm dark:border-slate-800 dark:bg-slate-800/40"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5 dark:border-slate-800">
                          <div className="flex items-center gap-2">
                            <Badge color={noteColor(n.note_type)}>{n.note_type.replace(/_/g, ' ')}</Badge>
                            {n.shift && (
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                                {n.shift} Shift
                              </span>
                            )}
                          </div>
                          <span className="text-xs text-slate-400">
                            {n.recorded_at
                              ? new Date(n.recorded_at).toLocaleString()
                              : new Date(n.created_at).toLocaleString()}
                          </span>
                        </div>

                        {n.notes && <p className="mt-2.5 text-sm text-slate-700 dark:text-slate-300">{n.notes}</p>}

                        {n.treatment && (
                          <div className="mt-2 text-xs text-slate-700 dark:text-slate-300">
                            <span className="font-bold text-slate-900 dark:text-slate-100">Treatment: </span>
                            {n.treatment}
                          </div>
                        )}

                        {n.advice && (
                          <div className="mt-1.5 text-xs text-slate-700 dark:text-slate-300">
                            <span className="font-bold text-slate-900 dark:text-slate-100">Advice: </span>
                            {n.advice}
                          </div>
                        )}

                        {n.vitals && Object.keys(n.vitals).length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {Object.entries(n.vitals).map(([k, v]) => (
                              <span
                                key={k}
                                className="rounded-md bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                              >
                                {k.replace(/_/g, ' ')}: {String(v)}
                              </span>
                            ))}
                          </div>
                        )}

                        {n.recorded_by && (
                          <p className="mt-2.5 text-[11px] text-slate-400">Recorded by: {n.recorded_by}</p>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* ── TAB CONTENT 2: CLINICAL ORDERS ── */}
      {activeTab === 'orders' && (
        <Card>
          <CardHeader
            title="Clinical & Medicine Orders"
            subtitle="Medicines, therapeutic procedures, lab investigations and treatments"
            action={
              isActive && (
                <Can permission="note.create">
                  <Button variant="primary" onClick={() => setShowOrderForm((v) => !v)}>
                    <Plus size={14} className="mr-1" /> {showOrderForm ? 'Close' : 'New Order'}
                  </Button>
                </Can>
              )
            }
          />
          {showOrderForm && (
            <form onSubmit={addOrder} className="grid gap-4 border-b border-border bg-slate-50/40 p-5 sm:grid-cols-2 dark:bg-slate-800/30">
              <Field label="Order Type *">
                <Select
                  value={orderForm.order_type}
                  onChange={(e) => setOrderForm({ ...orderForm, order_type: e.target.value })}
                >
                  {ORDER_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Frequency">
                <Input
                  value={orderForm.frequency}
                  onChange={(e) => setOrderForm({ ...orderForm, frequency: e.target.value })}
                  placeholder="e.g. BD, TDS, OD, SOS"
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Description *">
                  <Input
                    value={orderForm.description}
                    onChange={(e) => setOrderForm({ ...orderForm, description: e.target.value })}
                    required
                    placeholder="e.g. Virechana preparation, Shirodhara 45 min, Ashwagandharishta 20ml..."
                  />
                </Field>
              </div>
              <Field label="Quantity">
                <Input
                  value={orderForm.quantity}
                  onChange={(e) => setOrderForm({ ...orderForm, quantity: e.target.value })}
                  placeholder="e.g. 500 ml, 10 tabs, 7 days"
                />
              </Field>
              <Field label="Notes">
                <Input
                  value={orderForm.notes}
                  onChange={(e) => setOrderForm({ ...orderForm, notes: e.target.value })}
                  placeholder="Special instructions or precautions..."
                />
              </Field>
              <div className="sm:col-span-2 flex gap-3 pt-2">
                <Button type="submit" disabled={loading}>
                  {loading ? 'Saving Order...' : 'Add Order'}
                </Button>
                <Button type="button" variant="secondary" onClick={() => setShowOrderForm(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          )}

          <div className="p-5">
            {adm.orders.length === 0 ? (
              <EmptyState message="No clinical orders placed yet. Click 'New Order' above to add medication or investigation orders." />
            ) : (
              <div className="grid gap-3.5 sm:grid-cols-2">
                {adm.orders.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 dark:border-slate-800">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          {o.order_type}
                        </span>
                        <Badge color={orderStatusColor(o.status)}>{o.status.replace(/_/g, ' ')}</Badge>
                      </div>
                      <p className="mt-2.5 text-sm font-bold text-slate-800 dark:text-slate-100">{o.description}</p>
                      <div className="mt-1.5 space-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {o.frequency && <p>Frequency: <span className="font-semibold text-slate-700 dark:text-slate-300">{o.frequency}</span></p>}
                        {o.quantity && <p>Quantity: <span className="font-semibold text-slate-700 dark:text-slate-300">{o.quantity}</span></p>}
                        {o.notes && <p className="italic text-slate-600 dark:text-slate-300">{o.notes}</p>}
                        <p className="text-[11px] text-slate-400 pt-1">
                          {o.ordered_by ? `By ${o.ordered_by} • ` : ''}
                          {new Date(o.created_at).toLocaleString()}
                        </p>
                      </div>
                    </div>

                    {isActive && (
                      <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
                        <Can permission="note.create">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-500">Update Status:</span>
                            <Select
                              value={o.status}
                              onChange={(e) => updateOrderStatus(o.id, e.target.value)}
                              className="text-xs py-1.5 w-36"
                            >
                              {ORDER_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {s.replace(/_/g, ' ')}
                                </option>
                              ))}
                            </Select>
                          </div>
                        </Can>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {/* ── TAB CONTENT 3: AYURVEDIC DIET & PATHYA ── */}
      {activeTab === 'diet' && (
        <Card>
          <CardHeader
            title="Ayurvedic Diet & Pathya Regimen"
            subtitle="Custom dietary regimen, Pathya (prescribed foods) and Apathya (foods to avoid)"
            action={
              isActive && (
                <div className="flex flex-wrap items-center gap-2">
                  <Can permission="diet.order">
                    <Button variant="primary" onClick={() => setShowPrescribe(true)}>
                      <Plus size={14} className="mr-1" /> Prescribe Diet Plan
                    </Button>
                  </Can>
                  <Can permission="diet.create">
                    <Button variant="secondary" onClick={() => setShowDietForm((v) => !v)}>
                      {showDietForm ? 'Close' : '+ Quick Instruction'}
                    </Button>
                  </Can>
                </div>
              )
            }
          />

          {showDietForm && (
            <form onSubmit={addDiet} className="grid gap-4 border-b border-border bg-slate-50/40 p-5 sm:grid-cols-2 dark:bg-slate-800/30">
              <Field label="Diet Type *">
                <Input
                  value={dietForm.diet_type}
                  onChange={(e) => setDietForm({ ...dietForm, diet_type: e.target.value })}
                  required
                  placeholder="e.g. Pathya Khichdi, Laghu Ahara, Vata-pacifying"
                />
              </Field>
              <Field label="Schedule">
                <Input
                  value={dietForm.schedule}
                  onChange={(e) => setDietForm({ ...dietForm, schedule: e.target.value })}
                  placeholder="e.g. Breakfast, Lunch, Dinner"
                />
              </Field>
              <div className="sm:col-span-2">
                <Field label="Instructions">
                  <Input
                    value={dietForm.instructions}
                    onChange={(e) => setDietForm({ ...dietForm, instructions: e.target.value })}
                    placeholder="e.g. Warm water only, cow ghee 1 tsp, avoid spicy and sour..."
                  />
                </Field>
              </div>
              <div className="sm:col-span-2 flex gap-3 pt-2">
                <Button type="submit" disabled={loading}>
                  {loading ? 'Saving...' : 'Add Quick Diet Instruction'}
                </Button>
                <Button type="button" variant="secondary" onClick={() => setShowDietForm(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          )}

          <div className="p-5 space-y-6">
            {/* Active Diet Plan */}
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300 mb-3 flex items-center gap-2">
                <UtensilsCrossed size={15} /> Active Diet Regimen
              </h4>
              {dietPlans.filter((p) => p.is_active).length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center dark:border-slate-700">
                  <p className="text-sm text-slate-500">
                    {isActive
                      ? 'No active diet plan currently prescribed.'
                      : 'No active diet plan (patient record is closed).'}
                  </p>
                  {isActive && (
                    <Can permission="diet.order">
                      <Button
                        variant="secondary"
                        className="mt-3 text-xs"
                        onClick={() => setShowPrescribe(true)}
                      >
                        Prescribe Diet Plan Now
                      </Button>
                    </Can>
                  )}
                </div>
              ) : (
                dietPlans
                  .filter((p) => p.is_active)
                  .map((plan) => (
                    <div
                      key={plan.id}
                      className="rounded-2xl border border-teal-200 bg-gradient-to-br from-teal-50/40 via-white to-emerald-50/20 p-5 shadow-sm dark:border-teal-800 dark:from-teal-950/20 dark:to-slate-900"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-teal-100 pb-3 dark:border-teal-900">
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-base font-semibold text-teal-900 dark:text-teal-200">
                              {plan.diet_type}
                            </h3>
                            <Badge color={isActive ? 'green' : 'slate'}>{isActive ? 'Active' : 'Closed'}</Badge>
                          </div>
                          <p className="text-xs text-teal-700 dark:text-teal-400 mt-1">
                            Validity: {new Date(plan.start_date).toLocaleDateString()} to{' '}
                            {new Date(plan.end_date).toLocaleDateString()}
                          </p>
                        </div>
                        {isActive && (
                          <div className="flex gap-1.5">
                            <Can permission="diet.order">
                              <Button
                                variant="secondary"
                                className="px-2.5 py-1 text-xs h-7"
                                onClick={() => setEditPlan(plan)}
                              >
                                Edit
                              </Button>
                              <Button
                                variant="secondary"
                                className="px-2.5 py-1 text-xs h-7"
                                onClick={() => openRenew(plan)}
                              >
                                Renew
                              </Button>
                              <Button
                                variant="ghost"
                                className="px-2.5 py-1 text-xs h-7 text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                                onClick={() => openCancelPlan(plan)}
                              >
                                Cancel
                              </Button>
                            </Can>
                          </div>
                        )}
                      </div>

                      <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                        {plan.pathya && (
                          <div className="rounded-xl bg-emerald-50/80 p-3 border border-emerald-200/60 dark:bg-emerald-950/30 dark:border-emerald-900">
                            <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                              ✓ Pathya (Recommended Foods):
                            </p>
                            <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">{plan.pathya}</p>
                          </div>
                        )}
                        {plan.apathya && (
                          <div className="rounded-xl bg-rose-50/80 p-3 border border-rose-200/60 dark:bg-rose-950/30 dark:border-rose-900">
                            <p className="text-xs font-bold text-rose-800 dark:text-rose-300">
                              ✗ Apathya (Strictly Avoid):
                            </p>
                            <p className="mt-1 text-xs text-slate-700 dark:text-slate-300">{plan.apathya}</p>
                          </div>
                        )}
                      </div>

                      {plan.special_instructions && (
                        <div className="mt-3 text-xs text-slate-700 dark:text-slate-300">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">Special Notes: </span>
                          {plan.special_instructions}
                        </div>
                      )}

                      <p className="mt-3 text-[11px] text-slate-400">
                        Prescribed by: {plan.ordered_by_name || 'Ayurvedic Consultant'}
                      </p>

                      <div className="mt-4">
                        <DietChart
                          plan={plan}
                          onPrint={() => {
                            openDocPrint(`/admissions/${id}/diet-chart`).catch((err) => {
                              toast.error(err?.response?.data?.error || 'Could not open the printable diet chart')
                            })
                          }}
                        />
                      </div>
                    </div>
                  ))
              )}
            </div>

            {/* Diet History & Instructions */}
            {dietPlans.filter((p) => !p.is_active).length > 0 && (
              <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">Past Diet Regimens</h4>
                <div className="space-y-2">
                  {dietPlans
                    .filter((p) => !p.is_active)
                    .map((plan) => (
                      <div
                        key={plan.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                      >
                        <div>
                          <p className="font-semibold text-slate-800 dark:text-slate-200">{plan.diet_type}</p>
                          <p className="text-slate-500">
                            {new Date(plan.start_date).toLocaleDateString()} →{' '}
                            {new Date(plan.end_date).toLocaleDateString()}{' '}
                            {plan.ordered_by_name && `• By ${plan.ordered_by_name}`}
                          </p>
                          {plan.cancellation_reason && (
                            <p className="text-rose-600 mt-0.5">Cancelled: {plan.cancellation_reason}</p>
                          )}
                        </div>
                        <Badge color={plan.cancelled_at ? 'red' : 'slate'}>
                          {plan.cancelled_at ? 'Cancelled' : 'Expired'}
                        </Badge>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Quick Diet Orders History */}
            {adm.diet_orders.length > 0 && (
              <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-3">
                  Quick Diet Instructions ({adm.diet_orders.length})
                </h4>
                <div className="space-y-2">
                  {adm.diet_orders.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                    >
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-slate-200">{d.diet_type}</p>
                        <p className="text-slate-500">
                          {d.schedule ? `${d.schedule} • ` : ''}
                          {d.instructions ? `${d.instructions} • ` : ''}
                          {d.ordered_by ? `By ${d.ordered_by}` : ''}
                        </p>
                      </div>
                      <Badge color={d.status === 'SERVED' ? 'green' : d.status === 'PREPARED' ? 'blue' : 'amber'}>
                        {d.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* ── TAB CONTENT 4: BED & TRANSFER MANAGEMENT ── */}
      {activeTab === 'bed' && (
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Bed Allocation & Transfer"
              subtitle="Current bed status, room allocation and ward transfer operations"
            />
            <div className="p-5 space-y-6">
              {/* Current Allocation Snapshot */}
              <div
                className={
                  isActive
                    ? 'rounded-2xl border border-teal-200 bg-teal-50/40 p-5 dark:border-teal-900 dark:bg-teal-950/20'
                    : 'rounded-2xl border border-slate-200 bg-slate-50/70 p-5 dark:border-slate-700 dark:bg-slate-800/50'
                }
              >
                <div className="flex items-center gap-4">
                  <div
                    className={
                      isActive
                        ? 'rounded-xl bg-teal-600 p-3 text-white shadow-md'
                        : 'rounded-xl bg-slate-500 p-3 text-white shadow-xs'
                    }
                  >
                    <BedDouble size={26} />
                  </div>
                  <div>
                    <p
                      className={
                        isActive
                          ? 'text-xs font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300'
                          : 'text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400'
                      }
                    >
                      {isActive ? 'Currently Assigned Bed' : 'Bed Allocation Closed (Released)'}
                    </p>
                    <p className="text-xl font-bold text-slate-900 dark:text-slate-100">
                      {isActive
                        ? (adm.bed_no ? `Bed ${adm.bed_no}` : 'No Bed Currently Assigned')
                        : 'No Active Bed Assigned'}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      {isActive ? (
                        <>
                          Ward: <span className="font-semibold">{adm.ward_name || 'General Inpatient'}</span> • Type:{' '}
                          <span className="font-semibold">{adm.bed_type || 'Standard'}</span>
                        </>
                      ) : (
                        <>
                          {adm.bed_no ? `Last occupied: Bed ${adm.bed_no} (${adm.ward_name || 'Ward'})` : 'No bed record'} — released on {adm.status.toLowerCase()}.
                        </>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Transfer Form (Only if active) */}
              {isActive && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1 flex items-center gap-2">
                    <ArrowRightLeft size={16} className="text-teal-600" /> Transfer to Another Bed / Ward
                  </h3>
                  <p className="text-xs text-slate-500 mb-4">
                    Transferring the patient will release the current bed ({adm.bed_no}) and assign the selected available bed.
                  </p>
                  <form onSubmit={transferBed} className="grid gap-4 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <Field label="Target Available Bed *">
                        <Select
                          value={transferForm.bed_id}
                          onChange={(e) => setTransferForm({ ...transferForm, bed_id: e.target.value })}
                          required
                        >
                          <option value="">Select an available bed</option>
                          {availableBeds.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.bed_no} — {b.ward_name || 'Ward'} ({b.bed_type})
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>
                    <Field label="Transfer Reason">
                      <Input
                        value={transferForm.reason}
                        onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
                        placeholder="e.g. ICU shift, isolation, step-down"
                      />
                    </Field>
                    <div className="sm:col-span-3 pt-2">
                      <Button type="submit" disabled={loading || !transferForm.bed_id}>
                        {loading ? 'Processing Transfer...' : 'Confirm Bed Transfer'}
                      </Button>
                    </div>
                  </form>
                </div>
              )}

              {/* Bed History Timeline */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  Bed Movement History ({adm.bed_history.length})
                </h4>
                {adm.bed_history.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No bed transfers recorded for this admission.</p>
                ) : (
                  <div className="space-y-2.5">
                    {adm.bed_history.map((h) => (
                      <div
                        key={h.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800"
                      >
                        <div className="flex items-center gap-3">
                          <div className="rounded-lg bg-slate-100 p-2 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            <Bed size={16} />
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-100">
                              Bed {h.bed_no} — {h.ward_name}
                            </p>
                            {h.reason && <p className="text-slate-500">{h.reason}</p>}
                          </div>
                        </div>
                        <div className="text-right text-slate-400">
                          <p>
                            {new Date(h.from_date).toLocaleDateString()}{' '}
                            {h.to_date ? `→ ${new Date(h.to_date).toLocaleDateString()}` : '→ Present'}
                          </p>
                          {h.changed_by && <p className="text-[10px]">By {h.changed_by}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* ── TAB CONTENT 5: DISCHARGE SUMMARY ── */}
      {activeTab === 'discharge' && (
        <div className="space-y-6">
          {adm.status === 'DISCHARGED' && adm.discharge ? (
            <Card className="border-emerald-200/80 shadow-sm dark:border-emerald-900">
              <CardHeader
                title="Official Discharge Summary"
                subtitle={`Discharge Outcome: ${adm.discharge.discharge_type}${adm.discharged_at ? ` • Discharged on ${new Date(adm.discharged_at).toLocaleDateString()}` : ''
                  }${adm.discharged_by ? ` • By ${adm.discharged_by}` : ''}`}
                action={
                  <div className="flex items-center gap-2">
                    {adm.discharge.discharge_type === 'EXPIRED' ? (
                      <Badge color="red">EXPIRED / DECEASED</Badge>
                    ) : (
                      <Badge color="green">DISCHARGED ({adm.discharge.discharge_type})</Badge>
                    )}
                    <Button
                      variant="secondary"
                      onClick={() => printDischargeSlip(adm)}
                    >
                      <Printer size={14} className="mr-1" /> Print Discharge Slip
                    </Button>
                    {adm.discharge.discharge_type === 'EXPIRED' && (
                      <Link
                        to={`/admin/records/death/new?patient_id=${adm.patient_id}&admission_id=${adm.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shadow-2xs transition"
                      >
                        📋 Official Death Certificate
                      </Link>
                    )}
                  </div>
                }
              />
              <div className="grid gap-4 p-5 sm:grid-cols-2 text-sm">
                {adm.discharge.final_diagnosis && (
                  <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/50">
                    <p className="text-xs font-bold uppercase text-slate-400">Final Diagnosis</p>
                    <p className="mt-1 font-semibold text-slate-800 dark:text-slate-200">
                      {adm.discharge.final_diagnosis}
                    </p>
                  </div>
                )}
                {adm.discharge.treatment_given && (
                  <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/50">
                    <p className="text-xs font-bold uppercase text-slate-400">Treatment Given</p>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">{adm.discharge.treatment_given}</p>
                  </div>
                )}
                {adm.discharge.procedures_done && (
                  <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/50">
                    <p className="text-xs font-bold uppercase text-slate-400">Procedures Done</p>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">{adm.discharge.procedures_done}</p>
                  </div>
                )}
                {adm.discharge.medicines_at_discharge && (
                  <div className="rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/50">
                    <p className="text-xs font-bold uppercase text-slate-400">Medicines Prescribed at Discharge</p>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">
                      {adm.discharge.medicines_at_discharge}
                    </p>
                  </div>
                )}
                {adm.discharge.follow_up_instructions && (
                  <div className="sm:col-span-2 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/50">
                    <p className="text-xs font-bold uppercase text-slate-400">Follow-up Instructions</p>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">
                      {adm.discharge.follow_up_instructions}
                      {adm.discharge.follow_up_date && ` (Review Date: ${new Date(adm.discharge.follow_up_date).toLocaleDateString()})`}
                    </p>
                  </div>
                )}
                {adm.discharge.summary && (
                  <div className="sm:col-span-2 rounded-xl bg-slate-50 p-3.5 dark:bg-slate-800/50">
                    <p className="text-xs font-bold uppercase text-slate-400">Clinical Case Summary</p>
                    <p className="mt-1 text-slate-700 dark:text-slate-300">{adm.discharge.summary}</p>
                  </div>
                )}
              </div>
            </Card>
          ) : isActive ? (
            <Card className="border-amber-200/80 shadow-sm dark:border-amber-900">
              <CardHeader
                title="Initiate Patient Discharge"
                subtitle="Complete the clinical discharge summary, prescribe discharge medications, and release bed"
              />
              <form onSubmit={discharge} className="grid gap-4 p-5 sm:grid-cols-2">
                <Field label="Discharge Type *">
                  <Select
                    value={dischargeForm.discharge_type}
                    onChange={(e) => setDischargeForm({ ...dischargeForm, discharge_type: e.target.value })}
                  >
                    {DISCHARGE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t === 'EXPIRED' ? 'EXPIRED (Patient Deceased)' : t}
                      </option>
                    ))}
                  </Select>
                </Field>

                {dischargeForm.discharge_type === 'EXPIRED' && (
                  <div className="sm:col-span-2 rounded-2xl border border-rose-200 bg-rose-50/80 p-4 text-rose-900 shadow-xs">
                    <div className="flex items-start gap-3">
                      <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                      <div className="flex-1 text-xs space-y-2">
                        <div>
                          <p className="font-semibold text-sm text-rose-800">Patient Expiry / Death During Treatment</p>
                          <p className="text-rose-700 mt-0.5">
                            Submitting this will discharge the patient with clinical status <strong>EXPIRED</strong>, release bed #{adm.bed_no || ''}, and record hospital mortality.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <Link
                            to={`/admin/records/death/new?patient_id=${adm.patient_id}&admission_id=${adm.id}`}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 shadow-2xs transition"
                          >
                            📋 Issue Official Death Certificate & Intimation ➔
                          </Link>
                          <span className="text-rose-600 text-[11px]">(Auto-loads patient UHID, admission & doctor)</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
                <Field label="Discharge Date *">
                  <Input
                    type="date"
                    value={dischargeForm.discharge_date}
                    onChange={(e) => setDischargeForm({ ...dischargeForm, discharge_date: e.target.value })}
                    required
                  />
                </Field>
                <Field label="Discharge Time">
                  <Input
                    type="time"
                    value={dischargeForm.discharge_time}
                    onChange={(e) => setDischargeForm({ ...dischargeForm, discharge_time: e.target.value })}
                  />
                </Field>
                <Field label="Follow-up Review Date">
                  <Input
                    type="date"
                    value={dischargeForm.follow_up_date}
                    onChange={(e) => setDischargeForm({ ...dischargeForm, follow_up_date: e.target.value })}
                  />
                </Field>
                <Field label="Final Diagnosis">
                  <Input
                    value={dischargeForm.final_diagnosis}
                    onChange={(e) => setDischargeForm({ ...dischargeForm, final_diagnosis: e.target.value })}
                    placeholder="e.g. Hridroga (Controlled)"
                  />
                </Field>
                <Field label="Treatment Given During Stay">
                  <Input
                    value={dischargeForm.treatment_given}
                    onChange={(e) => setDischargeForm({ ...dischargeForm, treatment_given: e.target.value })}
                    placeholder="Summary of therapies, decoctions, procedures"
                  />
                </Field>
                <Field label="Procedures Done">
                  <Input
                    value={dischargeForm.procedures_done}
                    onChange={(e) => setDischargeForm({ ...dischargeForm, procedures_done: e.target.value })}
                    placeholder="e.g. Abhyanga, Basti, Nasya"
                  />
                </Field>
                <Field label="Medicines at Discharge">
                  <Input
                    value={dischargeForm.medicines_at_discharge}
                    onChange={(e) => setDischargeForm({ ...dischargeForm, medicines_at_discharge: e.target.value })}
                    placeholder="Post-discharge medications and dosage"
                  />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Follow-up Dietary & Lifestyle Instructions">
                    <Input
                      value={dischargeForm.follow_up_instructions}
                      onChange={(e) => setDischargeForm({ ...dischargeForm, follow_up_instructions: e.target.value })}
                      placeholder="e.g. Avoid cold drinks, practice Pranayama, review in OPD after 7 days"
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label="Complete Discharge Summary">
                    <Textarea
                      value={dischargeForm.summary}
                      onChange={(e) => setDischargeForm({ ...dischargeForm, summary: e.target.value })}
                      rows={4}
                      placeholder="Detailed patient course in hospital, clinical status at discharge..."
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2 flex gap-3 pt-2">
                  <Button type="submit" variant="danger" disabled={loading}>
                    {loading ? 'Discharging...' : 'Confirm Discharge & Release Bed'}
                  </Button>
                </div>
              </form>
            </Card>
          ) : (
            <Card>
              <div className="p-8 text-center">
                <p className="text-sm text-slate-500">This admission was cancelled or has no discharge summary.</p>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* ── MODALS (Diet Regimen Prescribe, Renew, Cancel) ── */}
      {isActive && (showPrescribe || editPlan) && (
        <PrescribeDietModal
          admissionId={adm.id}
          patientId={adm.patient_id}
          plan={editPlan ?? undefined}
          onClose={() => {
            setShowPrescribe(false)
            setEditPlan(null)
          }}
          onDone={() => {
            setShowPrescribe(false)
            setEditPlan(null)
            load()
          }}
        />
      )}

      {/* Renew Diet Plan Modal */}
      {isActive && renewPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-card rounded-2xl border border-border w-full max-w-md shadow-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-5 border-b border-border">
              <h2 className="text-lg font-semibold text-foreground">Renew Diet Plan</h2>
              <button onClick={() => setRenewPlan(null)} className="text-muted-foreground hover:text-foreground">
                <X size={18} />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <p className="text-sm text-muted-foreground">
                Extend <span className="font-semibold text-foreground">{renewPlan.diet_type}</span> (current end:{' '}
                {new Date(renewPlan.end_date).toLocaleDateString()}) to a new end date.
              </p>
              <Field label="New End Date *">
                <Input type="date" value={renewEndDate} onChange={(e) => setRenewEndDate(e.target.value)} />
              </Field>
              <div className="pt-4 border-t border-border flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setRenewPlan(null)}>
                  Back
                </Button>
                <Button variant="primary" onClick={handleRenew} disabled={renewing}>
                  {renewing ? 'Renewing...' : 'Confirm Renewal'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Diet Plan Modal */}
      {isActive && cancelPlan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div className="bg-card rounded-2xl border border-border w-full max-w-md shadow-2xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-5 border-b border-border">
              <h2 className="text-lg font-semibold text-foreground">Cancel Diet Plan</h2>
              <button onClick={() => setCancelPlan(null)} className="text-muted-foreground hover:text-foreground">
                <X size={18} />
              </button>
            </div>
            <div className="px-6 py-5 space-y-4">
              <p className="text-sm text-muted-foreground">
                Deactivate <span className="font-semibold text-foreground">{cancelPlan.diet_type}</span> for this admission. History is preserved.
              </p>
              <Field label="Reason (optional)">
                <Input
                  value={cancelPlanReason}
                  onChange={(e) => setCancelPlanReason(e.target.value)}
                  placeholder="e.g., switched to another regimen"
                />
              </Field>
              <div className="pt-4 border-t border-border flex justify-end gap-2">
                <Button variant="ghost" onClick={() => setCancelPlan(null)}>
                  Back
                </Button>
                <Button variant="danger" onClick={handleCancelPlan} disabled={cancellingPlan}>
                  {cancellingPlan ? 'Cancelling...' : 'Confirm Cancel'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
