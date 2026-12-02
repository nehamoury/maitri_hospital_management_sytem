import { useEffect, useState, useMemo, useRef } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { api, errorMessage, openDocPrint } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { Can } from '../../lib/can'
import {
  AshtavidhaParikshaSection,
  DashavidhaParikshaSection,
  DEFAULT_ASHTAVIDHA,
  DEFAULT_DASHAVIDHA,
  normalizeAshtavidha,
  normalizeDashavidha,
  ashtavidhaCompletion,
  dashavidhaCompletion,
} from '../../components/consultation/ExaminationFields'
import { Badge, Spinner, PageHeader, Button, Input, Field } from '../../components/ui'
import {
  User,
  Activity,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Stethoscope,
  FileText,
  ClipboardList,
  ArrowLeftRight,
  Heart,
  Thermometer,
  Wind,
  Droplets,
  Scale,
  Plus,
  Trash2,
  Printer,
  Calendar,
  Sparkles,
  Clock,
  Check,
} from 'lucide-react'
import { toast } from 'sonner'

interface Diagnosis {
  id: string
  diagnosis: string
  icd_code: string
  diagnosis_type: string
  notes: string
}

interface Encounter {
  id: string
  patient_id: string
  uhid: string
  patient_name: string
  patient_age: number
  patient_gender: string
  department_name: string
  doctor_name: string
  encounter_type: string
  visit_type: string
  status?: string
}

interface Vitals {
  height: string
  weight: string
  temperature: string
  pulse: string
  bp_systolic: string
  bp_diastolic: string
  respiratory_rate: string
  spo2: string
  blood_sugar: string
  blood_group?: string
}

interface Consultation {
  id: string
  encounter_id: string
  doctor_name: string
  chief_complaints: string
  history: string
  examination: string
  clinical_notes: string
  treatment_plan: string
  diet_pathya: string
  diet_apathya: string
  follow_up_date: string
  status: string
  diagnoses: Diagnosis[]
  ayurveda_fields: Record<string, unknown>
  vitals: Vitals | null
  investigations: string[]
  procedures: string[]
  family_history: string
  personal_history: string
  gpe: Record<string, string> | null
  created_at: string
}

const DOSHA_OPTIONS = ['Vata', 'Pitta', 'Kapha', 'Vata-Pitta', 'Pitta-Kapha', 'Vata-Kapha', 'Sama']
const AGNI_OPTIONS = ['Sama (Normal)', 'Vishama (Irregular)', 'Tikshna (Sharp)', 'Manda (Slow)', 'Hindi (Avid)']
const KOSHTHA_OPTIONS = ['Krura (Hard)', 'Mrdu (Soft)', 'Madhyama (Moderate)']
const SATVA_OPTIONS = ['Pravara (Strong)', 'Madhyama (Moderate)', 'Avara (Weak)']
const SATMYA_OPTIONS = ['Pravara (High)', 'Madhyama (Moderate)', 'Avara (Low)']
const NIDRA_OPTIONS = ['Normal', 'Insomnia', 'Hypersomnia', 'Disturbed']
const MALA_OPTIONS = ['Regular', 'Constipated', 'Loose', 'Mixed']
const MUTRA_OPTIONS = ['Clear', 'Turbid', 'Dark', 'Scanty', 'Excessive']
const JIHVA_OPTIONS = ['Clean', 'Coated', 'Cracked', 'Discolored', 'Enlarged']
const STATUS_OPTIONS = ['ONGOING', 'COMPLETED', 'FOLLOW_UP', 'REFERRED']

const INVESTIGATION_OPTIONS = [
  'CBC', 'ESR', 'Blood Sugar (Fasting)', 'Blood Sugar (Post Prandial)',
  'Lipid Profile', 'LFT', 'KFT', 'Thyroid Profile',
  'Urine Routine', 'Stool Routine',
  'X-Ray', 'USG', 'MRI', 'CT Scan', 'ECG', 'Echo',
]

const PROCEDURE_OPTIONS = [
  'Panchakarma', 'Vamana', 'Virechana', 'Basti', 'Nasya', 'Raktamokshana',
  'Abhyanga', 'Shirodhara', 'Pizhichil', 'Njavarakizhi',
  'Kshar Sutra', 'Agnikarma',
  'Local Medication', 'Purvakarma', 'Pradhanakarma', 'Paschatkarma',
]

const defaultVitals: Vitals = {
  height: '', weight: '', temperature: '', pulse: '',
  bp_systolic: '', bp_diastolic: '', respiratory_rate: '', spo2: '', blood_sugar: '', blood_group: '',
}

const defaultAyurveda = {
  prakriti: '', vikriti: '', dosha: '', agni: '', koshtha: '',
  satva: '', satmya: '', nidra: '', mala: '', mutra: '', jihva: '',
  nadi: '',
  ashtavidha: { ...DEFAULT_ASHTAVIDHA },
  dashavidha: { ...DEFAULT_DASHAVIDHA },
}

const defaultGPE = { build: '', cyanosis: '', pallor: '', oedema: '', respiratory_rate: '', temperature: '', blood_pressure: '', pulse_rate: '', weight: '' }

