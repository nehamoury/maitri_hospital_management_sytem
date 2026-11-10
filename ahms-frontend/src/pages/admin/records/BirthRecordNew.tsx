import { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../../../lib/api'
import { Baby, Home, ArrowLeft, Search, UserCheck, Save } from 'lucide-react'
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
}

interface DoctorOption {
  id: string
  full_name: string
  department_name: string
  specialization: string
}

export default function BirthRecordNew() {
  const navigate = useNavigate()

  // Form State
  const [motherMode, setMotherMode] = useState<'SELECT' | 'MANUAL'>('SELECT')
  const [motherPatientId, setMotherPatientId] = useState('')
  const [motherAdmissionId] = useState('')
  const [motherName, setMotherName] = useState('')
  const [motherUHID, setMotherUHID] = useState('')
  const [motherAge, setMotherAge] = useState<number | ''>('')
  const [fatherName, setFatherName] = useState('')
  const [contactMobile, setContactMobile] = useState('')
  const [address, setAddress] = useState('')

  const [childName, setChildName] = useState('')
  const [gender, setGender] = useState('MALE')
  const [birthDate, setBirthDate] = useState(new Date().toISOString().slice(0, 10))
  const [birthTime, setBirthTime] = useState(
    new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
  )
  const [birthWeightKg, setBirthWeightKg] = useState<number | ''>(3.1)
  const [bloodGroup, setBloodGroup] = useState('O+')
  const [deliveryType, setDeliveryType] = useState('NORMAL')
  const [doctorId, setDoctorId] = useState('')
  const [doctorName, setDoctorName] = useState('')
  const [deliveryNotes, setDeliveryNotes] = useState('Normal spontaneous vaginal delivery. Baby cried immediately.')
  const [complications, setComplications] = useState('')
  const [registerNewborn, setRegisterNewborn] = useState(true)

  // Autocomplete / Search data
  const [patientSearch, setPatientSearch] = useState('')
  const [patientResults, setPatientResults] = useState<PatientOption[]>([])
  const [searchingPatients, setSearchingPatients] = useState(false)
  const [selectedMother, setSelectedMother] = useState<PatientOption | null>(null)

  const [doctors, setDoctors] = useState<DoctorOption[]>([])
  const [submitting, setSubmitting] = useState(false)

  // Fetch doctors for attending doctor dropdown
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
          // Default to Dr. Diksha Singh if present
          const diksha = list.find((d) => d.full_name.toLowerCase().includes('diksha'))
          if (diksha) {
            setDoctorId(diksha.id)
            setDoctorName(diksha.full_name + ' (' + (diksha.specialization || 'Prasuti Tantra') + ')')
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

  // Search female patients for mother lookup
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
          // Prefer female patients
          const filtered = raw.filter((p: any) => !p.gender || p.gender.toUpperCase() === 'FEMALE')
          setPatientResults(filtered.length > 0 ? filtered : raw)
        }
      } catch (err) {
        console.error('Failed to search patients', err)
      } finally {
        setSearchingPatients(false)
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [patientSearch])

  const handleSelectMother = (p: PatientOption) => {
    setSelectedMother(p)
    setMotherPatientId(p.id)
    setMotherName(p.full_name)
    setMotherUHID(p.uhid)
    if (p.age) setMotherAge(p.age)
    if (p.emergency_contact_name) setFatherName(p.emergency_contact_name)
    if (p.mobile) setContactMobile(p.mobile)
    if (p.address) setAddress(p.address)
    setPatientResults([])
    setPatientSearch('')
    toast.success(`Selected mother: ${p.full_name} (${p.uhid})`)
  }

  const handleDoctorChange = (dId: string) => {
    setDoctorId(dId)
    const doc = doctors.find((d) => d.id === dId)
    if (doc) {
      setDoctorName(doc.full_name + (doc.specialization ? ` (${doc.specialization})` : ''))
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!motherName.trim()) {
      toast.error('Mother name is required')
      return
    }
    if (!contactMobile.trim()) {
      toast.error('Contact mobile number is required')
      return
    }
    if (!birthDate) {
      toast.error('Birth date is required')
      return
    }

    setSubmitting(true)
    try {
      const payload = {
        child_name: childName.trim() || (motherName ? `Baby of ${motherName}` : 'Baby'),
        gender,
        birth_date: birthDate,
        birth_time: birthTime,
        birth_weight_kg: Number(birthWeightKg) || 0,
        blood_group: bloodGroup,
        delivery_type: deliveryType,
        mother_patient_id: motherPatientId || undefined,
        mother_admission_id: motherAdmissionId || undefined,
        mother_name: motherName.trim(),
        mother_uhid: motherUHID.trim(),
        mother_age: Number(motherAge) || undefined,
        father_name: fatherName.trim(),
        contact_mobile: contactMobile.trim(),
        address: address.trim(),
        doctor_id: doctorId || undefined,
        doctor_name: doctorName.trim(),
        delivery_notes: deliveryNotes.trim(),
        complications: complications.trim(),
        register_newborn: registerNewborn,
      }

      const res = await api.post('/records/birth', payload)
      if (res.data.success) {
        const created = res.data.data
        toast.success(`Birth record #${created.case_number} created successfully!`)
        navigate(`/admin/records/birth/${created.id}`)
      }
    } catch (err: any) {
      toast.error('Failed to create birth record: ' + (err.response?.data?.error || err.message))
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
          <Link to="/admin/records/birth" className="hover:text-primary transition-colors">
            Birth Records
          </Link>
          <span>/</span>
          <span className="text-foreground font-semibold">New Birth Record</span>
        </div>
        <div className="flex items-center justify-between">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Baby className="h-6 w-6 text-primary" />
            <span>Record New Birth</span>
          </h1>
          <Link
            to="/admin/records/birth"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-input text-xs font-semibold hover:bg-muted transition text-muted-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to List</span>
          </Link>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* ── Section 1: Mother Details ── */}
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-border pb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-pink-100 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300 flex items-center justify-center font-bold text-sm">
                1
              </div>
              <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200">Mother Information</h2>
            </div>
            <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-xl text-xs">
              <button
                type="button"
                onClick={() => setMotherMode('SELECT')}
                className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                  motherMode === 'SELECT'
                    ? 'bg-background shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Search Hospital Patient
              </button>
              <button
                type="button"
                onClick={() => {
                  setMotherMode('MANUAL')
                  setSelectedMother(null)
                  setMotherPatientId('')
                }}
                className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                  motherMode === 'MANUAL'
                    ? 'bg-background shadow-xs text-foreground font-semibold'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Manual Entry
              </button>
            </div>
          </div>

          {motherMode === 'SELECT' && (
            <div className="relative">
              <label className="block text-xs font-medium text-muted-foreground mb-1">
                Search Mother by Name, Mobile, or UHID
              </label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Type 2+ letters of mother's name or UHID..."
                  value={patientSearch}
                  onChange={(e) => setPatientSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-input bg-background text-foreground"
                />
              </div>

              {searchingPatients && (
                <div className="absolute z-10 w-full mt-1 p-3 bg-card border border-border rounded-xl shadow-lg text-xs text-muted-foreground text-center">
                  Searching hospital patients...
                </div>
              )}

              {patientResults.length > 0 && (
                <div className="absolute z-10 w-full mt-1 max-h-56 overflow-y-auto bg-card border border-border rounded-xl shadow-lg divide-y divide-border text-xs">
                  {patientResults.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => handleSelectMother(p)}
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

              {selectedMother && (
                <div className="mt-3 p-3 rounded-xl bg-primary/5 border border-primary/20 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 text-primary shrink-0" />
                    <span>
                      Linked Patient: <strong>{selectedMother.full_name}</strong> (
                      <span className="font-mono">{selectedMother.uhid}</span>)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMother(null)
                      setMotherPatientId('')
                    }}
                    className="text-xs text-rose-600 hover:underline cursor-pointer"
                  >
                    Change
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-medium text-foreground mb-1">
                Mother Full Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={motherName}
                onChange={(e) => setMotherName(e.target.value)}
                placeholder="e.g. Sunita Verma"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>

            <div>
              <label className="block font-medium text-muted-foreground mb-1">Mother UHID (if registered)</label>
              <input
                type="text"
                value={motherUHID}
                onChange={(e) => setMotherUHID(e.target.value)}
                placeholder="e.g. 2026000045"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground font-mono"
              />
            </div>

            <div>
              <label className="block font-medium text-muted-foreground mb-1">Mother Age (years)</label>
              <input
                type="number"
                value={motherAge}
                onChange={(e) => setMotherAge(e.target.value === '' ? '' : parseInt(e.target.value))}
                placeholder="e.g. 26"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>
          </div>
        </div>

        {/* ── Section 2: Newborn & Delivery Details ── */}
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 flex items-center justify-center font-bold text-sm">
              2
            </div>
            <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200">Delivery & Newborn Details</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-medium text-foreground mb-1">
                Child Name (Optional)
              </label>
              <input
                type="text"
                value={childName}
                onChange={(e) => setChildName(e.target.value)}
                placeholder={motherName ? `Defaults to 'Baby of ${motherName}'` : 'Baby Name'}
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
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
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-foreground mb-1">
                Delivery Type <span className="text-rose-500">*</span>
              </label>
              <select
                value={deliveryType}
                onChange={(e) => setDeliveryType(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              >
                <option value="NORMAL">Normal Delivery (Spontaneous)</option>
                <option value="CESAREAN">Lower Segment Cesarean Section (LSCS)</option>
                <option value="FORCEPS">Forceps Assisted Delivery</option>
                <option value="ASSISTED">Vacuum / Assisted Vaginal Delivery</option>
                <option value="BREECH">Breech Delivery</option>
              </select>
            </div>

            <div>
              <label className="block font-medium text-foreground mb-1">
                Date of Birth <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                required
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>

            <div>
              <label className="block font-medium text-foreground mb-1">
                Time of Birth <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={birthTime}
                onChange={(e) => setBirthTime(e.target.value)}
                placeholder="e.g. 10:30 AM"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>

            <div>
              <label className="block font-medium text-foreground mb-1">
                Birth Weight (kg)
              </label>
              <input
                type="number"
                step="0.05"
                value={birthWeightKg}
                onChange={(e) => setBirthWeightKg(e.target.value === '' ? '' : parseFloat(e.target.value))}
                placeholder="e.g. 3.25"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>

            <div>
              <label className="block font-medium text-muted-foreground mb-1">Blood Group</label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              >
                <option value="O+">O Positive (O+)</option>
                <option value="A+">A Positive (A+)</option>
                <option value="B+">B Positive (B+)</option>
                <option value="AB+">AB Positive (AB+)</option>
                <option value="O-">O Negative (O-)</option>
                <option value="A-">A Negative (A-)</option>
                <option value="B-">B Negative (B-)</option>
                <option value="AB-">AB Negative (AB-)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-medium text-foreground mb-1">
                Attending Obstetrician / Gynecologist
              </label>
              <select
                value={doctorId}
                onChange={(e) => handleDoctorChange(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              >
                <option value="">Select Attending Doctor</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name} {d.specialization ? `— ${d.specialization}` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Newborn Patient Registration Checkbox */}
          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/40 flex items-start gap-3">
            <input
              type="checkbox"
              id="regNewborn"
              checked={registerNewborn}
              onChange={(e) => setRegisterNewborn(e.target.checked)}
              className="mt-0.5 rounded border-input text-emerald-600 focus:ring-emerald-500 h-4 w-4 cursor-pointer"
            />
            <label htmlFor="regNewborn" className="text-xs text-foreground cursor-pointer">
              <span className="font-bold text-emerald-800 dark:text-emerald-300">
                Register newborn baby as a hospital patient automatically
              </span>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Generates a unique MCAH UHID, creates a patient chart with Age: 0, and links the newborn to the mother.
              </p>
            </label>
          </div>
        </div>

        {/* ── Section 3: Father & Family Contact Details ── */}
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 flex items-center justify-center font-bold text-sm">
              3
            </div>
            <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200">Father & Family Details</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-foreground mb-1">Father / Guardian Name</label>
              <input
                type="text"
                value={fatherName}
                onChange={(e) => setFatherName(e.target.value)}
                placeholder="e.g. Ramesh Verma"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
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
                placeholder="House / Street, Area, City, District"
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground"
              />
            </div>
          </div>
        </div>

        {/* ── Section 4: Clinical Notes & Observations ── */}
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-5 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-border pb-3">
            <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 flex items-center justify-center font-bold text-sm">
              4
            </div>
            <h2 className="text-base font-semibold text-slate-700 dark:text-slate-200">Clinical Observations & Delivery Notes</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-muted-foreground mb-1">Delivery Notes / Remarks</label>
              <textarea
                rows={3}
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                placeholder="APGAR score, cry at birth, neonatal status..."
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground resize-none"
              />
            </div>

            <div>
              <label className="block font-medium text-muted-foreground mb-1">Complications (if any)</label>
              <textarea
                rows={3}
                value={complications}
                onChange={(e) => setComplications(e.target.value)}
                placeholder="None or note maternal/fetal complications..."
                className="w-full px-3 py-2 rounded-xl border border-input bg-background text-foreground resize-none"
              />
            </div>
          </div>
        </div>

        {/* ── Form Actions ── */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <Link
            to="/admin/records/birth"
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
            <span>{submitting ? 'Recording Birth...' : 'Save Birth Record'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}
