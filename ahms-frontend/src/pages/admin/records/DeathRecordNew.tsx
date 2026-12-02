import { useState, useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../../../lib/api'
import {
  Home, ArrowLeft, Search, UserCheck, Save, BedDouble
} from 'lucide-react'
import { toast } from 'sonner'

interface PatientOption {
  id: string
  uhid: string
  full_name: string
  gender: string
  age?: number
  mobile: string
  address?: string
  emergency_contact_name?: string
  emergency_contact_relation?: string
}

interface DoctorOption {
  id: string
  full_name: string
  department_name: string
  specialization: string
}

interface AdmissionOption {
  id: string
  admission_no: string
  patient_id: string
  patient?: { full_name: string; uhid: string; gender: string; age?: number; mobile: string; address?: string }
  doctor?: { full_name: string }
  bed?: { code: string; ward?: { name: string } }
}

export default function DeathRecordNew() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const qPatientId = searchParams.get('patient_id') || ''
  const qAdmissionId = searchParams.get('admission_id') || ''

  // Mode
  const [patientMode, setPatientMode] = useState<'SELECT' | 'MANUAL'>('SELECT')

  // Patient Fields
  const [patientId, setPatientId] = useState('')
  const [patientUHID, setPatientUHID] = useState('')
  const [patientName, setPatientName] = useState('')
  const [gender, setGender] = useState('MALE')
  const [age, setAge] = useState<number | ''>(65)

  // IPD Admission
  const [admissionId, setAdmissionId] = useState('')
  const [activeAdmission, setActiveAdmission] = useState<AdmissionOption | null>(null)
  const [autoDischargeIPD, setAutoDischargeIPD] = useState(true)

  // Event Details
  const [deathDate, setDeathDate] = useState(new Date().toISOString().slice(0, 10))
  const [deathTime, setDeathTime] = useState(
    new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
  )
  const [placeOfDeath, setPlaceOfDeath] = useState('IPD_WARD')

  // Causes & Doctor
  const [causePrimary, setCausePrimary] = useState('')
  const [causeSecondary, setCauseSecondary] = useState('')
  const [isAutopsyRequested, setIsAutopsyRequested] = useState(false)
  const [doctorId, setDoctorId] = useState('')
  const [doctorName, setDoctorName] = useState('')

  // Informant / Relative
  const [guardianName, setGuardianName] = useState('')
  const [guardianRelation, setGuardianRelation] = useState('Son')
  const [contactMobile, setContactMobile] = useState('')
  const [address, setAddress] = useState('')
  const [notes, setNotes] = useState('')

  // Search & Select states
  const [patientSearch, setPatientSearch] = useState('')
  const [patientResults, setPatientResults] = useState<PatientOption[]>([])
  const [searchingPatients, setSearchingPatients] = useState(false)
  const [selectedPatient, setSelectedPatient] = useState<PatientOption | null>(null)

  const [doctors, setDoctors] = useState<DoctorOption[]>([])
  const [submitting, setSubmitting] = useState(false)

  // Load doctors list
  useEffect(() => {
    async function loadDoctors() {
      try {
        const res = await api.get('/doctors')
        if (res.data.success) {
          const list: DoctorOption[] = (res.data.data || []).map((d: any) => ({
            id: d.id,
            full_name: d.full_name || d.user?.full_name || 'Dr.',
            department_name: d.department_name || '',
            specialization: d.specialization || '',
          }))
          setDoctors(list)
          // Default to Principal Dr. Hiraman Das Banjare if present
          const principal = list.find((d) => d.full_name.toLowerCase().includes('hiraman'))
          if (principal) {
            setDoctorId(principal.id)
            setDoctorName(principal.full_name)
          } else if (list.length > 0) {
            setDoctorId(list[0].id)
            setDoctorName(list[0].full_name)
          }
        }
      } catch (err) {
        console.error('Failed to load doctors', err)
      }
    }
    loadDoctors()
  }, [])

  // Patient search autocomplete
  useEffect(() => {
    if (!patientSearch.trim() || patientSearch.length < 2) {
      setPatientResults([])
      return
    }
    const timer = setTimeout(async () => {
      setSearchingPatients(true)
      try {
        const res = await api.get(`/patients?search=${encodeURIComponent(patientSearch.trim())}`)
        if (res.data.success) {
          const raw = res.data.data.patients || res.data.data || []
          setPatientResults(raw)
        }
      } catch (err) {
        console.error('Failed to search patients', err)
      } finally {
        setSearchingPatients(false)
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [patientSearch])

  // Auto-prefill from URL query parameters (e.g., from IPD admission or patient profile)
  useEffect(() => {
    async function loadPrefill() {
      if (qAdmissionId) {
        try {
          const admRes = await api.get(`/admissions/${qAdmissionId}`)
          const adm = admRes.data?.data || admRes.data
          if (adm && adm.id) {
            setActiveAdmission(adm)
            setAdmissionId(adm.id)
            setPlaceOfDeath('IPD_WARD')
            setAutoDischargeIPD(true)
            if (adm.patient_id) setPatientId(adm.patient_id)
            if (adm.patient_name) setPatientName(adm.patient_name)
            if (adm.uhid) setPatientUHID(adm.uhid)
            if (adm.gender) setGender(adm.gender.toUpperCase())
            if (adm.age) setAge(Number(adm.age) || '')
            if (adm.diagnosis) setCausePrimary(adm.diagnosis)
            if (adm.doctor_name) setDoctorName(adm.doctor_name)
            toast.info(`Pre-filled active IPD Admission: ${adm.admission_no || adm.id.slice(0, 8)}`)
          }
        } catch (e) {
          console.error('Failed to pre-fill admission', e)
        }
      } else if (qPatientId) {
        try {
          const patRes = await api.get(`/patients/${qPatientId}`)
          const pat = patRes.data?.data || patRes.data
          if (pat && pat.id) {
            handleSelectPatient(pat)
          }
        } catch (e) {
          console.error('Failed to pre-fill patient', e)
        }
      }
    }
    loadPrefill()
  }, [qPatientId, qAdmissionId])

  // When patient is selected, check if they have an active IPD admission
  const handleSelectPatient = async (p: PatientOption) => {
    setSelectedPatient(p)
    setPatientId(p.id)
    setPatientName(p.full_name)
    setPatientUHID(p.uhid)
    if (p.gender) setGender(p.gender.toUpperCase())
    if (p.age) setAge(p.age)
    if (p.emergency_contact_name) setGuardianName(p.emergency_contact_name)
    if (p.emergency_contact_relation) setGuardianRelation(p.emergency_contact_relation)
    if (p.mobile) setContactMobile(p.mobile)
    if (p.address) setAddress(p.address)
    setPatientResults([])
    setPatientSearch('')

    // Check IPD admission
    try {
      const res = await api.get(`/admissions?patient_id=${p.id}&status=ADMITTED`)
      if (res.data.success) {
        const admissions = res.data.data.admissions || res.data.data || []
        if (admissions.length > 0) {
          const adm = admissions[0]
          setActiveAdmission(adm)
          setAdmissionId(adm.id)
          setPlaceOfDeath('IPD_WARD')
          toast.info(`Active IPD Admission found: ${adm.admission_no}`)
        } else {
          setActiveAdmission(null)
          setAdmissionId('')
        }
      }
    } catch {
      setActiveAdmission(null)
      setAdmissionId('')
    }
  }

  const handleDoctorChange = (dId: string) => {
    setDoctorId(dId)
    const doc = doctors.find((d) => d.id === dId)
    if (doc) {
      setDoctorName(doc.full_name)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!patientName.trim()) {
      toast.error('Patient name is required')
      return
    }
    if (!causePrimary.trim()) {
      toast.error('Primary cause of death is required')
      return
    }
    if (!doctorName.trim()) {
      toast.error('Certifying doctor is required')
      return
    }
    if (!guardianName.trim()) {
      toast.error('Relative / Informant name is required')
      return
    }
    if (!contactMobile.trim()) {
      toast.error('Contact mobile is required')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        patient_id: patientId || undefined,
        patient_uhid: patientUHID.trim(),
        patient_name: patientName.trim(),
        gender,
        age: Number(age) || 0,
        admission_id: admissionId || undefined,
        death_date: deathDate,
        death_time: deathTime,
        place_of_death: placeOfDeath,
        cause_of_death_primary: causePrimary.trim(),
        cause_of_death_secondary: causeSecondary.trim(),
        is_autopsy_requested: isAutopsyRequested,
        doctor_id: doctorId || undefined,
        doctor_name: doctorName.trim(),
        guardian_name: guardianName.trim(),
        guardian_relation: guardianRelation.trim(),
        contact_mobile: contactMobile.trim(),
        address: address.trim(),
        notes: notes.trim(),
        auto_discharge_ipd: autoDischargeIPD && !!admissionId,
      }

      const res = await api.post('/records/death', payload)
      if (res.data.success) {
        const created = res.data.data
        toast.success(`Death record #${created.case_number} recorded successfully`)
        navigate(`/admin/records/death/${created.id}`)
      }
    } catch (err: any) {
      toast.error('Failed to record death: ' + (err.response?.data?.error || err.message))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      {/* ── Breadcrumb Header ── */}
      <div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium mb-1">
          <Link to="/admin" className="hover:text-primary transition-colors flex items-center gap-1">
            <Home className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Link>
          <span>/</span>
          <Link to="/admin/records/death" className="hover:text-primary transition-colors">
            Death Records
          </Link>
          <span>/</span>
          <span className="text-foreground font-semibold">Record Death</span>
        </div>
        <div className="flex items-center justify-between">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <span>Record Mortality / Death</span>
          </h1>
          <Link
            to="/admin/records/death"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-input text-xs font-semibold hover:bg-muted transition text-muted-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to List</span>
          </Link>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* ── Section 1: Patient Information ── */}
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-200 flex items-center justify-center font-bold text-sm">
                1
              </div>
              <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200">Deceased Patient Particulars</h2>
            </div>
            <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setPatientMode('SELECT')}
                className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                  patientMode === 'SELECT'
                    ? 'bg-background shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Search Hospital Patient
              </button>
              <button
                type="button"
                onClick={() => {
                  setPatientMode('MANUAL')
                  setSelectedPatient(null)
                  setPatientId('')
                  setActiveAdmission(null)
                  setAdmissionId('')
                }}
                className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                  patientMode === 'MANUAL'
                    ? 'bg-background shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Manual Entry
              </button>
            </div>
          </div>

          {patientMode === 'SELECT' && (
            <div className="relative">
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Search Patient by Name, Mobile, or UHID
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Type 2+ letters of patient name or UHID..."
                  value={patientSearch}
                  onChange={(e) => setPatientSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-input bg-background text-foreground"
                />
              </div>

              {searchingPatients && (
                <div className="absolute z-10 w-full mt-1 p-3 bg-card border border-border rounded-xl shadow-lg text-xs text-muted-foreground text-center">
                  Searching patients...
                </div>
              )}

              {patientResults.length > 0 && (
                <div className="absolute z-10 w-full mt-1 max-h-56 overflow-y-auto bg-card border border-border rounded-xl shadow-lg divide-y divide-border text-xs">
                  {patientResults.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => handleSelectPatient(p)}
                      className="p-3 hover:bg-muted/50 cursor-pointer flex items-center justify-between transition"
                    >
                      <div>
                        <div className="font-semibold text-foreground flex items-center gap-2">
                          <span>{p.full_name}</span>
                          <span className="font-mono text-[10px] text-primary">{p.uhid}</span>
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Mobile: {p.mobile || '—'} | Gender: {p.gender} | Age: {p.age || '—'}
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-primary">Select</span>
                    </div>
                  ))}
                </div>
              )}

              {selectedPatient && (
                <div className="mt-3 p-3 rounded-xl bg-primary/5 border border-primary/20 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-primary shrink-0" />
                    <span>
                      Selected Patient: <strong>{selectedPatient.full_name}</strong> (
                      <span className="font-mono">{selectedPatient.uhid}</span>)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPatient(null)
                      setPatientId('')
                      setActiveAdmission(null)
                      setAdmissionId('')
                    }}
                    className="text-xs text-rose-600 hover:underline cursor-pointer"
                  >
                    Change
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Active IPD Admission Banner if present */}
          {activeAdmission && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 space-y-2 text-xs">
              <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-300">
                <BedDouble className="h-4 w-4" />
                <span>Active IPD Admission Detected</span>
              </div>
              <p className="text-muted-foreground">
                Admission No: <strong className="font-mono text-foreground">{activeAdmission.admission_no}</strong> |
                Ward: <strong className="text-foreground">{activeAdmission.bed?.ward?.name || 'General Ward'}</strong> |
                Bed: <strong className="text-foreground">{activeAdmission.bed?.code || 'Assigned'}</strong>
              </p>
              <div className="pt-1 flex items-center gap-2">
                <input
                  type="checkbox"
                  id="autoDischarge"
                  checked={autoDischargeIPD}
                  onChange={(e) => setAutoDischargeIPD(e.target.checked)}
                  className="rounded border-input text-amber-600 focus:ring-amber-500 h-4 w-4 cursor-pointer"
                />
                <label htmlFor="autoDischarge" className="text-foreground font-semibold cursor-pointer">
                  Automatically discharge admission as 'EXPIRED' and release bed inside a single database transaction
                </label>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-medium text-foreground mb-1">
                Patient Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
                placeholder="e.g. Balram Sharma"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>

            <div>
              <label className="block font-medium text-muted-foreground mb-1">Patient UHID (if registered)</label>
              <input
                type="text"
                value={patientUHID}
                onChange={(e) => setPatientUHID(e.target.value)}
                placeholder="e.g. 2026000045"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground font-mono"
              />
            </div>

            <div>
              <label className="block font-medium text-foreground mb-1">
                Gender <span className="text-rose-500">*</span>
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              >
                <option value="MALE">Male</option>
                <option value="FEMALE">Female</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-foreground mb-1">
                Age at Death (years) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                value={age}
                onChange={(e) => setAge(e.target.value === '' ? '' : parseInt(e.target.value))}
                placeholder="e.g. 74"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>
          </div>
        </div>

        {/* ── Section 2: Mortality & Clinical Event Details ── */}
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 flex items-center justify-center font-bold text-sm">
              2
            </div>
            <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200">Clinical Details & Cause of Death</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-medium text-foreground mb-1">
                Date of Death <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={deathDate}
                onChange={(e) => setDeathDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>

            <div>
              <label className="block font-medium text-foreground mb-1">
                Time of Death <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={deathTime}
                onChange={(e) => setDeathTime(e.target.value)}
                placeholder="e.g. 04:30 AM"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>

            <div>
              <label className="block font-medium text-foreground mb-1">
                Place of Death <span className="text-rose-500">*</span>
              </label>
              <select
                value={placeOfDeath}
                onChange={(e) => setPlaceOfDeath(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              >
                <option value="IPD_WARD">Inpatient Ward (IPD)</option>
                <option value="ICU">Intensive Care Unit (ICU)</option>
                <option value="EMERGENCY">Emergency / Casualty Department</option>
                <option value="BROUGHT_DEAD">Brought Dead to Hospital</option>
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block font-medium text-foreground mb-1">
                Immediate / Primary Cause of Death <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={causePrimary}
                onChange={(e) => setCausePrimary(e.target.value)}
                placeholder="e.g. Cardiorespiratory Arrest / Acute Myocardial Infarction / Septic Shock"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block font-medium text-muted-foreground mb-1">
                Antecedent / Secondary Underlying Causes
              </label>
              <textarea
                rows={2}
                value={causeSecondary}
                onChange={(e) => setCauseSecondary(e.target.value)}
                placeholder="e.g. Severe Congestive Cardiac Failure with Chronic Kidney Disease & Hypertension"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground resize-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-medium text-foreground mb-1">
                Certifying Medical Officer / Doctor <span className="text-rose-500">*</span>
              </label>
              <select
                value={doctorId}
                onChange={(e) => handleDoctorChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              >
                <option value="">Select Certifying Doctor</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} {d.specialization ? `— ${d.specialization}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2 pt-6">
              <input
                type="checkbox"
                id="autopsy"
                checked={isAutopsyRequested}
                onChange={(e) => setIsAutopsyRequested(e.target.checked)}
                className="rounded border-input text-primary focus:ring-primary h-4 w-4 cursor-pointer"
              />
              <label htmlFor="autopsy" className="text-xs text-muted-foreground cursor-pointer">
                Post-Mortem / Autopsy Requested (MLC)
              </label>
            </div>
          </div>
        </div>

        {/* ── Section 3: Informant & Relative Details ── */}
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 flex items-center justify-center font-bold text-sm">
              3
            </div>
            <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200">Informant & Next of Kin (Relative) Details</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-medium text-foreground mb-1">
                Relative / Informant Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={guardianName}
                onChange={(e) => setGuardianName(e.target.value)}
                placeholder="e.g. Rajesh Sharma"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>

            <div>
              <label className="block font-medium text-foreground mb-1">
                Relationship with Deceased <span className="text-rose-500">*</span>
              </label>
              <select
                value={guardianRelation}
                onChange={(e) => setGuardianRelation(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              >
                <option value="Son">Son</option>
                <option value="Daughter">Daughter</option>
                <option value="Spouse">Spouse (Husband / Wife)</option>
                <option value="Father">Father</option>
                <option value="Mother">Mother</option>
                <option value="Brother">Brother</option>
                <option value="Sister">Sister</option>
                <option value="Other">Other Relative / Legal Guardian</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-foreground mb-1">
                Contact Mobile Number <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                required
                value={contactMobile}
                onChange={(e) => setContactMobile(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground font-mono"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-medium text-muted-foreground mb-1">Residential Address</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Area, Street, City, District"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>

            <div>
              <label className="block font-medium text-muted-foreground mb-1">Handover Notes / Remarks</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Body handed over, belongings acknowledged..."
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>
          </div>
        </div>

        {/* ── Form Actions ── */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            to="/admin/records/death"
            className="px-5 py-2.5 rounded-xl border border-input text-xs font-semibold hover:bg-muted transition text-muted-foreground"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition shadow-xs disabled:opacity-50 flex items-center gap-2 cursor-pointer active:scale-95"
          >
            <Save className="h-4 w-4" />
            <span>{submitting ? 'Recording Death...' : 'Save Death Record'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}