function Accordion({
  title,
  icon,
  children,
  defaultOpen = false,
  badge,
}: {
  title: string
  icon?: React.ReactNode
  children: React.ReactNode
  defaultOpen?: boolean
  badge?: string | number | null
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs transition-all duration-200 overflow-hidden hover:border-slate-300 dark:hover:border-slate-700">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between gap-3 px-4 sm:px-5 py-3.5 sm:py-4 text-left transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/40 focus:outline-none"
      >
        <div className="flex items-center gap-3 min-w-0">
          {icon && (
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-100 dark:border-teal-800/60 text-teal-600 dark:text-teal-400 shadow-2xs">
              {icon}
            </div>
          )}
          <span className="text-sm sm:text-base font-semibold text-slate-800 dark:text-slate-100 truncate">
            {title}
          </span>
          {badge !== undefined && badge !== null && (
            <span className="rounded-full bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 px-2 py-0.5 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
              {badge}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-slate-400 dark:text-slate-500">
          <span className="text-xs font-medium hidden sm:inline">{open ? 'Collapse' : 'Expand'}</span>
          <div className="p-1 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors">
            {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </div>
        </div>
      </button>
      {open && (
        <div className="border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 sm:px-6 py-4 sm:py-5 space-y-4">
          {children}
        </div>
      )}
    </div>
  )
}

export default function Consultation() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const draftKey = id ? `ahms_consult_draft_${user?.id || 'staff'}_${id}` : ''
  const serverSnapshotRef = useRef<string>('')
  const latestDraftRef = useRef<{ serializedForm: string; payload: string } | null>(null)
  const [draftRestoredAt, setDraftRestoredAt] = useState<string | null>(null)
  const [existing, setExisting] = useState<Consultation | null>(null)
  const [encounter, setEncounter] = useState<Encounter | null>(null)
  const [patientInfo, setPatientInfo] = useState<{ age?: number | string; height?: string; weight?: string }>({})
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const [form, setForm] = useState({
    chief_complaints: '',
    history: '',
    examination: '',
    clinical_notes: '',
    treatment_plan: '',
    diet_pathya: '',
    diet_apathya: '',
    follow_up_date: '',
    status: 'ONGOING',
    diagnoses: [] as { diagnosis: string; icd_code: string; diagnosis_type: string; notes: string }[],
    investigations: [] as string[],
    investigation_other: '',
    procedures: [] as string[],
    procedure_other: '',
    vitals: { ...defaultVitals },
    ayurveda: { ...defaultAyurveda, ashtavidha: { ...defaultAyurveda.ashtavidha }, dashavidha: { ...defaultAyurveda.dashavidha } },
    family_history: '',
    personal_history: '',
    gpe: { build: '', cyanosis: '', pallor: '', oedema: '', respiratory_rate: '', temperature: '', blood_pressure: '', pulse_rate: '', weight: '' },
  })

  useEffect(() => {
    Promise.all([
      api.get<{ data: Encounter }>(`/encounters/${id}`).then(async res => {
        const enc = res.data.data
        if (enc && (enc.status === 'REGISTERED' || enc.status === 'WAITING')) {
          try {
            await api.patch(`/encounters/${id}/status`, { status: 'IN_CONSULTATION' })
            enc.status = 'IN_CONSULTATION'
          } catch {
            // Non-blocking: keep loading consultation even if status transition fails
          }
        }
        setEncounter(enc)
        if (enc?.patient_id) {
          try {
            const patRes = await api.get<{ data: any }>(`/patients/${enc.patient_id}`)
            const pat = patRes.data.data
            if (pat) {
              setPatientInfo({
                age: enc?.patient_age ?? pat.age,
                height: pat.height_cm ? String(pat.height_cm) : '',
                weight: pat.weight_kg ? String(pat.weight_kg) : '',
              })
              setForm(f => ({
                ...f,
                vitals: {
                  ...f.vitals,
                  height: f.vitals.height || (pat.height_cm ? String(pat.height_cm) : ''),
                  weight: f.vitals.weight || (pat.weight_kg ? String(pat.weight_kg) : ''),
                  pulse: f.vitals.pulse || pat.pulse || '',
                  blood_sugar: f.vitals.blood_sugar || pat.sugar || '',
                  blood_group: f.vitals.blood_group || pat.blood_group || '',
                },
              }))
            }
          } catch { }
        }
      }).catch(() => setEncounter(null)),
      api
        .get<{ data: Consultation }>(`/encounters/${id}/consultation`)
        .then((res) => {
          const c = res.data.data
          setExisting(c)
          const af = (c.ayurveda_fields || {}) as Record<string, unknown>
          setForm({
            chief_complaints: c.chief_complaints || '',
            history: c.history || '',
            examination: c.examination || '',
            clinical_notes: c.clinical_notes || '',
            treatment_plan: c.treatment_plan || '',
            diet_pathya: c.diet_pathya || '',
            diet_apathya: c.diet_apathya || '',
            follow_up_date: c.follow_up_date || '',
            status: c.status || 'ONGOING',
            diagnoses: c.diagnoses?.map(d => ({ diagnosis: d.diagnosis, icd_code: d.icd_code || '', diagnosis_type: d.diagnosis_type, notes: d.notes })) || [],
            investigations: c.investigations || [],
            investigation_other: '',
            procedures: c.procedures || [],
            procedure_other: '',
            vitals: c.vitals || { ...defaultVitals },
            ayurveda: {
              prakriti: (af.prakriti as string) || '',
              vikriti: (af.vikriti as string) || '',
              dosha: (af.dosha as string) || '',
              agni: (af.agni as string) || '',
              koshtha: (af.koshtha as string) || '',
              satva: (af.satva as string) || '',
              satmya: (af.satmya as string) || '',
              nidra: (af.nidra as string) || '',
              mala: (af.mala as string) || '',
              mutra: (af.mutra as string) || '',
              jihva: (af.jihva as string) || '',
              nadi: (af.nadi as string) || '',
              ashtavidha: normalizeAshtavidha(af.ashtavidha),
              dashavidha: normalizeDashavidha(af.dashavidha),
            },
            family_history: c.family_history || '',
            personal_history: c.personal_history || '',
            gpe: { ...defaultGPE, ...((c.gpe as Record<string, string>) || {}) },
          })
        })
        .catch(() => setExisting(null)),
    ]).finally(() => {
      setForm((current) => {
        serverSnapshotRef.current = JSON.stringify(current)
        if (!draftKey) return current
        try {
          const raw = localStorage.getItem(draftKey)
          if (!raw) return current
          const parsed = JSON.parse(raw)
          if (parsed?.form && JSON.stringify(parsed.form) !== serverSnapshotRef.current) {
            if (parsed.dx) setDx(parsed.dx)
            setDraftRestoredAt(parsed.savedAt || new Date().toISOString())
            return {
              ...current,
              ...parsed.form,
              vitals: { ...current.vitals, ...(parsed.form.vitals || {}) },
              ayurveda: { ...current.ayurveda, ...(parsed.form.ayurveda || {}) },
              gpe: { ...current.gpe, ...(parsed.form.gpe || {}) },
            }
          }
        } catch {
          // Ignore malformed draft
        }
        return current
      })
      setLoaded(true)
    })
  }, [id, draftKey])

  const [dx, setDx] = useState({ diagnosis: '', icd_code: '', diagnosis_type: 'PRIMARY', notes: '' })

  const isDirty = loaded && serverSnapshotRef.current !== '' && JSON.stringify(form) !== serverSnapshotRef.current

  useEffect(() => {
    if (!loaded || !draftKey) return
    if (!isDirty) {
      latestDraftRef.current = null
      try { localStorage.removeItem(draftKey) } catch {}
      return
    }
    const serializedForm = JSON.stringify(form)
    const payload = JSON.stringify({ form, dx, savedAt: new Date().toISOString() })
    latestDraftRef.current = { serializedForm, payload }
    const timer = window.setTimeout(() => {
      try { localStorage.setItem(draftKey, payload) } catch {}
    }, 300)
    return () => window.clearTimeout(timer)
  }, [form, dx, loaded, isDirty, draftKey])

  useEffect(() => {
    if (!draftKey) return
    const flushDraft = () => {
      if (latestDraftRef.current) {
        try { localStorage.setItem(draftKey, latestDraftRef.current.payload) } catch {}
      }
    }
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!latestDraftRef.current) return
      flushDraft()
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      flushDraft()
    }
  }, [draftKey])

  const discardDraft = () => {
    if (draftKey) {
      try { localStorage.removeItem(draftKey) } catch {}
    }
    latestDraftRef.current = null
    setDraftRestoredAt(null)
    if (serverSnapshotRef.current) {
      try {
        setForm(JSON.parse(serverSnapshotRef.current))
      } catch {}
    }
    setDx({ diagnosis: '', icd_code: '', diagnosis_type: 'PRIMARY', notes: '' })
    toast.info('Unsaved draft discarded')
  }

  const addDiagnosis = () => {
    if (!dx.diagnosis.trim()) return
    setForm(f => ({ ...f, diagnoses: [...f.diagnoses, { ...dx, diagnosis: dx.diagnosis.trim() }] }))
    setDx({ diagnosis: '', icd_code: '', diagnosis_type: 'PRIMARY', notes: '' })
  }

  const removeDiagnosis = (i: number) =>
    setForm(f => ({ ...f, diagnoses: f.diagnoses.filter((_, idx) => idx !== i) }))

  const setVitals = (key: string, value: string) =>
    setForm(f => ({ ...f, vitals: { ...f.vitals, [key]: value } }))

  const setAyurveda = (key: string, value: string) =>
    setForm(f => ({ ...f, ayurveda: { ...f.ayurveda, [key]: value } }))

  const setAshtavidha = (ashtavidha: typeof form.ayurveda.ashtavidha) =>
    setForm(f => ({ ...f, ayurveda: { ...f.ayurveda, ashtavidha } }))

  const setDashavidha = (dashavidha: typeof form.ayurveda.dashavidha) =>
    setForm(f => ({ ...f, ayurveda: { ...f.ayurveda, dashavidha } }))

  const toggleInvestigation = (item: string) =>
    setForm(f => ({
      ...f,
      investigations: f.investigations.includes(item)
        ? f.investigations.filter(i => i !== item)
        : [...f.investigations, item],
    }))

  const toggleProcedure = (item: string) =>
    setForm(f => ({
      ...f,
      procedures: f.procedures.includes(item)
        ? f.procedures.filter(p => p !== item)
        : [...f.procedures, item],
    }))

  const printConsultation = async () => {
    const targetId = existing?.id || id
    if (!targetId) {
      toast.error('Please save consultation first before printing.')
      return
    }
    try {
      await openDocPrint(`/consultations/${targetId}/print`)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to print consultation note. Please make sure consultation is saved.'))
    }
  }

  const printCaseHistory = async () => {
    const targetId = existing?.id || id
    if (!targetId) {
      toast.error('Please save consultation first before opening case sheet.')
      return
    }
    try {
      await openDocPrint(`/consultations/${targetId}/case-history`)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to open case sheet. Please make sure consultation is saved.'))
    }
  }

  const bmi = useMemo(() => {
    const h = parseFloat(form.vitals.height)
    const w = parseFloat(form.vitals.weight)
    if (h > 0 && w > 0) return (w / ((h / 100) ** 2)).toFixed(1)
    return ''
  }, [form.vitals.height, form.vitals.weight])

  const bmiCategory = useMemo(() => {
    const val = parseFloat(bmi)
    if (!val) return null
    if (val < 18.5) return { label: 'Underweight', color: 'text-amber-700 bg-amber-50 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300' }
    if (val < 25) return { label: 'Normal', color: 'text-emerald-700 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300' }
    if (val < 30) return { label: 'Overweight', color: 'text-orange-700 bg-orange-50 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300' }
    return { label: 'Obese', color: 'text-red-700 bg-red-50 border-red-200 dark:bg-red-950/40 dark:text-red-300' }
  }, [bmi])

  const cleanDoctorName = (name?: string) => {
    if (!name) return 'Attending Doctor'
    const trimmed = name.trim()
    return trimmed.toLowerCase().startsWith('dr') ? trimmed : `Dr. ${trimmed}`
  }

  const submit = async (e: React.FormEvent, proceedToRx: boolean = false) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const allInvestigations = [...form.investigations]
      if (form.investigation_other.trim()) allInvestigations.push(form.investigation_other.trim())
      const allProcedures = [...form.procedures]
      if (form.procedure_other.trim()) allProcedures.push(form.procedure_other.trim())
      const payload = {
        ...form,
        follow_up_date: form.follow_up_date || undefined,
        // Always send the full Ayurveda block: Ashtavidha/Dashavidha fields
        // are valid on their own and must persist without a top-level dosha.
        ayurveda_fields: form.ayurveda,
        vitals: Object.values(form.vitals).some(v => v) ? { ...form.vitals, bmi } : undefined,
        investigations: allInvestigations.length > 0 ? allInvestigations : undefined,
        procedures: allProcedures.length > 0 ? allProcedures : undefined,
      }
      // First save creates the consultation; later saves update the same
      // record. Backend POST is idempotent too, but PUT keeps the contract
      // explicit and avoids relying on that safety net.
      const res = existing?.id
        ? await api.put<{ data: Consultation }>(`/consultations/${existing.id}`, payload)
        : await api.post<{ data: Consultation }>(`/encounters/${id}/consultation`, payload)
      setExisting(res.data.data)
      if (draftKey) {
        try { localStorage.removeItem(draftKey) } catch {}
      }
      latestDraftRef.current = null
      serverSnapshotRef.current = JSON.stringify(form)
      setDraftRestoredAt(null)
      const nextEncounterStatus = form.status === 'COMPLETED' ? 'COMPLETED' : 'IN_CONSULTATION'
      if (id && encounter?.status !== nextEncounterStatus) {
        await api.patch(`/encounters/${id}/status`, { status: nextEncounterStatus })
        setEncounter(prev => (prev ? { ...prev, status: nextEncounterStatus } : prev))
      }
      toast.success('Consultation saved & vitals updated!')
      if (proceedToRx) {
        navigate(`/admin/encounters/${id}/prescriptions`)
      }
    } catch (err) {
      setError(errorMessage(err, 'Failed to save consultation'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 pb-20 px-1 sm:px-3">
      {/* Page Header */}
      <PageHeader
        title="Doctor Consultation & Clinical Encounter"
        subtitle={
          encounter ? (
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-100">{encounter.patient_name}</span>
              <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                {encounter.uhid}
              </span>
              <span>•</span>
              <span className="font-medium text-teal-700 dark:text-teal-400">{encounter.department_name}</span>
              <span>•</span>
              <span className="text-slate-700 dark:text-slate-300">{cleanDoctorName(encounter.doctor_name)}</span>
            </div>
          ) : (
            `Encounter ${id?.slice(0, 8)}`
          )
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Can permission={existing ? 'consultation.update' : 'consultation.create'}>
              <Button
                type="button"
                variant="primary"
                onClick={(e) => submit(e, false)}
                disabled={loading}
                className="!gap-1.5 shadow-xs"
              >
                {loading ? 'Saving...' : existing ? 'Update' : 'Save'}
              </Button>
            </Can>
            <Link to={`/admin/encounters/${id}/prescriptions`}>
              <Button variant="secondary" className="!gap-1.5 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 border-indigo-200/80 dark:border-indigo-800">
                <FileText className="h-4 w-4" /> Prescription (Rx)
              </Button>
            </Link>
            {encounter && (
              <Can permission="consultation.print">
                <Button variant="secondary" onClick={printCaseHistory} className="!gap-1.5">
                  <ClipboardList className="h-4 w-4 text-slate-500" /> Case Sheet
                </Button>
              </Can>
            )}
            <Can permission="referral.create">
              <Link to={`/admin/referrals?tab=create&patient_id=${encounter?.patient_id || ''}&encounter_id=${id}`}>
                <Button variant="secondary" className="!gap-1.5">
                  <ArrowLeftRight className="h-4 w-4 text-amber-600" /> Refer
                </Button>
              </Link>
            </Can>
            {encounter && (
              <Can permission="consultation.print">
                <Button
                  variant="secondary"
                  onClick={printConsultation}
                  title="Print Consultation"
                  aria-label="Print Consultation"
                  className="!px-3 !py-2.5 h-10 w-10 shrink-0"
                >
                  <Printer className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                </Button>
              </Can>
            )}
          </div>
        }
      />

      {/* Clinical Workflow Stepper Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-2xl bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60">
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 text-xs sm:text-sm font-semibold shadow-2xs border border-teal-500/20">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-teal-600 text-white text-xs font-bold shrink-0">1</span>
          <Stethoscope className="w-4 h-4 text-teal-600 shrink-0" />
          <span className="truncate">1. Consultation & Vitals</span>
          <span className="ml-auto text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-teal-100/90 dark:bg-teal-900/60 text-teal-800 dark:text-teal-200 shrink-0">
            Current
          </span>
        </div>

        <Link
          to={`/admin/encounters/${id}/prescriptions`}
          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-slate-600 dark:text-slate-400 hover:text-indigo-600 hover:bg-white/80 dark:hover:bg-slate-800 transition-all text-xs sm:text-sm font-medium group"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 group-hover:bg-indigo-100 group-hover:text-indigo-700 text-xs font-bold shrink-0 transition-colors">2</span>
          <FileText className="w-4 h-4 text-indigo-500 shrink-0" />
          <span className="truncate">2. Prescriptions (Rx)</span>
          <ChevronRight className="w-4 h-4 ml-auto text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
        </Link>

        <Link
          to={`/admin/referrals?tab=create&patient_id=${encounter?.patient_id || ''}&encounter_id=${id}`}
          className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-slate-600 dark:text-slate-400 hover:text-amber-600 hover:bg-white/80 dark:hover:bg-slate-800 transition-all text-xs sm:text-sm font-medium group"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 group-hover:bg-amber-100 group-hover:text-amber-700 text-xs font-bold shrink-0 transition-colors">3</span>
          <ArrowLeftRight className="w-4 h-4 text-amber-500 shrink-0" />
          <span className="truncate">3. Department Referral</span>
          <ChevronRight className="w-4 h-4 ml-auto text-slate-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
        </Link>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 dark:bg-red-950/30 dark:border-red-800/50 p-4 text-sm text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {loaded && (isDirty || draftRestoredAt) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-900 dark:text-amber-200">
          <span>
            <strong>Auto-saved draft active</strong>
            {draftRestoredAt
              ? ` (restored from ${new Date(draftRestoredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
              : ''}
            {' '}— your unsaved entries stay safe even if you leave or refresh this page.
          </span>
          <button
            type="button"
            onClick={discardDraft}
            className="self-start sm:self-center shrink-0 rounded-lg border border-amber-300/80 dark:border-amber-700 bg-white/80 dark:bg-amber-900/40 px-2.5 py-1 font-semibold text-amber-900 dark:text-amber-100 hover:bg-amber-100 dark:hover:bg-amber-900/70 transition-colors cursor-pointer"
          >
            Discard Draft
          </button>
        </div>
      )}

      {!loaded ? (
        <Spinner label="Loading consultation and patient encounter..." />
      ) : !encounter ? (
        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 p-8 text-center">
          <p className="text-sm font-medium text-amber-800 dark:text-amber-300">Encounter not found.</p>
          <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">This encounter may have been deleted or archived.</p>
          <Link to="/admin/encounters" className="mt-4 inline-block">
            <Button variant="secondary">Go to Encounters</Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-6">
          {/* Patient Summary Card */}
          <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/50 bg-gradient-to-r from-emerald-50/70 via-teal-50/40 to-white dark:from-emerald-950/20 dark:via-teal-950/10 dark:to-slate-900 p-4 sm:p-5 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              {/* Patient Details */}
              <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                <div className="relative flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-teal-700 to-emerald-500 text-white font-bold text-lg shadow-sm">
                  {encounter.patient_name ? encounter.patient_name.charAt(0).toUpperCase() : <User className="h-6 w-6" />}
                  <span className="absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-white dark:border-slate-900 bg-emerald-500" title="Active Encounter" />
                </div>

                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100 capitalize">
                      {encounter.patient_name || 'Patient'}
                    </h2>
                    <span className="inline-flex items-center font-mono text-xs font-semibold px-2.5 py-0.5 rounded-lg bg-emerald-100/80 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800">
                      UHID: {encounter.uhid || '—'}
                    </span>
                    {encounter.encounter_type && (
                      <Badge color="blue">{encounter.encounter_type}</Badge>
                    )}
                    {encounter.visit_type && (
                      <span className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800 uppercase">
                        {encounter.visit_type}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
                    <div>
                      <span className="text-slate-400 font-medium">Age:</span>{' '}
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {encounter.patient_age ? `${encounter.patient_age} yrs` : '—'}
                      </span>
                    </div>
                    <span>•</span>
                    <div>
                      <span className="text-slate-400 font-medium">Gender:</span>{' '}
                      <span className="font-semibold text-slate-700 dark:text-slate-200 capitalize">
                        {encounter.patient_gender || '—'}
                      </span>
                    </div>
                    <span>•</span>
                    <div>
                      <span className="text-slate-400 font-medium">Dept:</span>{' '}
                      <span className="font-semibold text-teal-700 dark:text-teal-300">
                        {encounter.department_name}
                      </span>
                    </div>
                    <span>•</span>
                    <div>
                      <span className="text-slate-400 font-medium">Doctor:</span>{' '}
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {cleanDoctorName(encounter.doctor_name)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Status and Actions */}
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-emerald-200/50 dark:border-emerald-800/30">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Status:</span>
                  <select
                    value={form.status}
                    onChange={e => setForm({ ...form, status: e.target.value })}
                    className="rounded-xl border border-emerald-300/80 dark:border-emerald-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 cursor-pointer shadow-2xs"
                  >
                    {STATUS_OPTIONS.map(s => (
                      <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
                    ))}
                  </select>
                </div>

                {encounter.patient_id && (
                  <Link
                    to={`/admin/patients/${encounter.patient_id}`}
                    className="text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline hover:text-teal-800 whitespace-nowrap ml-auto lg:ml-0"
                  >
                    Patient Profile →
                  </Link>
                )}
              </div>
            </div>
          </div>

          {/* Vitals Section */}
          <Accordion
            title="Clinical Vitals & Measurements"
            icon={<Activity className="h-4 w-4 text-teal-600" />}
            defaultOpen={true}
            badge={bmi ? `BMI: ${bmi}` : null}
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4">
              {/* Height */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  <span>Height</span>
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 dark:bg-slate-800 px-1.5 py-0.5 rounded">cm</span>
                </div>
                <Input
                  type="number"
                  value={form.vitals.height}
                  onChange={e => setVitals('height', e.target.value)}
                  placeholder="170"
                  className="h-9 font-medium"
                />
              </div>

              {/* Weight */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  <span>Weight</span>
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 dark:bg-slate-800 px-1.5 py-0.5 rounded">kg</span>
                </div>
                <Input
                  type="number"
                  value={form.vitals.weight}
                  onChange={e => setVitals('weight', e.target.value)}
                  placeholder="65"
                  className="h-9 font-medium"
                />
              </div>

              {/* BMI */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Scale className="w-3.5 h-3.5 text-teal-600" />
                    BMI
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 dark:bg-slate-800 px-1.5 py-0.5 rounded">kg/m²</span>
                </div>
                <div className="flex items-center gap-2">
                  <Input
                    value={bmi || ''}
                    readOnly
                    placeholder="Auto"
                    className="h-9 font-bold bg-slate-100/70 dark:bg-slate-800 cursor-default"
                  />
                  {bmiCategory && (
                    <span className={`text-[10px] font-bold px-2 py-1 rounded-lg border whitespace-nowrap ${bmiCategory.color}`}>
                      {bmiCategory.label}
                    </span>
                  )}
                </div>
              </div>

              {/* Temperature */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Thermometer className="w-3.5 h-3.5 text-amber-500" />
                    Temperature
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 dark:bg-slate-800 px-1.5 py-0.5 rounded">°F</span>
                </div>
                <Input
                  type="number"
                  step="0.1"
                  value={form.vitals.temperature}
                  onChange={e => setVitals('temperature', e.target.value)}
                  placeholder="98.6"
                  className="h-9 font-medium"
                />
              </div>

              {/* Pulse */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 text-rose-500" />
                    Pulse
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 dark:bg-slate-800 px-1.5 py-0.5 rounded">bpm</span>
                </div>
                <Input
                  type="number"
                  value={form.vitals.pulse}
                  onChange={e => setVitals('pulse', e.target.value)}
                  placeholder="72"
                  className="h-9 font-medium"
                />
              </div>

              {/* Blood Pressure */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-indigo-500" />
                    Blood Pressure
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 dark:bg-slate-800 px-1.5 py-0.5 rounded">mmHg</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Input
                    type="number"
                    value={form.vitals.bp_systolic}
                    onChange={e => setVitals('bp_systolic', e.target.value)}
                    placeholder="Sys 120"
                    className="h-9 font-medium text-center px-1"
                  />
                  <span className="text-slate-400 font-bold">/</span>
                  <Input
                    type="number"
                    value={form.vitals.bp_diastolic}
                    onChange={e => setVitals('bp_diastolic', e.target.value)}
                    placeholder="Dia 80"
                    className="h-9 font-medium text-center px-1"
                  />
                </div>
              </div>

              {/* Respiratory Rate */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Wind className="w-3.5 h-3.5 text-sky-500" />
                    Resp. Rate
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 dark:bg-slate-800 px-1.5 py-0.5 rounded">/min</span>
                </div>
                <Input
                  type="number"
                  value={form.vitals.respiratory_rate}
                  onChange={e => setVitals('respiratory_rate', e.target.value)}
                  placeholder="16"
                  className="h-9 font-medium"
                />
              </div>

              {/* SpO2 */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  <span>SpO₂</span>
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 dark:bg-slate-800 px-1.5 py-0.5 rounded">%</span>
                </div>
                <Input
                  type="number"
                  value={form.vitals.spo2}
                  onChange={e => setVitals('spo2', e.target.value)}
                  placeholder="98"
                  className="h-9 font-medium"
                />
              </div>

              {/* Blood Sugar */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  <span className="flex items-center gap-1.5">
                    <Droplets className="w-3.5 h-3.5 text-rose-500" />
                    Blood Sugar
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 bg-slate-200/70 dark:bg-slate-800 px-1.5 py-0.5 rounded">mg/dL</span>
                </div>
                <Input
                  type="number"
                  value={form.vitals.blood_sugar}
                  onChange={e => setVitals('blood_sugar', e.target.value)}
                  placeholder="Optional"
                  className="h-9 font-medium"
                />
              </div>

              {/* Blood Group */}
              <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  <span>Blood Group</span>
                  <span className="text-[10px] text-teal-600 dark:text-teal-400 font-medium">Auto-sync</span>
                </div>
                <select
                  value={form.vitals.blood_group || ''}
                  onChange={e => setVitals('blood_group', e.target.value)}
                  className="w-full h-9 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500 cursor-pointer"
                >
                  <option value="">Select Blood Group</option>
                  {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => (
                    <option key={bg} value={bg}>{bg}</option>
                  ))}
                </select>
              </div>
            </div>
          </Accordion>

          {/* Chief Complaints */}
          <Accordion
            title="Chief Complaints"
            icon={<Stethoscope className="h-4 w-4 text-emerald-600" />}
            defaultOpen={true}
          >
            <textarea
              value={form.chief_complaints}
              onChange={e => setForm({ ...form, chief_complaints: e.target.value })}
              placeholder="e.g. Fever since 3 days, body ache, loss of appetite, abdominal discomfort..."
              rows={3}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/30 dark:bg-slate-900/50 p-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 focus:ring-teal-500/10 transition-all"
            />
          </Accordion>

          {/* History & Examination */}
          <Accordion
            title="Patient History & Examination"
            icon={<FileText className="h-4 w-4 text-amber-500" />}
          >
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="History of Present Illness (HPI)">
                <textarea
                  value={form.history}
                  onChange={e => setForm({ ...form, history: e.target.value })}
                  rows={3}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/30 dark:bg-slate-900/50 p-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 focus:ring-teal-500/10 transition-all"
                  placeholder="Onset, duration, severity, progression, relieving factors..."
                />
              </Field>
              <Field label="Past Medical History & Physical Examination">
                <textarea
                  value={form.examination}
                  onChange={e => setForm({ ...form, examination: e.target.value })}
                  rows={3}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/30 dark:bg-slate-900/50 p-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 focus:ring-teal-500/10 transition-all"
                  placeholder="Previous illnesses, hospitalizations, surgeries, drug allergies..."
                />
              </Field>
            </div>
          </Accordion>

          {/* Clinical Notes */}
          <Accordion
            title="Clinical Impression & Doctor Notes"
            icon={<ClipboardList className="h-4 w-4 text-purple-500" />}
          >
            <textarea
              value={form.clinical_notes}
              onChange={e => setForm({ ...form, clinical_notes: e.target.value })}
              rows={3}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/30 dark:bg-slate-900/50 p-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 focus:ring-teal-500/10 transition-all"
              placeholder="Physical examination observations, clinical impression, diagnostic reasoning..."
            />
          </Accordion>

          {/* Ayurveda Assessment */}
          <Accordion
            title="Ayurveda Clinical Assessment (Rog & Rogi Pariksha)"
            icon={<Sparkles className="h-4 w-4 text-emerald-600" />}
          >
            <div className="space-y-5">
              {/* Prakriti & Vikriti */}
              <div className="rounded-xl border border-emerald-100 dark:border-emerald-900/40 bg-emerald-50/40 dark:bg-emerald-950/20 p-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 mb-3 flex items-center gap-1.5">
                  <span>🌿</span> Dosha & Constitution Assessment
                </h4>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Prakriti (Natural Constitution)">
                    <select
                      value={form.ayurveda.prakriti}
                      onChange={e => setAyurveda('prakriti', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                    >
                      <option value="">Select Prakriti</option>
                      {DOSHA_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                  <Field label="Vikriti (Current Imbalance)">
                    <select
                      value={form.ayurveda.vikriti}
                      onChange={e => setAyurveda('vikriti', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                    >
                      <option value="">Select Vikriti</option>
                      {DOSHA_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                  <Field label="Dominant Dosha">
                    <select
                      value={form.ayurveda.dosha}
                      onChange={e => setAyurveda('dosha', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                    >
                      <option value="">Select Dominant Dosha</option>
                      {DOSHA_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                </div>
              </div>

              {/* Functional Attributes */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
                  Physiological & Metabolic Parameters
                </h4>
                <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
                  <Field label="Agni (Digestive Fire)">
                    <select
                      value={form.ayurveda.agni}
                      onChange={e => setAyurveda('agni', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                    >
                      <option value="">Select Agni</option>
                      {AGNI_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                  <Field label="Koshtha (Bowel Habit)">
                    <select
                      value={form.ayurveda.koshtha}
                      onChange={e => setAyurveda('koshtha', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                    >
                      <option value="">Select Koshtha</option>
                      {KOSHTHA_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                  <Field label="Satva (Mental Strength)">
                    <select
                      value={form.ayurveda.satva}
                      onChange={e => setAyurveda('satva', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                    >
                      <option value="">Select Satva</option>
                      {SATVA_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                  <Field label="Satmya (Adaptability)">
                    <select
                      value={form.ayurveda.satmya}
                      onChange={e => setAyurveda('satmya', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                    >
                      <option value="">Select Satmya</option>
                      {SATMYA_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                  <Field label="Nidra (Sleep)">
                    <select
                      value={form.ayurveda.nidra}
                      onChange={e => setAyurveda('nidra', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                    >
                      <option value="">Select Nidra</option>
                      {NIDRA_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                  <Field label="Nadi (Pulse Type)">
                    <select
                      value={form.ayurveda.nadi}
                      onChange={e => setAyurveda('nadi', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                    >
                      <option value="">Select Nadi</option>
                      {DOSHA_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                  <Field label="Mala (Stool)">
                    <select
                      value={form.ayurveda.mala}
                      onChange={e => setAyurveda('mala', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                    >
                      <option value="">Select Mala</option>
                      {MALA_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                  <Field label="Mutra (Urine)">
                    <select
                      value={form.ayurveda.mutra}
                      onChange={e => setAyurveda('mutra', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                    >
                      <option value="">Select Mutra</option>
                      {MUTRA_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                  <Field label="Jihva (Tongue)">
                    <select
                      value={form.ayurveda.jihva}
                      onChange={e => setAyurveda('jihva', e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-teal-500/20 focus:border-teal-500"
                    >
                      <option value="">Select Jihva</option>
                      {JIHVA_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                  </Field>
                </div>
              </div>
            </div>
          </Accordion>

          {/* Ashtavidha Pariksha */}
          <Accordion
            title="Ashtavidha Pariksha (8-fold Examination)"
            badge={ashtavidhaCompletion(form.ayurveda.ashtavidha) > 0 ? `${ashtavidhaCompletion(form.ayurveda.ashtavidha)}/8 documented` : null}
          >
            <AshtavidhaParikshaSection
              value={form.ayurveda.ashtavidha}
              onChange={setAshtavidha}
            />
          </Accordion>

          {/* Dashavidha Pariksha */}
          <Accordion
            title="Dashavidha Pariksha (10-fold Examination)"
            badge={dashavidhaCompletion(form.ayurveda.dashavidha) > 0 ? `${dashavidhaCompletion(form.ayurveda.dashavidha)}/10 documented` : null}
          >
            <DashavidhaParikshaSection
              value={form.ayurveda.dashavidha}
              onChange={setDashavidha}
              patientAge={patientInfo.age}
              patientHeight={patientInfo.height}
              patientWeight={patientInfo.weight}
            />
          </Accordion>

          {/* Diagnosis */}
          <Accordion
            title="Diagnosis & Clinical Findings"
            icon={<FileText className="h-4 w-4 text-rose-500" />}
            badge={form.diagnoses.length > 0 ? `${form.diagnoses.length} Added` : null}
          >
            {/* Add diagnosis box */}
            <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 p-3.5 sm:p-4 space-y-3">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Add New Diagnosis</div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="sm:col-span-2">
                  <Input
                    value={dx.diagnosis}
                    onChange={e => setDx({ ...dx, diagnosis: e.target.value })}
                    placeholder="Diagnosis name (e.g. Amavata / Rheumatoid Arthritis)"
                  />
                </div>
                <Input
                  value={dx.icd_code}
                  onChange={e => setDx({ ...dx, icd_code: e.target.value })}
                  placeholder="ICD Code (e.g. M05.9)"
                />
                <select
                  value={dx.diagnosis_type}
                  onChange={e => setDx({ ...dx, diagnosis_type: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-800 dark:text-slate-100"
                >
                  <option value="PRIMARY">Primary</option>
                  <option value="SECONDARY">Secondary</option>
                  <option value="COMORBIDITY">Comorbidity</option>
                </select>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  value={dx.notes}
                  onChange={e => setDx({ ...dx, notes: e.target.value })}
                  placeholder="Clinical notes or severity (optional)"
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="primary"
                  onClick={addDiagnosis}
                  className="!gap-1.5 shrink-0"
                >
                  <Plus className="h-4 w-4" /> Add Diagnosis
                </Button>
              </div>
            </div>

            {/* Diagnoses List */}
            {form.diagnoses.length > 0 ? (
              <div className="space-y-2 pt-2">
                <div className="text-xs font-semibold text-slate-500 uppercase">Current Diagnoses:</div>
                <div className="grid gap-2">
                  {form.diagnoses.map((d, i) => (
                    <div
                      key={i}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge color={d.diagnosis_type === 'PRIMARY' ? 'purple' : d.diagnosis_type === 'SECONDARY' ? 'blue' : 'slate'}>
                          {d.diagnosis_type}
                        </Badge>
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{d.diagnosis}</span>
                        {d.icd_code && (
                          <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                            ICD: {d.icd_code}
                          </span>
                        )}
                        {d.notes && (
                          <span className="text-xs text-slate-500 italic">({d.notes})</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeDiagnosis(i)}
                        className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-700 hover:underline font-medium"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="text-center py-4 text-xs text-slate-400">
                No diagnoses added yet. Enter diagnosis name above and click "Add Diagnosis".
              </div>
            )}
          </Accordion>

          {/* Investigations */}
          <Accordion
            title="Lab & Diagnostic Investigations"
            badge={form.investigations.length > 0 ? `${form.investigations.length} Selected` : null}
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {INVESTIGATION_OPTIONS.map(item => {
                const checked = form.investigations.includes(item)
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleInvestigation(item)}
                    className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs font-semibold text-left transition-all ${
                      checked
                        ? 'border-teal-500 bg-teal-50/80 text-teal-800 dark:bg-teal-950/40 dark:text-teal-200 dark:border-teal-600 shadow-2xs'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked ? 'bg-teal-600 border-teal-600 text-white' : 'border-slate-300 dark:border-slate-600'
                    }`}>
                      {checked && <Check className="h-3 w-3" />}
                    </div>
                    <span className="truncate">{item}</span>
                  </button>
                )
              })}
            </div>
            <Input
              value={form.investigation_other}
              onChange={e => setForm({ ...form, investigation_other: e.target.value })}
              placeholder="Other investigation name (e.g. Serum Ferritin, Vitamin D3)..."
              className="mt-3"
            />
          </Accordion>

          {/* Procedures */}
          <Accordion
            title="Procedures & Panchakarma Therapies"
            badge={form.procedures.length > 0 ? `${form.procedures.length} Selected` : null}
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {PROCEDURE_OPTIONS.map(item => {
                const checked = form.procedures.includes(item)
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleProcedure(item)}
                    className={`flex items-center gap-2 rounded-xl border p-2.5 text-xs font-semibold text-left transition-all ${
                      checked
                        ? 'border-emerald-500 bg-emerald-50/80 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-600 shadow-2xs'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300 dark:border-slate-600'
                    }`}>
                      {checked && <Check className="h-3 w-3" />}
                    </div>
                    <span className="truncate">{item}</span>
                  </button>
                )
              })}
            </div>
            <Input
              value={form.procedure_other}
              onChange={e => setForm({ ...form, procedure_other: e.target.value })}
              placeholder="Other procedure or therapy name (e.g. Kati Basti, Netra Tarpana)..."
              className="mt-3"
            />
          </Accordion>

          {/* Treatment Plan */}
          <Accordion title="Treatment Plan & Clinical Directives">
            <textarea
              value={form.treatment_plan}
              onChange={e => setForm({ ...form, treatment_plan: e.target.value })}
              rows={3}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/30 dark:bg-slate-900/50 p-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 focus:ring-teal-500/10 transition-all"
              placeholder="Treatment approach, therapeutic goals, medicines advised, planned sessions..."
            />
            {encounter?.patient_id && (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  Need multi-day Panchakarma or therapy sessions for this patient?
                </span>
                <Link
                  to={`/admin/treatment-plans?tab=create&patient_id=${encounter.patient_id}&indication=${encodeURIComponent(form.diagnoses[0]?.diagnosis || form.chief_complaints || '')}&notes=${encodeURIComponent(form.treatment_plan || '')}`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                  + Create Treatment Plan (Auto-Filled)
                </Link>
              </div>
            )}
          </Accordion>

          {/* Diet Advice */}
          <Accordion title="Dietary Regimen (Pathya - Apathya)">
            <div className="grid gap-4 md:grid-cols-2">
              <Field label="Pathya (Recommended Foods & Habits)">
                <textarea
                  value={form.diet_pathya}
                  onChange={e => setForm({ ...form, diet_pathya: e.target.value })}
                  rows={3}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/30 dark:bg-slate-900/50 p-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 focus:ring-teal-500/10 transition-all"
                  placeholder="Warm water, Moong dal soup, fresh seasonal fruits, light digestion diet..."
                />
              </Field>
              <Field label="Apathya (Foods & Activities to Avoid)">
                <textarea
                  value={form.diet_apathya}
                  onChange={e => setForm({ ...form, diet_apathya: e.target.value })}
                  rows={3}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/30 dark:bg-slate-900/50 p-3 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-4 focus:ring-teal-500/10 transition-all"
                  placeholder="Cold drinks, heavy dairy, fried/spicy food, day sleeping, late nights..."
                />
              </Field>
            </div>
          </Accordion>

          {/* Follow-up */}
          <Accordion
            title="Follow-up Consultation Schedule"
            icon={<Calendar className="h-4 w-4 text-sky-500" />}
          >
            <div className="grid gap-4 sm:grid-cols-2 max-w-md">
              <Field label="Next Follow-up Date">
                <Input
                  type="date"
                  value={form.follow_up_date}
                  onChange={e => setForm({ ...form, follow_up_date: e.target.value })}
                />
              </Field>
            </div>
          </Accordion>

          {/* Bottom Actions Bar (In-flow, non-sticky so it never covers form fields) */}
          <div className="mt-8 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Clock className="w-4 h-4 text-teal-600 shrink-0" />
              <span>
                {existing ? `Last saved: ${new Date(existing.created_at).toLocaleString()}` : 'New active clinical encounter'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Can permission="referral.create">
                <Link to={`/admin/referrals?tab=create&patient_id=${encounter?.patient_id || ''}&encounter_id=${id}`}>
                  <Button type="button" variant="secondary" className="!gap-1.5">
                    <ArrowLeftRight className="h-4 w-4 text-amber-600" /> Refer Patient
                  </Button>
                </Link>
              </Can>
              <Can permission={existing ? 'consultation.update' : 'consultation.create'}>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={(e) => submit(e, false)}
                  disabled={loading}
                  className="!gap-1.5"
                >
                  {loading ? 'Saving...' : existing ? 'Update Consultation' : 'Save Consultation'}
                </Button>
                <Button
                  type="button"
                  onClick={(e) => submit(e, true)}
                  disabled={loading}
                  className="!gap-1.5 bg-indigo-700 hover:bg-indigo-800 text-white shadow-xs"
                >
                  <FileText className="h-4 w-4" /> Save & Write Prescription (Rx) →
                </Button>
              </Can>
            </div>
          </div>
        </form>
      )}
    </div>
  )
}
